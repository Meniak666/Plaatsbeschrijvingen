import puppeteer from 'puppeteer';
import type { GeneratedReport } from './report-generator.js';

/**
 * Converts report blocks to HTML for PDF rendering
 */
function generateReportHTML(report: GeneratedReport): string {
  const { template, blocks } = report;
  
  // Group blocks by zone
  const blocksByZone: Record<string, any[]> = {
    topHeader: [],
    rightHeader: [],
    body: [],
    footer: [],
  };
  
  blocks.forEach(block => {
    if (blocksByZone[block.layoutZone]) {
      blocksByZone[block.layoutZone].push(block);
    }
  });
  
  // Generate HTML for each block
  const renderBlock = (block: any): string => {
    const content = block.processedContent || {};
    const settings = block.settings || {};
    
    switch (block.type) {
      case 'logo':
        if (settings.logoUrl) {
          return `<div class="block-logo" style="text-align: ${settings.alignment || 'left'};">
            <img src="${settings.logoUrl}" alt="Logo" style="max-width: ${settings.maxWidth || 200}px; height: auto;" />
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
        if (content.companyName && settings.showCompanyName) lines.push(`<strong>${content.companyName}</strong>`);
        if (content.address && settings.showAddress) lines.push(content.address);
        if (content.phone && settings.showPhone) lines.push(`Phone: ${content.phone}`);
        if (content.email && settings.showEmail) lines.push(`Email: ${content.email}`);
        if (content.website && settings.showWebsite) lines.push(`Website: ${content.website}`);
        
        return `<div class="block-company-info" style="font-size: 12px; line-height: 1.6;">
          ${lines.join('<br/>')}
        </div>`;
      
      case 'siteImage':
        if (settings.imageUrl) {
          return `<div class="block-site-image" style="text-align: center; margin: 1rem 0;">
            <img src="${settings.imageUrl}" alt="${content.caption || 'Site Image'}" style="max-width: 100%; height: auto;" />
            ${content.caption ? `<p style="margin-top: 0.5rem; font-size: 12px; color: #666;">${content.caption}</p>` : ''}
          </div>`;
        }
        return `<div class="block-site-image placeholder">Site Image</div>`;
      
      case 'contacts':
        if (!Array.isArray(report.data.contacts) || report.data.contacts.length === 0) {
          return '<div class="block-contacts"><p>No contacts available</p></div>';
        }
        
        const contactsHTML = report.data.contacts.map((contact: any) => `
          <div style="margin-bottom: 1rem; padding: 0.75rem; border: 1px solid #e0e0e0; border-radius: 4px;">
            ${settings.showName && contact.name ? `<div style="font-weight: bold; margin-bottom: 0.25rem;">${contact.name}</div>` : ''}
            ${settings.showRole && contact.role ? `<div style="font-size: 12px; color: #666; margin-bottom: 0.25rem;">${contact.role}</div>` : ''}
            ${settings.showEmail && contact.email ? `<div style="font-size: 12px;">Email: ${contact.email}</div>` : ''}
            ${settings.showPhone && contact.phone ? `<div style="font-size: 12px;">Phone: ${contact.phone}</div>` : ''}
          </div>
        `).join('');
        
        return `<div class="block-contacts">
          ${content.title ? `<h3 style="margin: 0 0 1rem 0; font-size: 16px;">${content.title}</h3>` : ''}
          ${contactsHTML}
        </div>`;
      
      case 'reportData':
        return `<div class="block-report-data">
          <p style="font-size: 12px; color: #666;">Report data visualization placeholder</p>
          <p style="font-size: 12px;">Survey responses and analysis would appear here</p>
        </div>`;
      
      default:
        return `<div class="block-unknown">Unknown block type: ${block.type}</div>`;
    }
  };
  
  // Generate zone HTML
  const topHeaderHTML = blocksByZone.topHeader.map(renderBlock).join('\n');
  const rightHeaderHTML = blocksByZone.rightHeader.map(renderBlock).join('\n');
  const bodyHTML = blocksByZone.body.map(renderBlock).join('\n');
  const footerHTML = blocksByZone.footer.map(renderBlock).join('\n');
  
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
    
    .header-top {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      margin-bottom: 1rem;
      gap: 2rem;
    }
    
    .header-left {
      flex: 1;
    }
    
    .header-right {
      flex: 0 0 auto;
      text-align: right;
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
    }
    
    @page {
      size: A4;
      margin: 0;
    }
  </style>
</head>
<body>
  <div class="page">
    ${topHeaderHTML || rightHeaderHTML ? `
    <div class="header">
      <div class="header-top">
        <div class="header-left">
          ${topHeaderHTML}
        </div>
        <div class="header-right">
          ${rightHeaderHTML}
        </div>
      </div>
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
  
  // Launch Puppeteer browser
  const browser = await puppeteer.launch({
    headless: true,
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
