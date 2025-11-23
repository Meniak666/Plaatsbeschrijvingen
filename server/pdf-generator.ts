import puppeteer from 'puppeteer';
import { exec } from 'node:child_process';
import { promisify } from 'node:util';
import type { GeneratedReport } from './report-generator.js';
import fs from 'fs/promises';
import path from 'path';

const execAsync = promisify(exec);

/**
 * Converts markdown formatting to HTML
 * Supports: **text** -> <b>text</b>
 */
function convertMarkdownToHtml(text: string): string {
  if (!text) return text;
  // Parse markdown bold formatting (**text** -> <b>text</b>)
  return text.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
}

/**
 * Replaces template variables in text with actual data values
 * Supports:
 * - {{client.fieldName}} - replaced with data.client.fieldName
 * - {{project.fieldName}} - replaced with data.project.fieldName
 * - {{project.customField}} - replaced with data.project.customFields.customField (from JSON)
 * - {{survey.fieldName}} - replaced with data.fieldName (survey data)
 * - {{expert.signature}} - replaced with expert signature image
 * - {{meta.printDate}} - current date when PDF is generated
 * - {{meta.page}} - current page number (uses CSS for PDF generation)
 * - {{meta.totalPages}} - total number of pages (uses CSS for PDF generation)
 * 
 * Preserves indentation for multi-line values
 * Returns empty string if variable doesn't exist
 */
function replaceVariables(text: string, data: any): string {
  if (!text) return text;
  
  return text.replace(/\{\{([^}]+)\}\}/g, (match, variable, offset) => {
    const trimmedVar = variable.trim();
    const parts = trimmedVar.split('.');
    
    if (parts.length < 2) {
      return ''; // Invalid variable format
    }
    
    const [prefix, ...fieldParts] = parts;
    const fieldName = fieldParts.join('.');
    
    let valueStr = '';
    
    try {
      switch (prefix) {
        case 'meta':
          // Meta variables for PDF metadata
          switch (fieldName) {
            case 'printDate':
              // Current date formatted in Dutch locale
              const now = new Date();
              valueStr = now.toLocaleDateString('nl-NL', {
                year: 'numeric',
                month: 'long',
                day: 'numeric'
              });
              break;
            case 'page':
              // Return CSS class for Puppeteer to replace with page number
              return '<span class="pageNumber"></span>';
            case 'totalPages':
              // Return CSS class for Puppeteer to replace with total pages
              return '<span class="totalPages"></span>';
            default:
              return '';
          }
          break;
        
        case 'client':
          if (data.client && data.client[fieldName] !== undefined) {
            valueStr = String(data.client[fieldName]);
          }
          break;
        
        case 'project':
          if (data.project) {
            // Check if this is a custom field (check customFields JSON object first)
            if (data.project.customFields) {
              // Parse customFields if it's a string
              const customFields = typeof data.project.customFields === 'string' 
                ? JSON.parse(data.project.customFields) 
                : data.project.customFields;
              
              // Support composite field access: fieldName contains dot for subfield (e.g., "Ligging.Straat en nummer")
              const fieldParts = fieldName.split('.');
              if (fieldParts.length > 1) {
                // Composite field like Ligging.Straat en nummer
                let compositeValue = customFields[fieldParts[0]];
                for (let i = 1; i < fieldParts.length && compositeValue; i++) {
                  compositeValue = compositeValue[fieldParts[i]];
                }
                if (compositeValue !== undefined) {
                  valueStr = String(compositeValue);
                }
              } else if (customFields[fieldName] !== undefined) {
                const value = customFields[fieldName];
                // If value is an object (composite field), don't stringify it
                if (typeof value === 'object' && !Array.isArray(value)) {
                  // Skip composite field root access
                  return '';
                }
                valueStr = String(value);
              }
            }
            
            // Otherwise, check direct project field
            if (!valueStr && data.project[fieldName] !== undefined) {
              valueStr = String(data.project[fieldName]);
            }
          }
          break;
        
        case 'survey':
          // Survey data is at the root level of data object
          if (data[fieldName] !== undefined) {
            // Format dates nicely if it's a date field
            if (fieldName === 'date' && data[fieldName]) {
              const date = new Date(data[fieldName]);
              valueStr = date.toLocaleDateString('nl-NL', {
                year: 'numeric',
                month: 'long',
                day: 'numeric'
              });
            } else {
              valueStr = String(data[fieldName]);
            }
          }
          break;
        
        case 'expert':
          // Expert signature rendering
          if (fieldName === 'signature' && data.expert && data.expert.signatureUrl) {
            // Return an img tag with the signature image
            // The signature should be displayed at a reasonable size (e.g., 150px wide)
            return `<img src="${data.expert.signatureUrl}" style="max-width: 150px; max-height: 75px; display: block;" alt="Expert signature" />`;
          }
          break;
      }
      
      if (!valueStr) return '';
      
      // Convert newlines to <br> tags
      valueStr = valueStr.replace(/\n/g, '<br>');
      
      // Parse markdown bold formatting
      valueStr = convertMarkdownToHtml(valueStr);
      
      // Detect indentation: find start of current line and count leading spaces
      const textBeforeVariable = text.substring(0, offset);
      const lastNewlineIndex = textBeforeVariable.lastIndexOf('\n');
      const lineStart = lastNewlineIndex === -1 ? 0 : lastNewlineIndex + 1;
      const lineBeforeVariable = text.substring(lineStart, offset);
      
      // Extract leading whitespace (spaces and tabs)
      const indentMatch = lineBeforeVariable.match(/^([ \t]*)/);
      const indent = indentMatch ? indentMatch[1] : '';
      
      // If the value contains <br> tags (from multi-line content),
      // add the same indentation after each <br> tag
      if (indent && valueStr.includes('<br>')) {
        valueStr = valueStr.replace(/<br>/g, `<br>${indent}`);
      }
      
      return valueStr;
      
    } catch (error) {
      console.error(`Error replacing variable ${match}:`, error);
      return '';
    }
  });
}

/**
 * Converts an image file to base64 data URL for embedding in PDFs
 * This is needed for Puppeteer's headerTemplate/footerTemplate which can't load external images
 */
