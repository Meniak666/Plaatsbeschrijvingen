import puppeteer from 'puppeteer';
import { exec } from 'node:child_process';
import { promisify } from 'node:util';
import type { GeneratedReport } from './report-generator.js';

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
 * Converts report blocks to HTML for PDF rendering
 */
function generateReportHTML(report: GeneratedReport): string {
  const { template, blocks } = report;
  
  // Extract survey language for translations (default to 'nl')
  const surveyLanguage = report.data.aiLanguage || 'nl';
  
  // Group blocks by zone using new zone keys
  const blocksByZone: Record<string, any[]> = {
    header: [],
    body: [],
    footer: [],
  };
  
  blocks.forEach(block => {
    if (blocksByZone[block.layoutZone]) {
      blocksByZone[block.layoutZone].push(block);
    }
  });
  
  // Group blocks by alignment within each zone
  // Check both block.alignment and block.settings.alignment
  const groupByAlignment = (zoneBlocks: any[]) => {
    const getAlignment = (b: any) => b.alignment || b.settings?.alignment || "left";
    const left = zoneBlocks.filter(b => getAlignment(b) === "left");
    const center = zoneBlocks.filter(b => getAlignment(b) === "center");
    const right = zoneBlocks.filter(b => getAlignment(b) === "right");
    return { left, center, right };
  };
  
  const headerAligned = groupByAlignment(blocksByZone.header);
  const bodyAligned = groupByAlignment(blocksByZone.body);
  const footerAligned = groupByAlignment(blocksByZone.footer);
  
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
        return `<div class="block-text" style="text-align: ${settings.alignment || 'left'}; font-size: ${settings.fontSize || 14}px; white-space: pre-wrap;">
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
        
        return `<div class="block-company-info" style="font-size: 12px; line-height: 1.6;">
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
            <img src="${absoluteImageUrl}" alt="${caption || 'Site Image'}" style="max-width: ${maxWidth}; height: auto; border-radius: 8px;" />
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
        
        return `<div class="block-contacts">
          <hr style="border: none; border-top: 1px solid #e0e0e0; margin: 1rem 0;" />
          ${content.title ? `<h3 style="margin: 0 0 1rem 0; font-size: 16px;">${content.title}</h3>` : `<h3 style="margin: 0 0 1rem 0; font-size: 16px;">${defaultTitle}</h3>`}
          ${contactsHTML}
          <hr style="border: none; border-top: 1px solid #e0e0e0; margin: 1rem 0;" />
        </div>`;
      
      case 'reportData':
        // Check if this is a template-based survey
        const hasTemplateData = report.data.hasTemplateData && report.data.templateSurveyData;
        
        if (hasTemplateData) {
          // Template-based survey rendering
          const templateSurveyData = report.data.templateSurveyData;
          const displayFormat = settings.displayFormat || 'sections';
          
          let html = '<div class="block-report-data">';
          
          // Render each subject
          templateSurveyData.forEach((subject: any) => {
            // Subject header - bold, centered, underlined
            html += `
              <div class="subject-header" style="text-align: center; margin: 2rem 0 1rem 0;">
                <h2 style="font-size: 18px; font-weight: bold; text-decoration: underline; margin: 0;">
                  ${subject.subjectName}
                </h2>
              </div>
            `;
            
            // Render each subsection
            subject.subsections.forEach((subsection: any) => {
              // Subsection header
              html += `
                <div class="subsection-header" style="margin: 1.5rem 0 0.75rem 0;">
                  <h3 style="font-size: 16px; font-weight: bold; margin: 0;">
                    ${subsection.subsectionName}
                  </h3>
                </div>
              `;
              
              // Render selected texts with color coding
              if (subsection.selectedTexts && subsection.selectedTexts.length > 0) {
                html += '<div class="selected-texts" style="margin-bottom: 1rem;">';
                subsection.selectedTexts.forEach((textObj: { text: string; status: string }, index: number) => {
                  // Determine color coding based on status
                  let bgColor, borderColor;
                  if (textObj.status === 'ok') {
                    bgColor = '#dcfce7'; // green-100
                    borderColor = '#4ade80'; // green-400
                  } else if (textObj.status === 'not-ok') {
                    bgColor = '#fee2e2'; // red-100
                    borderColor = '#f87171'; // red-400
                  } else {
                    bgColor = '#f3f4f6'; // gray-100
                    borderColor = '#9ca3af'; // gray-400
                  }
                  
                  html += `
                    <div style="padding: 0.5rem; margin-bottom: 0.5rem; background: ${bgColor}; border: 1px solid ${borderColor}; border-radius: 4px;">
                      <p style="font-size: 12px; margin: 0;">${textObj.text}</p>
                    </div>
                  `;
                });
                html += '</div>';
              }
              
              // Render custom violations
              if (subsection.customViolations && subsection.customViolations.length > 0) {
                html += '<div class="custom-violations" style="margin-bottom: 1rem;">';
                subsection.customViolations.forEach((violation: string, index: number) => {
                  html += `
                    <div style="padding: 0.5rem; margin-bottom: 0.5rem; background: #fef2f2; border: 1px solid #fca5a5; border-radius: 4px;">
                      <p style="font-size: 12px; margin: 0;">${violation}</p>
                    </div>
                  `;
                });
                html += '</div>';
              }
              
              // Render notes
              if (subsection.notes) {
                html += `
                  <div class="subsection-notes" style="margin-bottom: 1rem;">
                    <p style="font-size: 12px; margin: 0; white-space: pre-wrap;">${subsection.notes}</p>
                  </div>
                `;
              }
              
              // Render photos
              if (subsection.photoUrls && subsection.photoUrls.length > 0 && settings.includePhotos !== false) {
                html += '<div class="subsection-photos" style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 0.5rem; margin-bottom: 1rem;">';
                subsection.photoUrls.forEach((photoUrl: string) => {
                  html += `
                    <div>
                      <img src="${makeAbsoluteUrl(photoUrl)}" alt="Subsection photo" style="width: 100%; height: auto; border-radius: 4px; object-fit: cover;" />
                    </div>
                  `;
                });
                html += '</div>';
              }
            });
          });
          
          html += '</div>';
          return html;
        }
        
        // Check if this is a V2 survey (has findings instead of surveyResponses)
        const isV2Survey = report.data.totalFindings || report.data.violations || report.data.goodPractices;
        
        if (isV2Survey) {
          const totalFindings = parseInt(report.data.totalFindings || '0');
          const totalViolations = parseInt(report.data.totalViolations || '0');
          const totalGoodPractices = parseInt(report.data.totalGoodPractices || '0');
          const displayFormat = settings.displayFormat || 'sections';
          const categoryFilter = settings.categoryFilter || '';
          
          // Category Layout - colored backgrounds with photos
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
            
            // Group findings by category
            const findingsByCategory: Record<string, any[]> = {};
            findingsArray.forEach((finding: any) => {
              const category = finding.category || 'Other';
              if (!findingsByCategory[category]) {
                findingsByCategory[category] = [];
              }
              findingsByCategory[category].push(finding);
            });
            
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
            
            // Render findings grouped by category
            Object.keys(findingsByCategory).forEach((category) => {
              // Wrap category and its findings in a section
              html += `<div class="category-section">`;
              
              // Category header - bold, centered, underlined
              html += `
                <div class="category-header" style="text-align: center; margin: 2rem 0 1rem 0;">
                  <h2 style="font-size: 18px; font-weight: bold; text-decoration: underline; margin: 0;">
                    ${category}
                  </h2>
                </div>
              `;
              
              // Render findings for this category
              findingsByCategory[category].forEach((finding: any) => {
                const isPositive = finding.isPositive === true;
                const bgColor = isPositive ? '#f0fdf4' : '#fef2f2';
                const borderColor = isPositive ? '#86efac' : '#fca5a5';
                
                html += `
                  <div class="finding-block" style="display: flex; gap: 1rem; padding: 1rem; margin-bottom: 1rem; background: ${bgColor}; border: 1px solid ${borderColor}; border-radius: 4px;">
                    <div style="flex: 1;">
                      <p style="font-size: 12px; line-height: 1.6; margin: 0 0 0.5rem 0;">
                        ${finding.description || ''}
                      </p>
                      ${finding.solution ? `
                        <p style="font-size: 12px; line-height: 1.6; color: #2563eb; margin: 0;">
                          <strong>${surveyLanguage === 'nl' ? 'Oplossing:' : 'Solution:'}</strong> ${finding.solution}
                        </p>
                      ` : ''}
                    </div>
                    ${finding.photoUrl && settings.includePhotos !== false ? `
                      <div style="flex-shrink: 0; width: 180px;">
                        <img src="${makeAbsoluteUrl(finding.photoUrl)}" alt="Finding photo" style="width: 100%; height: auto; border-radius: 4px; object-fit: cover;" />
                      </div>
                    ` : ''}
                  </div>
                `;
              });
              
              html += `</div>`; // Close category-section
            });
            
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
  };
  
  // Generate zone HTML with horizontal alignment
  const headerHTML = renderZone(headerAligned);
  const bodyHTML = renderZone(bodyAligned);
  const footerHTML = renderZone(footerAligned);
  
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
      
      /* Prevent page breaks inside content blocks */
      .block-report-data > div {
        page-break-inside: avoid;
        break-inside: avoid;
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
