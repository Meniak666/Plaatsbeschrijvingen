import puppeteer from 'puppeteer';
import { exec } from 'node:child_process';
import { promisify } from 'node:util';
import type { GeneratedReport } from './report-generator.js';
import { renderReportDataTemplate, type ViolationFinding, type ReportDataContext } from './report-data-renderer';

const execAsync = promisify(exec);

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
  // In production, you might want to use an environment variable for the base URL
  const baseUrl = process.env.BASE_URL || 'http://localhost:5000';
  const absoluteUrl = url.startsWith('/') ? `${baseUrl}${url}` : `${baseUrl}/${url}`;
  
  return absoluteUrl;
}

/**
 * Render findings using Report Data Template system
 * REQUIRES a Report Data Template - no V1 fallback
 */
function renderFindingsWithTemplate(
  findingsData: any[],
  reportDataTemplate?: { template: any; blocks: any[] }
): string {
  // Convert findings to ViolationFinding format
  const findings: ViolationFinding[] = findingsData.map((f: any) => ({
    id: f.id || '',
    category: f.category || 'Uncategorized',
    text: f.description || '',
    severity: (f.severity || 'medium') as 'high' | 'medium' | 'low',
    sentiment: f.isPositive 
      ? 'good_practice' 
      : (f.solution ? 'solution' : 'violation') as 'violation' | 'good_practice' | 'solution' | 'observation',
    photos: f.photoUrl ? [{ url: f.photoUrl, caption: f.photoCaption }] : [],
    timestamp: f.timestamp ? new Date(f.timestamp) : undefined,
  }));

  // Build context
  const context: ReportDataContext = {
    findings,
    categories: Array.from(new Set(findings.map(f => f.category))),
    statistics: {
      totalCount: findings.length,
      bySeverity: findings.reduce((acc, f) => {
        acc[f.severity] = (acc[f.severity] || 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      byCategory: findings.reduce((acc, f) => {
        acc[f.category] = (acc[f.category] || 0) + 1;
        return acc;
      }, {} as Record<string, number>),
    },
  };

  // Report Data Template is REQUIRED
  if (!reportDataTemplate) {
    throw new Error('Report Data Template is required. Please ensure the Client has a Report Type with a defaultReportDataTemplateId configured.');
  }

  return renderReportDataTemplate(
    reportDataTemplate.template,
    reportDataTemplate.blocks,
    context
  );
}

/**
 * Converts report blocks to HTML for PDF rendering
 */
function generateReportHTML(report: GeneratedReport): string {
  const { template, blocks } = report;
  
  // Extract survey language for translations (default to 'nl')
  const surveyLanguage = report.data.aiLanguage || 'nl';
  
  // Group blocks by zone - support ALL zones, not just header/body/footer
  const blocksByZone: Record<string, any[]> = {};
  
  blocks.forEach(block => {
    const zone = block.layoutZone || 'body'; // Default to body if no zone specified
    if (!blocksByZone[zone]) {
      blocksByZone[zone] = [];
    }
    blocksByZone[zone].push(block);
  });
  
  // Group blocks by alignment within each zone
  // Check both block.alignment and block.settings.alignment
  const groupByAlignment = (zoneBlocks: any[]) => {
    if (!zoneBlocks || zoneBlocks.length === 0) {
      return { left: [], center: [], right: [] };
    }
    const getAlignment = (b: any) => b.alignment || b.settings?.alignment || "left";
    const left = zoneBlocks.filter(b => getAlignment(b) === "left");
    const center = zoneBlocks.filter(b => getAlignment(b) === "center");
    const right = zoneBlocks.filter(b => getAlignment(b) === "right");
    return { left, center, right };
  };
  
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
          // Use settings.maxWidth if specified, otherwise default to 300px (larger than before)
          const maxWidth = settings.maxWidth || 300;
          return `<div class="block-logo" style="text-align: ${settings.alignment || 'left'};">
            <img src="${absoluteLogoUrl}" alt="Logo" style="max-width: ${maxWidth}px; height: auto;" />
          </div>`;
        }
        return `<div class="block-logo placeholder">Logo</div>`;
      
      case 'text':
        return `<div class="block-text" style="text-align: ${settings.alignment || 'left'}; font-size: ${settings.fontSize || 14}px;">
          ${content.text || ''}
        </div>`;
      
      case 'reportHeader':
        return `<div class="block-report-header">
          ${content.title ? `<h1 style="margin: 0 0 0.5rem 0; font-size: 24px; font-weight: bold;">${content.title}</h1>` : ''}
          ${content.subtitle ? `<p style="margin: 0; font-size: 14px; color: #666;">${content.subtitle}</p>` : ''}
        </div>`;
      
      case 'companyInfo':
        const lines: string[] = [];
        if (content.companyName && settings.showCompanyName) lines.push(`<div style="margin-bottom: 4px;"><strong>${content.companyName}</strong></div>`);
        if (content.address && settings.showAddress) lines.push(`<div style="margin-bottom: 4px;">${content.address}</div>`);
        if (content.phone && settings.showPhone) lines.push(`<div style="margin-bottom: 4px;">Phone: ${content.phone}</div>`);
        if (content.email && settings.showEmail) lines.push(`<div style="margin-bottom: 4px;">Email: ${content.email}</div>`);
        if (content.website && settings.showWebsite) lines.push(`<div style="margin-bottom: 4px;">Website: ${content.website}</div>`);
        
        // Support alignment from both block.alignment and settings.alignment
        const companyAlign = block.alignment || settings.alignment || 'left';
        return `<div class="block-company-info" style="font-size: 12px; line-height: 1.6; text-align: ${companyAlign};">
          ${lines.join('')}
        </div>`;
      
      case 'siteImage':
        // Check settings.imageUrl first, then fall back to reportData
        const imageUrl = settings.imageUrl || report.data.siteImage || report.data.globalPhotoUrl;
        if (imageUrl) {
          const absoluteImageUrl = makeAbsoluteUrl(imageUrl);
          
          // Backward compatible caption: prefer settings.caption, fallback to content.caption
          const caption = settings.caption || content.caption || "";
          const showCaption = settings.showCaption !== false; // Default to true
          
          // Determine max-width based on size setting (aligned with Tailwind breakpoints)
          const size = settings.size || 'medium';
          let maxWidth = '672px'; // default (medium = max-w-2xl = 42rem = 672px)
          switch (size) {
            case 'small':
              maxWidth = '384px'; // max-w-sm = 24rem = 384px
              break;
            case 'medium':
              maxWidth = '672px'; // max-w-2xl = 42rem = 672px
              break;
            case 'large':
              maxWidth = '896px'; // max-w-4xl = 56rem = 896px
              break;
            case 'full':
              maxWidth = '100%';
              break;
          }
          
          return `<div class="block-site-image" style="text-align: center; margin: 1rem 0;">
            <img src="${absoluteImageUrl}" alt="${caption || 'Site Image'}" style="max-width: ${maxWidth}; width: 100%; height: auto; border-radius: 8px; box-shadow: 0 1px 3px rgba(0,0,0,0.1);" />
            ${showCaption ? `<div style="width: 100%; height: 2px; background: linear-gradient(to right, transparent, #cbd5e1, transparent); margin-top: 0.75rem;"></div>` : ''}
            ${showCaption && caption ? `<p style="margin-top: 0.5rem; font-size: 12px; color: #666;">${caption}</p>` : ''}
          </div>`;
        }
        return `<div class="block-site-image placeholder">Site Image</div>`;
      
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
          
          if (isCompactLayout) {
            // Compact layout: truly compact with all info on same line, no boxes, no labels
            const parts = [];
            if (showName && contact.name) parts.push(contact.name);
            if (showRole && contact.role) parts.push(contact.role);
            if (showEmail && contact.email) parts.push(contact.email);
            if (showPhone && contact.phone) parts.push(contact.phone);
            
            return `
              <div style="margin-bottom: 0.5rem; font-size: 12px;">
                ${parts.join(' - ')}
              </div>
            `;
          } else {
            // Default stacked layout
            return `
              <div style="margin-bottom: 1rem; padding: 0.75rem; border: 1px solid #e0e0e0; border-radius: 4px;">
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
        
        // Support alignment from both block.alignment and settings.alignment
        const contactAlign = block.alignment || settings.alignment || 'left';
        return `<div class="block-contacts" style="text-align: ${contactAlign};">
          ${content.title ? `<h3 style="margin: 0 0 1rem 0; font-size: 16px;">${content.title}</h3>` : `<h3 style="margin: 0 0 1rem 0; font-size: 16px;">${defaultTitle}</h3>`}
          ${contactsHTML}
        </div>`;
      
      case 'reportData':
        // Check if this is a V2 survey (has findings instead of surveyResponses)
        const isV2Survey = report.data.totalFindings || report.data.violations || report.data.goodPractices;
        
        if (isV2Survey) {
          const totalFindings = parseInt(report.data.totalFindings || '0');
          const totalViolations = parseInt(report.data.totalViolations || '0');
          const totalGoodPractices = parseInt(report.data.totalGoodPractices || '0');
          
          // NEW SIMPLIFIED LOGIC: Report Data Template is the single source of truth
          // Each block has its own reportDataTemplate that was fetched based on settings.reportDataTemplateId
          // This ensures each reportData block can use a different template for maximum flexibility
          const blockSpecificTemplate = (block as any).reportDataTemplate || report.reportDataTemplate;
          
          // If a template is selected, use it (all formatting comes from the template)
          // Otherwise, fall back to legacy rendering with backward-compatible settings support
          if (blockSpecificTemplate) {
            // Parse findingsData if it's a string
            let findingsArray: any[] = [];
            try {
              findingsArray = typeof report.data.findingsData === 'string' 
                ? JSON.parse(report.data.findingsData) 
                : (report.data.findingsData || []);
            } catch (e) {
              console.error('Failed to parse findingsData in PDF generator:', e);
              findingsArray = [];
            }
            
            if (findingsArray.length === 0) {
              return '<div class="block-report-data"><p style="font-size: 12px; color: #666;">No findings available</p></div>';
            }
            
            // Convert absolute URLs for photos
            findingsArray = findingsArray.map((f: any) => ({
              ...f,
              photoUrl: f.photoUrl ? makeAbsoluteUrl(f.photoUrl) : null
            }));
            
            // Use Report Data Template rendering system
            // The template contains ALL formatting logic (display mode, filters, colors, layout)
            const renderedFindings = renderFindingsWithTemplate(
              findingsArray,
              blockSpecificTemplate
            );
            
            // AI intro text support: templates should handle this themselves via their block configuration
            // For backward compatibility, we still inject it if showIntroText is not explicitly disabled
            let html = '<div class="block-report-data">';
            const showIntroText = settings.showIntroText !== false;
            const aiIntroText = report.data.aiIntroText || '';
            
            if (showIntroText && aiIntroText) {
              html += `
                <div style="padding: 1rem; margin-bottom: 1.5rem; background: #eff6ff; border: 1px solid #93c5fd; border-radius: 4px;">
                  <p style="font-size: 12px; line-height: 1.6; margin: 0;">
                    ${aiIntroText}
                  </p>
                </div>
              `;
            }
            
            html += renderedFindings;
            html += '</div>';
            return html;
          }
          
          // LEGACY FALLBACK: Support old blocks with displayFormat/categoryFilter settings
          // This ensures backward compatibility for existing PDFs
          const displayFormat = settings.displayFormat || 'sections';
          const categoryFilter = settings.categoryFilter || '';
          
          if (displayFormat === 'categoryLayout') {
            // Parse findingsData if it's a string
            let findingsArray: any[] = [];
            try {
              findingsArray = typeof report.data.findingsData === 'string' 
                ? JSON.parse(report.data.findingsData) 
                : (report.data.findingsData || []);
            } catch (e) {
              console.error('Failed to parse findingsData in PDF generator:', e);
              findingsArray = [];
            }
            
            // Filter by category if specified (treat "__all__" as no filter)
            if (categoryFilter && categoryFilter !== '__all__') {
              findingsArray = findingsArray.filter((f: any) => f.category === categoryFilter);
            }
            
            if (findingsArray.length === 0) {
              return '<div class="block-report-data"><p style="font-size: 12px; color: #666;">No findings available for this category</p></div>';
            }
            
            // Convert absolute URLs for photos
            findingsArray = findingsArray.map((f: any) => ({
              ...f,
              photoUrl: f.photoUrl ? makeAbsoluteUrl(f.photoUrl) : null
            }));
            
            // Use V1 fallback rendering
            const renderedFindings = renderFindingsWithTemplate(
              findingsArray,
              undefined // No template = V1 fallback
            );
            
            let html = '<div class="block-report-data">';
            
            // AI-generated introduction text
            const showIntroText = settings.showIntroText !== false;
            const aiIntroText = report.data.aiIntroText || '';
            
            if (showIntroText && aiIntroText) {
              html += `
                <div style="padding: 1rem; margin-bottom: 1.5rem; background: #eff6ff; border: 1px solid #93c5fd; border-radius: 4px;">
                  <p style="font-size: 12px; line-height: 1.6; margin: 0;">
                    ${aiIntroText}
                  </p>
                </div>
              `;
            }
            
            html += renderedFindings;
            html += '</div>';
            return html;
          }
          
          // Default layout
          let html = `<div class="block-report-data">`;
          html += `<h3 style="margin: 0 0 1rem 0; font-size: 16px; font-weight: bold;">${settings.title || 'Survey Results'}</h3>`;
          
          // AI-generated introduction text
          const showIntroText = settings.showIntroText !== false;
          const aiIntroText = report.data.aiIntroText || '';
          
          if (showIntroText && aiIntroText) {
            html += `
              <div style="padding: 1rem; margin-bottom: 1.5rem; background: #eff6ff; border: 1px solid #93c5fd; border-radius: 4px;">
                <p style="font-size: 12px; line-height: 1.6; margin: 0;">
                  ${aiIntroText}
                </p>
              </div>
            `;
          }
          
          if (settings.showSummary) {
            html += `
              <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 1rem; margin-bottom: 1.5rem; padding: 1rem; background: #f5f5f5; border-radius: 4px;">
                <div style="text-align: center;">
                  <div style="font-size: 24px; font-weight: bold; margin-bottom: 0.25rem;">${totalFindings}</div>
                  <div style="font-size: 12px; color: #666;">Total Findings</div>
                </div>
                <div style="text-align: center;">
                  <div style="font-size: 24px; font-weight: bold; color: #dc2626; margin-bottom: 0.25rem;">${totalViolations}</div>
                  <div style="font-size: 12px; color: #666;">Violations</div>
                </div>
                <div style="text-align: center;">
                  <div style="font-size: 24px; font-weight: bold; color: #16a34a; margin-bottom: 0.25rem;">${totalGoodPractices}</div>
                  <div style="font-size: 12px; color: #666;">Good Practices</div>
                </div>
              </div>
            `;
          }
          
          if (settings.showDetails) {
            if (totalViolations > 0 && report.data.violations) {
              html += `
                <div style="margin-bottom: 1.5rem;">
                  <h4 style="margin: 0 0 0.5rem 0; font-size: 14px; font-weight: 600; color: #dc2626;">Safety Violations</h4>
                  <div style="font-size: 12px; white-space: pre-wrap; padding-left: 0.5rem; border-left: 2px solid #dc2626;">
                    ${report.data.violations}
                  </div>
                </div>
              `;
            }
            
            if (totalGoodPractices > 0 && report.data.goodPractices) {
              html += `
                <div style="margin-bottom: 1.5rem;">
                  <h4 style="margin: 0 0 0.5rem 0; font-size: 14px; font-weight: 600; color: #16a34a;">Good Practices</h4>
                  <div style="font-size: 12px; white-space: pre-wrap; padding-left: 0.5rem; border-left: 2px solid #16a34a;">
                    ${report.data.goodPractices}
                  </div>
                </div>
              `;
            }
          }
          
          html += `</div>`;
          return html;
        }
        
        // Legacy survey handling (placeholder for now)
        return `<div class="block-report-data">
          <p style="font-size: 12px; color: #666;">Report data visualization placeholder</p>
          <p style="font-size: 12px;">Survey responses and analysis would appear here</p>
        </div>`;
      
      case 'photoGallery':
        if (!Array.isArray(report.data.photos) || report.data.photos.length === 0) {
          return '<div class="block-photo-gallery"><p style="font-size: 12px; color: #666;">No photos available</p></div>';
        }
        
        const columns = settings.columns || 3;
        const showCaptions = settings.showCaptions !== false;
        const showSubsections = settings.showSubsections !== false;
        const galleryTitle = settings.title || (surveyLanguage === 'nl' ? 'Foto Gallerij' : surveyLanguage === 'fr' ? 'Galerie de photos' : 'Photo Gallery');
        
        const photosHTML = report.data.photos.map((photo: any) => {
          const absolutePhotoUrl = makeAbsoluteUrl(photo.url);
          return `
            <div style="break-inside: avoid; margin-bottom: 1rem;">
              <img src="${absolutePhotoUrl}" alt="${photo.caption || 'Site photo'}" style="width: 100%; height: auto; border-radius: 4px; object-fit: cover;" />
              ${showCaptions && photo.caption ? `<p style="margin-top: 0.5rem; font-size: 11px; color: #666; text-align: center;">${photo.caption}</p>` : ''}
              ${showSubsections && photo.subsectionName ? `<p style="margin-top: 0.25rem; font-size: 10px; color: #999; text-align: center; font-style: italic;">${photo.subsectionName}</p>` : ''}
            </div>
          `;
        }).join('');
        
        return `<div class="block-photo-gallery">
          ${galleryTitle ? `<h3 style="margin: 0 0 1rem 0; font-size: 16px;">${galleryTitle}</h3>` : ''}
          <div style="display: grid; grid-template-columns: repeat(${columns}, 1fr); gap: 1rem;">
            ${photosHTML}
          </div>
        </div>`;
      
      default:
        return `<div class="block-unknown">Unknown block type: ${block.type}</div>`;
    }
  };
  
  // Helper to render a zone with horizontal alignment
  const renderZone = (aligned: { left: any[], center: any[], right: any[] }) => {
    // Return empty string if all alignment buckets are empty
    if (aligned.left.length === 0 && aligned.center.length === 0 && aligned.right.length === 0) {
      return '';
    }
    
    // If only one alignment group has content, render it without flex layout
    const hasLeft = aligned.left.length > 0;
    const hasCenter = aligned.center.length > 0;
    const hasRight = aligned.right.length > 0;
    const alignmentCount = (hasLeft ? 1 : 0) + (hasCenter ? 1 : 0) + (hasRight ? 1 : 0);
    
    if (alignmentCount === 1) {
      // Only one alignment group - render blocks stacked vertically
      if (hasLeft) return aligned.left.map(renderBlock).join('\n');
      if (hasCenter) return aligned.center.map(renderBlock).join('\n');
      if (hasRight) return aligned.right.map(renderBlock).join('\n');
    }
    
    // Multiple alignment groups - use flex layout
    const leftHTML = aligned.left.map(renderBlock).join('\n');
    const centerHTML = aligned.center.map(renderBlock).join('\n');
    const rightHTML = aligned.right.map(renderBlock).join('\n');
    
    return `
      <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 1.5rem; width: 100%;">
        ${hasLeft ? `<div style="flex: 1; min-width: 0; text-align: left;">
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
  };
  
  // Render ALL zones in order - not just header/body/footer
  // Define zone order with special styling for known zones
  const knownZones = ['header', 'body', 'body-main', 'content', 'footer'];
  const allZoneNames = Array.from(new Set([...knownZones, ...Object.keys(blocksByZone)]));
  
  // Generate HTML for each zone
  const zonesHTML = allZoneNames
    .filter(zoneName => blocksByZone[zoneName] && blocksByZone[zoneName].length > 0)
    .map(zoneName => {
      const aligned = groupByAlignment(blocksByZone[zoneName]);
      const zoneContent = renderZone(aligned);
      
      if (!zoneContent) return '';
      
      // Apply special styling for known zones
      let zoneClass = 'zone';
      let zoneStyle = 'margin-bottom: 1rem;';
      
      if (zoneName === 'header') {
        zoneClass = 'header';
        zoneStyle = 'margin-bottom: 2rem;';
      } else if (zoneName === 'footer') {
        zoneClass = 'footer';
        zoneStyle = 'margin-top: 3rem; padding-top: 1rem; border-top: 1px solid #e0e0e0;';
      } else if (zoneName === 'body' || zoneName === 'body-main' || zoneName === 'content') {
        zoneClass = 'body';
        zoneStyle = 'margin-bottom: 1.5rem;';
      }
      
      return `
    <div class="${zoneClass}" style="${zoneStyle}">
      ${zoneContent}
    </div>`;
    })
    .join('\n');
  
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
      padding: 20mm;
      margin: 0 auto;
      background: white;
    }
    
    .header {
      margin-bottom: 2rem;
    }
    
    .body {
      margin-bottom: 1.5rem;
    }
    
    .zone {
      margin-bottom: 1rem;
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
      margin: 1rem 0;
      padding: 1rem;
      background: #f9f9f9;
      border-radius: 4px;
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
        padding: 15mm;
      }
    }
    
    @page {
      size: A4;
      margin: 0;
    }
  </style>
</head>
<body>
  <div class="page">
${zonesHTML}
  </div>
</body>
</html>
  `.trim();
}

/**
 * Generates a PDF from a report using Puppeteer
 */
export async function generatePDF(report: GeneratedReport): Promise<Buffer> {
  const html = generateReportHTML(report);
  
  // Find the Chromium binary path installed by Nix
  let chromiumPath: string | undefined;
  try {
    const { stdout } = await execAsync('which chromium');
    chromiumPath = stdout.trim();
  } catch (error) {
    console.warn('Could not find chromium via which command, falling back to default');
  }
  
  // Launch Puppeteer browser with system Chromium
  const browser = await puppeteer.launch({
    headless: true,
    executablePath: chromiumPath,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-gpu',
    ],
  });
  
  try {
    const page = await browser.newPage();
    
    // Set content
    await page.setContent(html, {
      waitUntil: 'networkidle0',
    });
    
    // Generate PDF
    const pdf = await page.pdf({
      format: 'A4',
      printBackground: true,
      margin: {
        top: '0mm',
        right: '0mm',
        bottom: '0mm',
        left: '0mm',
      },
    });
    
    return Buffer.from(pdf);
  } finally {
    await browser.close();
  }
}