async function imageToBase64DataUrl(imagePath: string): Promise<string | null> {
  try {
    // Remove leading slash and construct full path
    const fullPath = path.join(process.cwd(), imagePath.startsWith('/') ? imagePath.substring(1) : imagePath);
    
    // Read the image file
    const imageBuffer = await fs.readFile(fullPath);
    
    // Detect image type from extension
    const ext = path.extname(imagePath).toLowerCase();
    const mimeTypes: Record<string, string> = {
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.gif': 'image/gif',
      '.svg': 'image/svg+xml',
      '.webp': 'image/webp'
    };
    
    const mimeType = mimeTypes[ext] || 'image/png';
    
    // Convert to base64 data URL
    const base64 = imageBuffer.toString('base64');
    return `data:${mimeType};base64,${base64}`;
  } catch (error) {
    console.error('[PDF] Failed to convert image to base64:', imagePath, error);
    return null;
  }
}

/**
 * Finds the Chromium executable path in the Nix environment
 */
async function findChromiumPath(): Promise<string | undefined> {
  try {
    const { stdout } = await execAsync('which chromium-browser || which chromium || echo ""');
    const path = stdout.trim();
    if (path && path !== '') {
      console.log('[PDF] Found Chromium at:', path);
      return path;
    }
  } catch (error) {
    console.log('[PDF] Chromium not found via which, trying default paths');
  }
  
  // Try common Nix paths
  const nixPaths = [
    '/nix/store/*/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/chromium'
  ];
  
  for (const pattern of nixPaths) {
    try {
      const { stdout } = await execAsync(`ls ${pattern} 2>/dev/null | head -n 1`);
      const path = stdout.trim();
      if (path) {
        console.log('[PDF] Found Chromium at:', path);
        return path;
      }
    } catch {}
  }
  
  return undefined;
}

/**
 * Measures the actual height of HTML content by rendering it in a headless browser
 * Returns height in millimeters with extra padding for safety
 */
async function measureContentHeight(html: string, chromiumPath?: string): Promise<number> {
  if (!html) return 0;
  
  let browser;
  try {
    // Launch headless browser - use provided path or fall back to Puppeteer's bundled browser
    const launchOptions: any = {
      headless: true,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-gpu'
      ]
    };
    
    if (chromiumPath) {
      launchOptions.executablePath = chromiumPath;
    }
    
    browser = await puppeteer.launch(launchOptions);
    
    const page = await browser.newPage();
    
    // Set viewport to A4 width (210mm = ~794px at 96dpi)
    await page.setViewport({ width: 794, height: 1123 });
    
    // Create a minimal HTML page with the content
    const fullHtml = `
      <!DOCTYPE html>
      <html>
        <head>
          <style>
            * { margin: 0; padding: 0; box-sizing: border-box; }
            body { font-family: Arial, sans-serif; }
          </style>
        </head>
        <body>
          ${html}
        </body>
      </html>
    `;
    
    await page.setContent(fullHtml, { waitUntil: 'networkidle0' });
    
    // Measure the height of the actual content (not the entire viewport)
    const height = await page.evaluate(() => {
      // Get the first child element inside body (the actual content div)
      const contentElement = document.body.firstElementChild;
      if (contentElement) {
        return contentElement.scrollHeight;
      }
      // Fallback to body scroll height
      return document.body.scrollHeight;
    });
    
    // Convert pixels to mm (96 DPI: 1 inch = 96px, 1 inch = 25.4mm)
    const heightInMm = (height * 25.4) / 96;
    
    // Add 5mm padding for safety
    const heightWithPadding = heightInMm + 5;
    
    console.log('[PDF] Measured content height:', height, 'px =', heightInMm.toFixed(2), 'mm, with padding:', heightWithPadding.toFixed(2), 'mm');
    
    return Math.ceil(heightWithPadding);
  } catch (error) {
    console.error('[PDF] Error measuring content height:', error);
    // Return a safe default if measurement fails
    return 30;
  } finally {
    if (browser) {
      await browser.close();
    }
  }
}

/**
 * Converts relative URLs to absolute URLs for Puppeteer
 */
function makeAbsoluteUrl(url: string): string {
  if (!url) return url;
  
  // If already absolute URL, return as-is
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:')) {
    return url;
  }
  
  // Convert relative URL to absolute using localhost
  const baseUrl = process.env.BASE_URL || 'http://localhost:5000';
  const absoluteUrl = url.startsWith('/') ? `${baseUrl}${url}` : `${baseUrl}/${url}`;
  
  return absoluteUrl;
}

/**
 * Converts report blocks to HTML for PDF rendering
 */
function generateReportHTML(report: GeneratedReport): string {
  const { template, blocks } = report;
  
  // Extract survey language for translations (default to 'nl')
  const surveyLanguage = report.data.aiLanguage || 'nl';
  
  // Group blocks by zone using new zone keys
  const blocksByZone: Record<string, any[]> = {
    pageHeader: [],
    header: [],
    body: [],
    footer: [],
    pageFooter: [],
  };
  
  blocks.forEach(block => {
    if (blocksByZone[block.layoutZone]) {
      blocksByZone[block.layoutZone].push(block);
    }
  });
  
  // Sort blocks within each zone by orderIndex to preserve order
  blocksByZone.pageHeader.sort((a, b) => a.orderIndex - b.orderIndex);
  blocksByZone.header.sort((a, b) => a.orderIndex - b.orderIndex);
  blocksByZone.body.sort((a, b) => a.orderIndex - b.orderIndex);
  blocksByZone.footer.sort((a, b) => a.orderIndex - b.orderIndex);
  blocksByZone.pageFooter.sort((a, b) => a.orderIndex - b.orderIndex);
  
  // Generate HTML for each block
  const renderBlock = (block: any): string => {
    const content = block.processedContent || {};
    const settings = block.settings || {};
    
    switch (block.type) {
      case 'logo':
        // Logo URL can be in either settings.logoUrl OR content.logoUrl (check both)
        const logoUrl = settings.logoUrl || content.logoUrl;
        if (logoUrl) {
          const absoluteLogoUrl = makeAbsoluteUrl(logoUrl);
          return `<div class="block-logo" style="text-align: ${settings.alignment || 'left'};">
            <img src="${absoluteLogoUrl}" alt="Logo" style="max-width: ${settings.maxWidth || 200}px; height: auto;" />
          </div>`;
        }
        return `<div class="block-logo placeholder">Logo</div>`;
      
      case 'text':
        let replacedText = replaceVariables(content.text || '', report.data);
        
        // Apply markdown conversion to text BEFORE sanitization
        // This ensures markdown formatting is converted to HTML before the sanitizer processes it
        replacedText = convertMarkdownToHtml(replacedText);
        
        // Sanitize HTML to only allow safe formatting tags without attributes
        const sanitizeHtml = (html: string): string => {
          // Allowlist of safe tags (without attributes)
          // 'br' tag is self-closing and used for line breaks from custom fields
          const allowedTags = ['b', 'i', 'u', 'strong', 'em', 'br'];
          
          // First, escape all HTML
          let escaped = html
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');
          
          // Restore img tags for expert signatures (with specific attributes for safety)
          // Only allow img tags with src, style, and alt attributes for expert signatures
          const imgRegex = /&lt;img\s+src="([^"]+?)"\s+style="([^"]+?)"\s+alt="Expert signature"\s*\/&gt;/gi;
          escaped = escaped.replace(imgRegex, (match, src, style) => {
            const absoluteSrc = makeAbsoluteUrl(src);
            return `<img src="${absoluteSrc}" style="${style}" alt="Expert signature" />`;
          });
          
          // Then restore only safe tags (opening and closing, without any attributes)
          allowedTags.forEach(tag => {
            // Restore opening tags (strip any attributes)
            const openRegex = new RegExp(`&lt;${tag}(?:\\s[^&]*?)?&gt;`, 'gi');
            escaped = escaped.replace(openRegex, `<${tag}>`);
            
            // Restore closing tags (only for non-self-closing tags)
            if (tag !== 'br') {
              const closeRegex = new RegExp(`&lt;/${tag}&gt;`, 'gi');
              escaped = escaped.replace(closeRegex, `</${tag}>`);
            }
          });
          
          // Special handling for <span> tags with class attributes
          // Allow only pageNumber and totalPages (for Puppeteer pagination)
          // Note: The escape step above doesn't convert quotes, so we match plain double quotes here
          escaped = escaped.replace(
            /&lt;span\s+class="(pageNumber|totalPages)"&gt;/gi,
            '<span class="$1">'
          );
          // Only restore closing span tags that follow a restored opening span tag
          // This prevents unmatched closing tags from being emitted
          escaped = escaped.replace(
            /(<span class="(?:pageNumber|totalPages)">)&lt;\/span&gt;/gi,
            '$1</span>'
          );
          
          return escaped;
        };
        
        const sanitizedText = sanitizeHtml(replacedText);
        
        // Convert safe [INDENT] and [HANGING] markers to HTML spans AFTER sanitization
        // This approach prevents XSS since markers are plain text that can't contain malicious code
        // Using [\s\S] to match any character including newlines
        let textWithIndents = sanitizedText
          .replace(/\[HANGING\]([\s\S]*?)\[\/HANGING\]/g, '<div class="hanging-indent">$1</div>')
          .replace(/\[INDENT3\]([\s\S]*?)\[\/INDENT3\]/g, '<span class="indent-3">$1</span>')
          .replace(/\[INDENT2\]([\s\S]*?)\[\/INDENT2\]/g, '<span class="indent-2">$1</span>')
          .replace(/\[INDENT\]([\s\S]*?)\[\/INDENT\]/g, '<span class="indent-1">$1</span>');
        
        // Convert newlines to <br/> tags for proper line breaks
        let textWithBreaks = textWithIndents.replace(/\n/g, '<br/>');
        
        // Remove extra <br/> tags around hanging-indent divs to prevent extra spacing
        textWithBreaks = textWithBreaks
          .replace(/(<\/div>)(<br\/>)+(<div class="hanging-indent">)/g, '$1$3') // Remove <br/> between hanging-indent divs
          .replace(/(<br\/>)+(<div class="hanging-indent">)/g, '$2') // Remove <br/> before first hanging-indent
          .replace(/(<\/div>)(<br\/>)+$/g, '$1'); // Remove trailing <br/> after last hanging-indent
        
        // Map fontSize to actual pixel values
        const fontSizeMap: Record<string, string> = {
          'small': '12px',
          'medium': '14px',
          'large': '18px',
          'xl': '24px'
        };
        const fontSize = fontSizeMap[settings.fontSize] || '14px';
        
        // Map alignment
        const textAlign = settings.alignment || 'left';
        
        // Map fontWeight
        const fontWeight = settings.fontWeight || 'normal';
        
        // Width style for full-width option
        const widthStyle = settings.fullWidth ? 'width: 100%;' : '';
        
        // Page break style
        const pageBreakStyle = settings.pageBreakAfter ? 'page-break-after: always;' : '';
        
        // Border style
        const borderStyle = settings.showBorder ? 'border: 1px solid #ccc; padding: 1rem; border-radius: 4px;' : '';
        
        return `<div class="block-text" style="text-align: ${textAlign}; font-size: ${fontSize}; font-weight: ${fontWeight}; ${widthStyle} ${pageBreakStyle} ${borderStyle} margin-bottom: 1rem;">${textWithBreaks}</div>`;
      
      case 'reportHeader':
        const replacedTitle = replaceVariables(content.title || '', report.data);
        const replacedSubtitle = replaceVariables(content.subtitle || '', report.data);
        return `<div class="block-report-header">
          ${replacedTitle ? `<h1 style="margin: 0 0 0.5rem 0; font-size: 24px; font-weight: bold;">${replacedTitle}</h1>` : ''}
          ${replacedSubtitle ? `<p style="margin: 0; font-size: 14px; color: #666;">${replacedSubtitle}</p>` : ''}
        </div>`;
      
      case 'companyInfo':
        const lines: string[] = [];
        if (content.companyName && settings.showCompanyName) {
          const replacedCompanyName = replaceVariables(content.companyName, report.data);
          lines.push(`<div style="margin-bottom: 4px;"><strong>${replacedCompanyName}</strong></div>`);
        }
        if (content.address && settings.showAddress) {
          const replacedAddress = replaceVariables(content.address, report.data);
          lines.push(`<div style="margin-bottom: 4px;">${replacedAddress}</div>`);
        }
        if (content.phone && settings.showPhone) {
          const replacedPhone = replaceVariables(content.phone, report.data);
          lines.push(`<div style="margin-bottom: 4px;">Phone: ${replacedPhone}</div>`);
        }
        if (content.email && settings.showEmail) {
          const replacedEmail = replaceVariables(content.email, report.data);
          lines.push(`<div style="margin-bottom: 4px;">Email: ${replacedEmail}</div>`);
        }
        if (content.website && settings.showWebsite) {
          const replacedWebsite = replaceVariables(content.website, report.data);
          lines.push(`<div style="margin-bottom: 4px;">Website: ${replacedWebsite}</div>`);
        }
        
        return `<div class="block-company-info" style="font-size: 12px; line-height: 1.6;">
          ${lines.join('')}
        </div>`;
      
      case 'siteImage':
        // Check settings.imageUrl first, then fall back to reportData
        const imageUrl = settings.imageUrl || report.data.siteImage || report.data.globalPhotoUrl;
        if (imageUrl) {
          const absoluteImageUrl = makeAbsoluteUrl(imageUrl);
          
          // Backward compatible caption: prefer settings.caption, fallback to content.caption
          const rawCaption = settings.caption || content.caption || "";
          const caption = replaceVariables(rawCaption, report.data);
          const showCaption = settings.showCaption !== false; // Default to true
          const showBorder = settings.showBorder ?? false;
          
          // Determine max-width based on size setting or fullWidth setting
          // fullWidth takes precedence for consistency with text blocks
          const size = settings.fullWidth ? 'full' : (settings.size || 'medium');
          let maxWidth = '8cm'; // default (medium = 8cm as requested)
          let isFullWidth = false;
          switch (size) {
            case 'small':
              maxWidth = '6cm'; // smaller than medium
              break;
            case 'medium':
              maxWidth = '8cm'; // 8cm as requested
              break;
            case 'large':
              maxWidth = '10cm'; // larger than medium
              break;
            case 'full':
              maxWidth = '100%';
              isFullWidth = true;
              break;
          }
          
          // For full-width images, don't use text-align wrapper to avoid alignment constraints
          const baseWrapperStyle = isFullWidth ? 'margin: 1rem 0;' : 'text-align: center; margin: 1rem 0;';
          const pageBreakStyle = settings.pageBreakAfter ? 'page-break-after: always;' : '';
          const wrapperStyle = `${baseWrapperStyle} ${pageBreakStyle}`;
          const borderStyle = showBorder ? 'border: 2px solid #333;' : '';
          const imageStyle = isFullWidth ? `width: 100%; height: auto; display: block; ${borderStyle}` : `max-width: ${maxWidth}; height: auto; border-radius: 8px; ${borderStyle}`;
          
          return `<div class="block-site-image" style="${wrapperStyle}">
            <img src="${absoluteImageUrl}" alt="${caption || 'Site Image'}" style="${imageStyle}" />
            ${showCaption && caption ? `<p style="margin-top: 0.5rem; font-size: 12px; color: #666;">${caption}</p>` : ''}
          </div>`;
        }
        // Don't render anything if no image URL is available (instead of placeholder)
        return '';
      
      case 'titleBlock':
        const rawTitleText = settings.text || content.text || "Section Title";
        const titleText = replaceVariables(rawTitleText, report.data);
        const titleBgColor = settings.backgroundColor || "#1E40AF";
        const titleTextColor = settings.textColor || "#FFFFFF";
        const titleFontSize = settings.fontSize || "medium";
        const titlePadding = settings.padding || "medium";
        const titleTextAlignment = settings.textAlignment || "left";
        const titleFullWidth = settings.fullWidth ?? false;
        
        let titleFontSizePx = "24px";
        switch (titleFontSize) {
          case "small":
            titleFontSizePx = "18px";
            break;
          case "medium":
            titleFontSizePx = "24px";
            break;
          case "large":
            titleFontSizePx = "32px";
            break;
        }
        
        let titlePaddingPx = "16px";
        switch (titlePadding) {
          case "small":
            titlePaddingPx = "12px";
            break;
          case "medium":
            titlePaddingPx = "16px";
            break;
          case "large":
            titlePaddingPx = "24px";
            break;
        }
        
        const titleWidthStyle = titleFullWidth ? 'width: 100%;' : '';
        
        return `<div class="block-title" style="background-color: ${titleBgColor}; color: ${titleTextColor}; font-size: ${titleFontSizePx}; padding: ${titlePaddingPx}; font-weight: bold; border-radius: 4px; margin: 0 0 1rem 0; text-align: ${titleTextAlignment}; display: block; overflow: hidden; page-break-before: auto; page-break-after: avoid; ${titleWidthStyle}">
          ${titleText}
        </div>`;
      
      case 'contacts':
        if (!Array.isArray(report.data.contacts) || report.data.contacts.length === 0) {
          return '<div class="block-contacts"><p>No contacts available</p></div>';
        }
        
        const isCompactLayout = settings.layout === 'compact';
        
        const contactsHTML = report.data.contacts.map((contact: any) => {
          // Default to true for backwards compatibility with existing blocks
          const showName = settings.showName !== false;
          const showRole = settings.showRole !== false;
          const showEmail = settings.showEmail !== false;
          const showPhone = settings.showPhone !== false;
          
          // Green check symbol (✓) for present contacts
          const presenceIndicator = contact.wasPresent 
            ? `<span style="color: #22c55e; font-weight: bold; margin-right: 0.25rem;">✓</span>` 
            : '';
          
          // Presence text in Dutch or French
          const presenceText = contact.wasPresent 
            ? (surveyLanguage === 'fr' ? 'Présent' : 'Aanwezig')
            : '';
          
          if (isCompactLayout) {
            // Compact layout: truly compact with all info on same line, no boxes, no labels
            const parts = [];
            if (showName && contact.name) parts.push(contact.name);
            if (showRole && contact.role) parts.push(contact.role);
            if (showEmail && contact.email) parts.push(contact.email);
            if (showPhone && contact.phone) parts.push(contact.phone);
            
            return `
              <div style="margin-bottom: 0.5rem; font-size: 12px; display: flex; align-items: center;">
                ${presenceIndicator}
                <span>${parts.join(' - ')}</span>
                ${contact.wasPresent ? `<span style="color: #22c55e; margin-left: 0.5rem; font-weight: 500;">${presenceText}</span>` : ''}
              </div>
            `;
          } else {
            // Default stacked layout
            return `
              <div style="margin-bottom: 1rem; padding: 0.75rem; border: 1px solid #e0e0e0; border-radius: 4px; position: relative;">
                ${contact.wasPresent ? `<div style="position: absolute; top: 0.5rem; right: 0.75rem; color: #22c55e; font-weight: 500; font-size: 12px;">${presenceIndicator}${presenceText}</div>` : ''}
                ${showName && contact.name ? `<div style="font-weight: bold; margin-bottom: 0.25rem;">${contact.name}</div>` : ''}
                ${showRole && contact.role ? `<div style="font-size: 12px; color: #666; margin-bottom: 0.25rem;">${contact.role}</div>` : ''}
                ${showEmail && contact.email ? `<div style="font-size: 12px;">Email: ${contact.email}</div>` : ''}
                ${showPhone && contact.phone ? `<div style="font-size: 12px;">Phone: ${contact.phone}</div>` : ''}
              </div>
            `;
          }
        }).join('');
        
        // Translate header based on survey language
        const defaultTitle = surveyLanguage === 'nl' ? 'Contacten' : 'Contacts';
        const contactsTitle = content.title 
          ? replaceVariables(content.title, report.data)
          : defaultTitle;
        
        return `<div class="block-contacts">
          <hr style="border: none; border-top: 1px solid #e0e0e0; margin: 1rem 0;" />
          <h3 style="margin: 0 0 1rem 0; font-size: 16px;">${contactsTitle}</h3>
          ${contactsHTML}
          <hr style="border: none; border-top: 1px solid #e0e0e0; margin: 1rem 0;" />
        </div>`;
      
      case 'reportData':
        const isFullWidthPhotos = settings.fullWidthPhotos ?? false;
        const reportDataPageBreakStyle = settings.pageBreakAfter ? 'page-break-after: always;' : '';
        
        // Check if this is a location survey (has locationsData)
        if (report.data.locationsData && Array.isArray(report.data.locationsData)) {
          let html = `<div class="block-report-data" style="display: flow-root; margin: 0; padding: 0; ${reportDataPageBreakStyle}">`;
          
          // Track global photo number for continuous numbering across all locations
          let globalPhotoNumber = 1;
          
          // Filter out empty locations (no description and no photos)
          const locationsToRender = report.data.locationsData.filter((location: any) => {
            const hasDescription = location.description && location.description.trim().length > 0;
            const hasPhotos = location.photoUrls && Array.isArray(location.photoUrls) && location.photoUrls.length > 0;
            return hasDescription || hasPhotos;
          });
          
          // Track index for visible locations only
          let visibleIndex = 1;
          
          // Loop through each location - wrap each in a div to keep together
          locationsToRender.forEach((location: any, index: number) => {
            // Wrap the entire location (title + description + photos) in a div for page-break control
            html += '<div class="location-item">';
            
            // Wrap title + description together to prevent page breaks between them
            html += '<div class="location-header">';
            
            // Location title as h2 heading with bullet point
            // First location has no top margin, subsequent locations have 1.5rem top margin
            const titleMargin = index === 0 ? '0 0 0.75rem 0' : '1.5rem 0 0.75rem 0';
            html += `<h2 style="font-size: 18px; font-weight: bold; margin: ${titleMargin};">• ${location.title || `Location ${visibleIndex}`}</h2>`;
            
            // Location description as paragraph (if exists)
            if (location.description) {
              // Trim whitespace from each line to prevent unwanted indentation
              const cleanedDescription = location.description.split('\n').map((line: string) => line.trim()).join('\n');
              // Use single-line template to avoid template literal indentation, add left padding for indentation
              html += `<p style="font-size: 14px; margin: 0 0 1rem 0; padding-left: 2rem; white-space: pre-wrap; text-align: left;">${cleanedDescription}</p>`;
            }
            
            html += '</div>'; // Close location-header
            
            // All location photos in a grid or full-width layout (if includePhotos !== false)
            if (location.photoUrls && Array.isArray(location.photoUrls) && location.photoUrls.length > 0 && settings.includePhotos !== false) {
              const gridStyle = isFullWidthPhotos 
                ? 'display: grid; grid-template-columns: 1fr; gap: 0.5rem; margin-bottom: 1.5rem;'
                : 'display: grid; grid-template-columns: repeat(2, 1fr); gap: 0.5rem; margin-bottom: 1.5rem;';
              
              const photoStyle = isFullWidthPhotos
                ? 'width: 100%; height: auto; object-fit: contain; border-radius: 4px;'
                : 'width: 8cm; height: 6cm; object-fit: cover; border-radius: 4px;';
              
              html += `<div style="${gridStyle}">`;
              location.photoUrls.forEach((photoUrl: string, photoIndex: number) => {
                html += `
                  <div style="text-align: center;">
                    <img src="${makeAbsoluteUrl(photoUrl)}" alt="Location photo" style="${photoStyle}" />
                    <p style="margin-top: 0.25rem; font-size: 11px; color: #666;">Foto ${globalPhotoNumber}</p>
                  </div>
                `;
                globalPhotoNumber++; // Increment global counter for continuous numbering
              });
              html += '</div>';
            }
            
            html += '</div>'; // Close location-item div
            visibleIndex++; // Increment visible index for next location
          });
          
          html += '</div>';
          return html;
        }
        
        // No location data available
        return `<div class="block-report-data" style="display: flow-root; margin: 0; padding: 0; ${reportDataPageBreakStyle}">
          <p style="font-size: 12px; color: #666;">No location survey data available</p>
        </div>`;
      
      default:
        return `<div class="block-unknown">Unknown block type: ${block.type}</div>`;
    }
  };
  
  // Helper to render a zone with horizontal alignment, preserving block order
  const renderZone = (zoneBlocks: any[]) => {
    if (zoneBlocks.length === 0) return '';
    
    let html = '';
    let pendingNormalBlocks: { left: any[], center: any[], right: any[] } = { left: [], center: [], right: [] };
    
    // Helper to flush pending normal blocks as a column group
    const flushNormalBlocks = () => {
      const hasLeft = pendingNormalBlocks.left.length > 0;
      const hasCenter = pendingNormalBlocks.center.length > 0;
      const hasRight = pendingNormalBlocks.right.length > 0;
      
      if (!hasLeft && !hasCenter && !hasRight) return;
      
      const alignmentCount = (hasLeft ? 1 : 0) + (hasCenter ? 1 : 0) + (hasRight ? 1 : 0);
      
      if (alignmentCount === 1) {
        // Only one alignment - render blocks vertically
        if (hasLeft) html += pendingNormalBlocks.left.map(renderBlock).join('\n');
        if (hasCenter) html += pendingNormalBlocks.center.map(renderBlock).join('\n');
        if (hasRight) html += pendingNormalBlocks.right.map(renderBlock).join('\n');
      } else {
        // Multiple alignments - use flex layout
        const leftHTML = pendingNormalBlocks.left.map(renderBlock).join('\n');
        const centerHTML = pendingNormalBlocks.center.map(renderBlock).join('\n');
        const rightHTML = pendingNormalBlocks.right.map(renderBlock).join('\n');
        
        html += `
          <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 1.5rem; width: 100%; margin-bottom: 1rem;">
            ${hasLeft ? `<div style="flex: 1; min-width: 0;">
              ${leftHTML}
            </div>` : ''}
            ${hasCenter ? `<div style="flex: 1; min-width: 0; text-align: center;">
              ${centerHTML}
            </div>` : ''}
            ${hasRight ? `<div style="flex: 1; min-width: 0; text-align: right;">
              ${rightHTML}
            </div>` : ''}
          </div>
        `;
      }
      
      // Reset pending blocks
      pendingNormalBlocks = { left: [], center: [], right: [] };
    };
    
    // Iterate through blocks in order
    zoneBlocks.forEach(block => {
      if (block.settings?.fullWidth === true) {
        // Flush any pending normal blocks before rendering full-width block
        flushNormalBlocks();
        // Render full-width block immediately
        html += renderBlock(block) + '\n';
      } else {
        // Accumulate normal blocks by alignment
        const alignment = block.alignment || block.settings?.alignment || 'left';
        if (alignment === 'left') pendingNormalBlocks.left.push(block);
        else if (alignment === 'center') pendingNormalBlocks.center.push(block);
        else if (alignment === 'right') pendingNormalBlocks.right.push(block);
      }
    });
    
    // Flush any remaining normal blocks
    flushNormalBlocks();
    
    return html;
  };
  
  // Generate zone HTML preserving block order
  const headerHTML = renderZone(blocksByZone.header);
  const bodyHTML = renderZone(blocksByZone.body);
  const footerHTML = renderZone(blocksByZone.footer);
  
  // Complete HTML document
  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${template.name} - Report</title>
  <style>
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }
    
    body {
      font-family: 'Helvetica', 'Arial', sans-serif;
      font-size: 14px;
      line-height: 1.6;
      color: #333;
      background: white;
    }
    
    .page {
      width: 210mm;
      min-height: 297mm;
      padding: 0mm 15mm 0mm 15mm;
      margin: 0 auto;
      background: white;
    }
    
    .header {
      margin-bottom: 2rem;
    }
    
    .body {
      margin-bottom: 2rem;
    }
    
    .footer {
      margin-top: 3rem;
      padding-top: 1rem;
      border-top: 1px solid #e0e0e0;
    }
    
    .block-logo img {
      display: block;
    }
    
    .block-text {
      margin-bottom: 1rem;
    }
    
    /* Remove any default margins from formatting tags */
    b, strong, i, em, u {
      margin: 0;
      padding: 0;
    }
    
    /* Inline indentation classes */
    .indent-1 {
      display: inline-block;
      padding-left: 1rem;
    }
    .indent-2 {
      display: inline-block;
      padding-left: 2rem;
    }
    .indent-3 {
      display: inline-block;
      padding-left: 3rem;
    }
    
    /* Hanging indent for numbered lists */
    .hanging-indent {
      display: block;
      padding-left: 1.2rem;
      text-indent: -1.2rem;
      margin-bottom: 0.2rem;
    }
    
    .block-report-header {
      margin-bottom: 2rem;
    }
    
    .block-company-info {
      margin-bottom: 1rem;
    }
    
    .block-site-image {
      margin: 2rem 0;
    }
    
    .block-contacts {
      margin: 1rem 0;
    }
    
    .block-report-data {
      margin: 0;
    }
    
    .location-item {
      margin-bottom: 2rem;
    }
    
    .placeholder {
      padding: 1rem;
      background: #f0f0f0;
      border: 1px dashed #ccc;
      text-align: center;
      color: #999;
    }
    
    @media print {
      .page {
        margin: 0;
        padding: 0mm 15mm 0mm 15mm;
      }
      
      /* Prevent page breaks after headings */
      h1, h2, h3, h4, h5, h6 {
        page-break-after: avoid;
        break-after: avoid-page;
      }
      
      /* Prevent page breaks after category headers */
      .category-header {
        page-break-after: avoid;
        break-after: avoid-page;
      }
      
      /* Keep individual finding blocks together */
      .finding-block {
        page-break-inside: avoid;
        break-inside: avoid;
      }
      
      /* Smart page-break handling for location items */
      .location-item {
        margin-bottom: 2rem;
        page-break-before: auto;
        break-before: auto;
      }
      
      /* Keep title and description together - NEVER break them apart */
      .location-header {
        page-break-inside: avoid !important;
        break-inside: avoid !important;
        page-break-after: avoid;
        break-after: avoid-page;
      }
      
      /* Prevent page break between title and description */
      .location-item h2 {
        page-break-after: avoid !important;
        break-after: avoid-page !important;
        margin-bottom: 0.75rem;
      }
      
      .location-item p {
        page-break-after: avoid;
        break-after: avoid-page;
        page-break-before: avoid !important;
        break-before: avoid-page !important;
      }
      
      /* Keep photo grids together, but allow break if too large */
      .location-item > div:not(.location-header) {
        page-break-inside: auto;
        break-inside: auto;
      }
    }
    
    @page {
      size: A4;
    }
  </style>
</head>
<body>
  <div class="page">
    ${headerHTML ? `
    <div class="header">
      ${headerHTML}
    </div>
    ` : ''}
    
    <div class="body">
      ${bodyHTML}
    </div>
    
    ${footerHTML ? `
    <div class="footer">
      ${footerHTML}
    </div>
    ` : ''}
  </div>
</body>
</html>
  `.trim();
}

/**
 * Generates header template HTML for Puppeteer PDF with repeating headers from blocks
 * This renders blocks from the pageHeader zone on every page
 * NOTE: Async because it converts logo images to base64 for Puppeteer compatibility
 */
async function generateBlockBasedHeaderTemplate(pageHeaderBlocks: any[], data: any): Promise<string> {
  if (!pageHeaderBlocks || pageHeaderBlocks.length === 0) {
    return '';
  }
  
  // Group consecutive blocks of the same type to align them horizontally
  // Logos group together, text blocks group together
  const groupedBlocks: any[][] = [];
  let currentGroup: any[] = [];
  let currentGroupType: string | null = null;
  
  for (const block of pageHeaderBlocks) {
    const blockType = block.type;
    
    // Start new group if type changes or if it's companyInfo (always separate)
    if (blockType === 'companyInfo' || (currentGroupType !== null && currentGroupType !== blockType)) {
      // Flush current group
      if (currentGroup.length > 0) {
        groupedBlocks.push([...currentGroup]);
        currentGroup = [];
        currentGroupType = null;
      }
    }
    
    if (blockType === 'companyInfo') {
      // CompanyInfo blocks always render individually
      groupedBlocks.push([block]);
    } else {
      // Add to current group (logo or text)
      currentGroup.push(block);
      currentGroupType = blockType;
    }
  }
  
  // Don't forget remaining group
  if (currentGroup.length > 0) {
    groupedBlocks.push(currentGroup);
  }
  
  // Render header with proper alignment
  let headerHTML = '<div style="width: 100%; font-size: 10px; padding: 10mm 15mm 5mm 15mm;">';
  
  for (const group of groupedBlocks) {
    if (group.length > 1 && group[0].type === 'logo') {
      // Multiple logos - use flexbox to align horizontally
      headerHTML += '<div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 5mm;">';
      
      for (const block of group) {
        const content = block.processedContent || {};
        const settings = block.settings || {};
        const logoUrl = settings.logoUrl || content.logoUrl;
        
        if (logoUrl) {
          const base64Url = await imageToBase64DataUrl(logoUrl);
          if (base64Url) {
            const alignment = settings.alignment || 'left';
            const justifyContent = alignment === 'right' ? 'flex-end' : alignment === 'center' ? 'center' : 'flex-start';
            headerHTML += `<div style="display: flex; justify-content: ${justifyContent}; flex: 1;">
              <img src="${base64Url}" alt="Logo" style="max-width: ${settings.maxWidth || 200}px; height: auto;" />
            </div>`;
          }
        }
      }
      
      headerHTML += '</div>';
    } else if (group.length > 1 && group[0].type === 'text') {
      // Multiple text blocks - use flexbox to align horizontally
      headerHTML += '<div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; margin-bottom: 5mm;">';
      
      for (const block of group) {
        const content = block.processedContent || {};
        const settings = block.settings || {};
        
        const rawText = content.text || '';
        const replacedText = replaceVariables(rawText, data);
        const textWithBreaks = replacedText.replace(/\n/g, '<br/>');
        
        const fontSize = settings.fontSize || 'medium';
        const fontWeight = settings.fontWeight || 'normal';
        const showBorder = settings.showBorder || false;
        const alignment = settings.alignment || 'left';
        
        let fontSizePx = '10px';
        switch (fontSize) {
          case 'small':
            fontSizePx = '9px';
            break;
          case 'medium':
            fontSizePx = '10px';
            break;
          case 'large':
            fontSizePx = '12px';
            break;
        }
        
        const borderStyle = showBorder ? 'border: 1px solid #ccc; padding: 8px; border-radius: 4px;' : '';
        const fontWeightStyle = fontWeight === 'bold' ? 'font-weight: bold;' : '';
        
        // Use flex: 1 to distribute space and text-align for content alignment
        headerHTML += `<div style="flex: 1; text-align: ${alignment}; font-size: ${fontSizePx}; ${fontWeightStyle}">
          <div style="${borderStyle}">${textWithBreaks}</div>
        </div>`;
      }
      
      headerHTML += '</div>';
    } else {
      // Single block - render normally
      const block = group[0];
      const content = block.processedContent || {};
      const settings = block.settings || {};
      
      switch (block.type) {
        case 'logo':
          const logoUrl = settings.logoUrl || content.logoUrl;
          if (logoUrl) {
            const base64Url = await imageToBase64DataUrl(logoUrl);
            if (base64Url) {
              headerHTML += `<div style="text-align: ${settings.alignment || 'left'}; margin-bottom: 5mm;">
                <img src="${base64Url}" alt="Logo" style="max-width: ${settings.maxWidth || 200}px; height: auto;" />
              </div>`;
            }
          }
          break;
        
        case 'text':
          const rawText = content.text || '';
          const replacedText = replaceVariables(rawText, data);
          const textWithBreaks = replacedText.replace(/\n/g, '<br/>');
          
          const fontSize = settings.fontSize || 'medium';
          const fontWeight = settings.fontWeight || 'normal';
          const showBorder = settings.showBorder || false;
          const alignment = settings.alignment || 'left';
          
          let fontSizePx = '10px';
          switch (fontSize) {
            case 'small':
              fontSizePx = '9px';
              break;
            case 'medium':
              fontSizePx = '10px';
              break;
            case 'large':
              fontSizePx = '12px';
              break;
          }
          
          const borderStyle = showBorder ? 'border: 1px solid #ccc; padding: 8px; border-radius: 4px;' : '';
          const fontWeightStyle = fontWeight === 'bold' ? 'font-weight: bold;' : '';
          
          headerHTML += `<div style="text-align: ${alignment}; margin-bottom: 5mm; font-size: ${fontSizePx}; ${fontWeightStyle} ${borderStyle}">${textWithBreaks}</div>`;
          break;
        
        case 'companyInfo':
          const companyInfo = replaceVariables(content.companyInfo || '', data);
          headerHTML += `<div style="white-space: pre-wrap; margin-bottom: 5mm; line-height: 1.4;">${companyInfo}</div>`;
          break;
      }
    }
  }
  
  headerHTML += '</div>';
  return headerHTML;
}

/**
 * Generates footer template HTML for Puppeteer PDF with repeating footers from blocks
 * This renders blocks from the pageFooter zone on every page
 */
function generateBlockBasedFooterTemplate(pageFooterBlocks: any[], data: any): string {
  if (!pageFooterBlocks || pageFooterBlocks.length === 0) {
    return '';
  }
  
  // Simplified block rendering for footers
  // Note: No border to avoid visible lines in PDF
  let footerHTML = '<div style="width: 100%; font-size: 9px; padding: 5mm 15mm 10mm 15mm;">';
  
  pageFooterBlocks.forEach(block => {
    const content = block.processedContent || {};
    const settings = block.settings || {};
    
    switch (block.type) {
      case 'text':
        const rawText = content.text || '';
        const replacedText = replaceVariables(rawText, data);
        const textWithBreaks = replacedText.replace(/\n/g, '<br/>');
        
        const fontSize = settings.fontSize || 'medium';
        const fontWeight = settings.fontWeight || 'normal';
        const showBorder = settings.showBorder || false;
        const alignment = settings.alignment || 'left';
        
        let fontSizePx = '9px';
        switch (fontSize) {
          case 'small':
            fontSizePx = '8px';
            break;
          case 'medium':
            fontSizePx = '9px';
            break;
          case 'large':
            fontSizePx = '11px';
            break;
        }
        
        const borderStyle = showBorder ? 'border: 1px solid #ccc; padding: 8px; border-radius: 4px;' : '';
        const fontWeightStyle = fontWeight === 'bold' ? 'font-weight: bold;' : '';
        
        footerHTML += `<div style="text-align: ${alignment}; margin-bottom: 3mm; font-size: ${fontSizePx}; ${fontWeightStyle} ${borderStyle}">${textWithBreaks}</div>`;
        break;
      
      case 'companyInfo':
        const companyInfo = replaceVariables(content.companyInfo || '', data);
        footerHTML += `<div style="white-space: pre-wrap; margin-bottom: 3mm; line-height: 1.3;">${companyInfo}</div>`;
        break;
    }
  });
  
  footerHTML += '</div>';
  return footerHTML;
}

/**
 * Generates a PDF from a report using Puppeteer
 */
export async function generatePDF(report: GeneratedReport): Promise<Buffer> {
  const html = generateReportHTML(report);
  
  // Separate pageHeader and pageFooter blocks from the report's blocks
  const pageHeaderBlocks = report.blocks.filter(b => b.layoutZone === 'pageHeader').sort((a, b) => a.orderIndex - b.orderIndex);
  const pageFooterBlocks = report.blocks.filter(b => b.layoutZone === 'pageFooter').sort((a, b) => a.orderIndex - b.orderIndex);
  
  // Debug: Log pageHeader blocks to see what data we have
  if (pageHeaderBlocks.length > 0) {
    console.log('[PDF] Page header blocks:', JSON.stringify(pageHeaderBlocks.map(b => ({
      type: b.type,
      layoutZone: b.layoutZone,
      settings: b.settings,
      content: b.content,
      processedContent: b.processedContent
    })), null, 2));
  }
  
  // Find the Chromium binary path first (needed for both measurement and PDF generation)
  // Falls back to Puppeteer's bundled browser if system chromium not found
  let chromiumPath: string | undefined;
  chromiumPath = await findChromiumPath();
  
  if (!chromiumPath) {
    console.log('[PDF] System chromium not found, will use Puppeteer bundled browser');
  }
  
  // Generate header and footer templates from blocks
  const headerTemplate = await generateBlockBasedHeaderTemplate(pageHeaderBlocks, report.data);
  const footerTemplate = generateBlockBasedFooterTemplate(pageFooterBlocks, report.data);
  const displayHeaderFooter = !!headerTemplate || !!footerTemplate;
  
  // Dynamically calculate margins based on actual content height
  let topMargin = '0mm';
  let bottomMargin = '0mm';
  
  if (headerTemplate) {
    const headerHeight = await measureContentHeight(headerTemplate, chromiumPath);
    topMargin = `${headerHeight}mm`;
    console.log('[PDF] Dynamic header margin:', topMargin);
  }
  
  if (footerTemplate) {
    const footerHeight = await measureContentHeight(footerTemplate, chromiumPath);
    bottomMargin = `${footerHeight}mm`;
    console.log('[PDF] Dynamic footer margin:', bottomMargin);
  }
  
  // Launch Puppeteer browser - use system chromium if found, otherwise fall back to bundled browser
  const launchOptions: any = {
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-gpu',
    ],
  };
  
  if (chromiumPath) {
    launchOptions.executablePath = chromiumPath;
  }
  
  const browser = await puppeteer.launch(launchOptions);
  
  try {
    const page = await browser.newPage();
    
    // Set content and wait for network to be idle (ensures images load)
    await page.setContent(html, {
      waitUntil: 'networkidle0',
      timeout: 90000,
    });
    
    // Additional wait to ensure all images are fully rendered
    await page.evaluate(() => {
      return Promise.all(
        Array.from(document.images)
          .filter(img => !img.complete)
          .map(img => new Promise(resolve => {
            img.onload = img.onerror = resolve;
          }))
      );
    });
    
    // Small additional delay to ensure rendering is complete
    await new Promise(resolve => setTimeout(resolve, 1000));
    
    // Generate PDF with optional headers/footers
    const pdf = await page.pdf({
      format: 'A4',
      printBackground: true,
      displayHeaderFooter,
      headerTemplate: headerTemplate || '<div></div>',
      footerTemplate: footerTemplate || '<div></div>',
      margin: {
        top: topMargin,
        right: '0mm',
        bottom: bottomMargin,
        left: '0mm',
      },
    });
    
    return Buffer.from(pdf);
  } finally {
    await browser.close();
  }
}
