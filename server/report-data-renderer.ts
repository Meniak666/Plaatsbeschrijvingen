/**
 * Report Data Renderer
 * Processes Report Data Templates and generates formatted HTML for PDF generation
 */

import type { ReportDataTemplate, ReportDataTemplateBlock } from "@shared/schema";

export interface ViolationFinding {
  id: string;
  category: string;
  text: string;
  severity: "high" | "medium" | "low";
  sentiment: "violation" | "good_practice" | "solution" | "observation";
  photos?: {
    url: string;
    caption?: string;
  }[];
  timestamp?: Date;
}

export interface ReportDataContext {
  findings: ViolationFinding[];
  categories?: string[];
  statistics?: {
    totalCount: number;
    bySeverity?: Record<string, number>;
    byCategory?: Record<string, number>;
  };
}

interface RendererBlock {
  id: string;
  type: string;
  label: string;
  orderIndex: number;
  settings: any;
}

/**
 * Render Report Data Template to HTML
 */
export function renderReportDataTemplate(
  template: ReportDataTemplate,
  blocks: RendererBlock[],
  context: ReportDataContext
): string {
  // Sort blocks by orderIndex
  const sortedBlocks = [...blocks].sort((a, b) => a.orderIndex - b.orderIndex);

  // Build HTML by processing each block
  const htmlParts: string[] = [];

  for (const block of sortedBlocks) {
    const blockHtml = renderBlock(block, context);
    if (blockHtml) {
      htmlParts.push(blockHtml);
    }
  }

  return htmlParts.join("\n\n");
}

/**
 * Render an individual block
 */
function renderBlock(block: RendererBlock, context: ReportDataContext): string {
  switch (block.type) {
    case "titleStyle":
      return renderTitleStyleBlock(block, context);
    case "textBoxStyle":
      return renderTextBoxStyleBlock(block, context);
    case "photoLayout":
      return renderPhotoLayoutBlock(block, context);
    case "statisticalSummary":
      return renderStatisticalSummaryBlock(block, context);
    case "categoryLayout":
      return renderCategoryLayoutBlock(block, context);
    case "conditionalSection":
      return renderConditionalSectionBlock(block, context);
    case "signatureBlock":
      return renderSignatureBlock(block, context);
    case "findingsDisplay":
      return renderFindingsDisplayBlock(block, context);
    default:
      return "";
  }
}

/**
 * Render Title Style Block
 * Applies styling to category/section titles
 */
function renderTitleStyleBlock(block: RendererBlock, context: ReportDataContext): string {
  const settings = block.settings || {};
  const fontSize = settings.fontSize || "18px";
  const fontWeight = settings.fontWeight || "bold";
  const textAlign = settings.textAlign || "center";
  const textDecoration = settings.textDecoration || "underline";
  const color = settings.color || "#000000";
  const marginBottom = settings.marginBottom || "12px";

  // This block defines global styles, not immediate output
  // Return empty string as it's applied elsewhere
  return "";
}

/**
 * Render Text Box Style Block
 * Formats violation/finding text boxes with colors and styling
 */
function renderTextBoxStyleBlock(block: RendererBlock, context: ReportDataContext): string {
  const settings = block.settings || {};
  const violationBgColor = settings.violationBgColor || "#fef2f2";
  const goodPracticeBgColor = settings.goodPracticeBgColor || "#f0fdf4";
  const solutionBgColor = settings.solutionBgColor || "#dbeafe";
  const borderRadius = settings.borderRadius || "4px";
  const padding = settings.padding || "12px";
  const marginBottom = settings.marginBottom || "8px";
  const showIcon = settings.showIcon !== false;

  const htmlParts: string[] = [];

  for (const finding of context.findings) {
    let bgColor = violationBgColor;
    let icon = "✗";
    let iconColor = "#ef4444";

    if (finding.sentiment === "good_practice") {
      bgColor = goodPracticeBgColor;
      icon = "✓";
      iconColor = "#22c55e";
    } else if (finding.sentiment === "solution") {
      bgColor = solutionBgColor;
      icon = "💡";
      iconColor = "#2563eb";
    }

    const iconHtml = showIcon 
      ? `<span style="color: ${iconColor}; font-weight: bold; margin-right: 8px;">${icon}</span>` 
      : "";

    htmlParts.push(`
      <div style="background-color: ${bgColor}; border-radius: ${borderRadius}; padding: ${padding}; margin-bottom: ${marginBottom};">
        ${iconHtml}${finding.text}
      </div>
    `);
  }

  return htmlParts.join("\n");
}

/**
 * Render Photo Layout Block
 * Controls how photos are displayed with findings
 */
function renderPhotoLayoutBlock(block: RendererBlock, context: ReportDataContext): string {
  const settings = block.settings || {};
  const width = settings.width || "180px";
  const position = settings.position || "right";
  const spacing = settings.spacing || "12px";
  const borderRadius = settings.borderRadius || "4px";
  const showCaption = settings.showCaption !== false;

  const htmlParts: string[] = [];

  for (const finding of context.findings) {
    if (!finding.photos || finding.photos.length === 0) continue;

    for (const photo of finding.photos) {
      const captionHtml = showCaption && photo.caption 
        ? `<div style="font-size: 12px; color: #6b7280; margin-top: 4px;">${photo.caption}</div>` 
        : "";

      if (position === "inline") {
        htmlParts.push(`
          <div style="margin-bottom: ${spacing};">
            <img src="${photo.url}" alt="${photo.caption || 'Photo'}" style="width: ${width}; border-radius: ${borderRadius}; display: block;" />
            ${captionHtml}
          </div>
        `);
      } else if (position === "right") {
        htmlParts.push(`
          <div style="float: right; margin-left: ${spacing}; margin-bottom: ${spacing}; width: ${width};">
            <img src="${photo.url}" alt="${photo.caption || 'Photo'}" style="width: 100%; border-radius: ${borderRadius}; display: block;" />
            ${captionHtml}
          </div>
        `);
      } else if (position === "left") {
        htmlParts.push(`
          <div style="float: left; margin-right: ${spacing}; margin-bottom: ${spacing}; width: ${width};">
            <img src="${photo.url}" alt="${photo.caption || 'Photo'}" style="width: 100%; border-radius: ${borderRadius}; display: block;" />
            ${captionHtml}
          </div>
        `);
      }
    }
  }

  return htmlParts.join("\n");
}

/**
 * Render Statistical Summary Block
 * Shows counts and statistics about findings
 */
function renderStatisticalSummaryBlock(block: RendererBlock, context: ReportDataContext): string {
  const settings = block.settings || {};
  const showTotalCount = settings.showTotalCount !== false;
  const showBySeverity = settings.showBySeverity !== false;
  const showByCategory = settings.showByCategory !== false;
  const layout = settings.layout || "horizontal";

  const htmlParts: string[] = [];

  if (showTotalCount) {
    htmlParts.push(`<strong>Total Findings:</strong> ${context.statistics?.totalCount || context.findings.length}`);
  }

  if (showBySeverity && context.statistics?.bySeverity) {
    const severityHtml = Object.entries(context.statistics.bySeverity)
      .map(([severity, count]) => `${severity}: ${count}`)
      .join(", ");
    htmlParts.push(`<strong>By Severity:</strong> ${severityHtml}`);
  }

  if (showByCategory && context.statistics?.byCategory) {
    const categoryHtml = Object.entries(context.statistics.byCategory)
      .map(([category, count]) => `${category}: ${count}`)
      .join(", ");
    htmlParts.push(`<strong>By Category:</strong> ${categoryHtml}`);
  }

  const separator = layout === "horizontal" ? " | " : "<br/>";
  return `<div style="margin-bottom: 16px; padding: 12px; background-color: #f9fafb; border-radius: 4px;">${htmlParts.join(separator)}</div>`;
}

/**
 * Render Category Layout Block
 * Groups findings by category (V1-style formatting)
 */
function renderCategoryLayoutBlock(block: RendererBlock, context: ReportDataContext): string {
  const settings = block.settings || {};
  const displayFormat = settings.displayFormat || "grouped";
  const showCategoryTitle = settings.showCategoryTitle !== false;
  const groupByCategory = settings.groupByCategory !== false;

  if (!groupByCategory) {
    // Flat list - just render all findings
    return context.findings.map(f => `<div style="margin-bottom: 8px;">${f.text}</div>`).join("\n");
  }

  // Group findings by category
  const grouped = new Map<string, ViolationFinding[]>();
  for (const finding of context.findings) {
    const category = finding.category || "Uncategorized";
    if (!grouped.has(category)) {
      grouped.set(category, []);
    }
    grouped.get(category)!.push(finding);
  }

  const htmlParts: string[] = [];

  for (const [category, findings] of Array.from(grouped.entries())) {
    if (showCategoryTitle) {
      htmlParts.push(`<h3 style="font-weight: bold; text-align: center; text-decoration: underline; margin-top: 16px; margin-bottom: 12px;">${category}</h3>`);
    }

    for (const finding of findings) {
      let bgColor = "#fef2f2";
      if (finding.sentiment === "good_practice") {
        bgColor = "#f0fdf4";
      } else if (finding.sentiment === "solution") {
        bgColor = "#dbeafe";
      }

      htmlParts.push(`
        <div style="background-color: ${bgColor}; border-radius: 4px; padding: 12px; margin-bottom: 8px;">
          ${finding.text}
        </div>
      `);
    }
  }

  return htmlParts.join("\n");
}

/**
 * Render Conditional Section Block
 * Shows content only if condition is met
 */
function renderConditionalSectionBlock(block: RendererBlock, context: ReportDataContext): string {
  const settings = block.settings || {};
  const condition = settings.condition || "hasSeverity";
  const value = settings.value || "";
  const showWhenTrue = settings.showWhenTrue !== false;

  let conditionMet = false;

  if (condition === "hasSeverity") {
    conditionMet = context.findings.some(f => f.severity === value);
  } else if (condition === "hasCategory") {
    conditionMet = context.findings.some(f => f.category === value);
  } else if (condition === "hasPhotos") {
    conditionMet = context.findings.some(f => f.photos && f.photos.length > 0);
  }

  // Determine if we should show content
  const shouldShow = showWhenTrue ? conditionMet : !conditionMet;

  if (!shouldShow) {
    return "";
  }

  return `<div style="margin-bottom: 16px;">
    <em>Conditional content displayed based on: ${condition} = ${value}</em>
  </div>`;
}

/**
 * Render Signature Block
 * Creates signature fields for approvals
 */
function renderSignatureBlock(block: RendererBlock, context: ReportDataContext): string {
  const settings = block.settings || {};
  const fields = settings.fields || ["inspector", "client"];
  const showDate = settings.showDate !== false;
  const layout = settings.layout || "horizontal";

  const containerStyle = layout === "horizontal" 
    ? "display: flex; gap: 32px; margin-top: 32px;" 
    : "margin-top: 32px;";

  const fieldStyle = layout === "horizontal"
    ? "flex: 1;"
    : "margin-bottom: 24px;";

  const htmlParts: string[] = [];

  if (fields.includes("inspector")) {
    htmlParts.push(`
      <div style="${fieldStyle}">
        <div style="border-bottom: 1px solid #000; padding-bottom: 4px; margin-bottom: 4px;">_____________________</div>
        <div style="font-size: 12px;"><strong>Inspector Signature</strong></div>
        ${showDate ? '<div style="font-size: 12px; color: #6b7280;">Date: __________</div>' : ''}
      </div>
    `);
  }

  if (fields.includes("client")) {
    htmlParts.push(`
      <div style="${fieldStyle}">
        <div style="border-bottom: 1px solid #000; padding-bottom: 4px; margin-bottom: 4px;">_____________________</div>
        <div style="font-size: 12px;"><strong>Client Signature</strong></div>
        ${showDate ? '<div style="font-size: 12px; color: #6b7280;">Date: __________</div>' : ''}
      </div>
    `);
  }

  return `<div style="${containerStyle}">${htmlParts.join("\n")}</div>`;
}

/**
 * Render Findings Display Block
 * Unified block for displaying findings in different formats (Photo Gallery / Full Details)
 */
function renderFindingsDisplayBlock(block: RendererBlock, context: ReportDataContext): string {
  const settings = block.settings || {};
  const displayMode = settings.displayMode || "photoGallery";
  const photoWidth = settings.photoWidth || "180px";
  const photoSpacing = settings.photoSpacing || "12px";
  const borderRadius = settings.borderRadius || "8px";
  const padding = settings.padding || "16px";
  const showPhotoCaption = settings.showPhotoCaption !== false;
  const showIcons = settings.showIcons !== false;
  const violationBgColor = settings.violationBgColor || "#fee2e2";
  const goodPracticeBgColor = settings.goodPracticeBgColor || "#dcfce7";

  if (displayMode === "stackedPhotos") {
    // Stacked Photos Mode - Flexible vertical layout with title above photo
    // Fully configurable: title styling, photo size, spacing, borders, backgrounds
    const titleFontSize = settings.titleFontSize || "16px";
    const titleFontWeight = settings.titleFontWeight || "bold";
    const titleAlign = settings.titleAlign || "center";
    const titleMarginBottom = settings.titleMarginBottom || "12px";
    const photoMaxWidth = settings.photoMaxWidth || "400px";
    const photoAlign = settings.photoAlign || "center";
    const itemSpacing = settings.itemSpacing || "24px";
    const showBackground = settings.showBackground !== false;
    const backgroundColor = settings.backgroundColor || "transparent";
    const showBorder = settings.showBorder === true;
    const borderColor = settings.borderColor || "#e5e7eb";
    const descriptionFontSize = settings.descriptionFontSize || "12px";
    const showDescription = settings.showDescription !== false;
    
    const htmlParts: string[] = [];

    for (const finding of context.findings) {
      if (!finding.photos || finding.photos.length === 0) continue;

      const containerStyle = `
        margin-bottom: ${itemSpacing};
        ${showBackground ? `background-color: ${backgroundColor};` : ''}
        ${showBorder ? `border: 1px solid ${borderColor};` : ''}
        ${showBackground || showBorder ? `padding: ${padding}; border-radius: ${borderRadius};` : ''}
      `.trim();

      for (const photo of finding.photos) {
        htmlParts.push(`
          <div style="${containerStyle}">
            <div style="text-align: ${titleAlign}; font-size: ${titleFontSize}; font-weight: ${titleFontWeight}; margin-bottom: ${titleMarginBottom};">
              ${finding.category}
            </div>
            <div style="text-align: ${photoAlign};">
              <img src="${photo.url}" alt="${finding.category}" style="max-width: ${photoMaxWidth}; width: 100%; height: auto; display: inline-block; border-radius: ${borderRadius};" />
            </div>
            ${showDescription && finding.text ? `
              <div style="text-align: ${titleAlign}; font-size: ${descriptionFontSize}; margin-top: 8px; color: #6b7280;">
                ${finding.text}
              </div>
            ` : ''}
            ${showPhotoCaption && photo.caption ? `
              <div style="text-align: ${titleAlign}; font-size: ${descriptionFontSize}; margin-top: 4px; color: #9ca3af; font-style: italic;">
                ${photo.caption}
              </div>
            ` : ''}
          </div>
        `);
      }
    }

    return htmlParts.join("\n");
  } else if (displayMode === "photoGallery") {
    // Photo Gallery Mode - Only show photos in a grid with category titles
    const htmlParts: string[] = [];

    for (const finding of context.findings) {
      if (!finding.photos || finding.photos.length === 0) continue;

      for (const photo of finding.photos) {
        htmlParts.push(`
          <div style="display: inline-block; width: ${photoWidth}; margin-right: ${photoSpacing}; margin-bottom: ${photoSpacing}; vertical-align: top;">
            <div style="border-radius: ${borderRadius}; overflow: hidden; box-shadow: 0 1px 3px rgba(0,0,0,0.1);">
              <img src="${photo.url}" alt="${finding.category}" style="width: 100%; height: auto; display: block;" />
            </div>
            <div style="padding: 8px 4px; text-align: center;">
              <div style="font-weight: 600; font-size: 13px; color: #1f2937; margin-bottom: 2px;">
                ${finding.category}
              </div>
              ${showPhotoCaption && photo.caption ? `
                <div style="font-size: 11px; color: #6b7280;">
                  ${photo.caption}
                </div>
              ` : ''}
            </div>
          </div>
        `);
      }
    }

    return `<div style="text-align: left;">${htmlParts.join("\n")}</div>`;
  } else {
    // Full Details Mode - Show photos with descriptions and AI analysis
    const htmlParts: string[] = [];

    for (const finding of context.findings) {
      let bgColor = violationBgColor;
      let icon = "✗";
      let iconColor = "#ef4444";

      if (finding.sentiment === "good_practice") {
        bgColor = goodPracticeBgColor;
        icon = "✓";
        iconColor = "#22c55e";
      } else if (finding.sentiment === "solution") {
        bgColor = "#dbeafe";
        icon = "💡";
        iconColor = "#2563eb";
      }

      const iconHtml = showIcons 
        ? `<span style="color: ${iconColor}; font-weight: bold; margin-right: 8px;">${icon}</span>` 
        : "";

      let photoHtml = "";
      if (finding.photos && finding.photos.length > 0) {
        const photo = finding.photos[0];
        photoHtml = `
          <img src="${photo.url}" alt="${photo.caption || finding.category}" 
               style="float: right; width: ${photoWidth}; margin-left: ${photoSpacing}; border-radius: ${borderRadius};" />
        `;
      }

      htmlParts.push(`
        <div style="background-color: ${bgColor}; border-radius: ${borderRadius}; padding: ${padding}; margin-bottom: ${photoSpacing}; overflow: auto;">
          ${photoHtml}
          <div style="font-weight: bold; margin-bottom: 4px;">${finding.category}</div>
          <div>${iconHtml}${finding.text}</div>
        </div>
      `);
    }

    return htmlParts.join("\n");
  }
}

/**
 * Generate default V1-style rendering (fallback when no template is provided)
 */
export function renderV1StyleFindings(findings: ViolationFinding[]): string {
  // Group by category
  const grouped = new Map<string, ViolationFinding[]>();
  for (const finding of findings) {
    const category = finding.category || "Uncategorized";
    if (!grouped.has(category)) {
      grouped.set(category, []);
    }
    grouped.get(category)!.push(finding);
  }

  const htmlParts: string[] = [];

  for (const [category, categoryFindings] of Array.from(grouped.entries())) {
    // V1-style category title: bold, centered, underlined
    htmlParts.push(`
      <h3 style="font-weight: bold; text-align: center; text-decoration: underline; margin-top: 16px; margin-bottom: 12px;">
        ${category}
      </h3>
    `);

    for (const finding of categoryFindings) {
      // V1-style colored backgrounds
      let bgColor = "#fef2f2"; // Red for violations
      let icon = "✗";
      let iconColor = "#ef4444";

      if (finding.sentiment === "good_practice") {
        bgColor = "#f0fdf4"; // Green for good practices
        icon = "✓";
        iconColor = "#22c55e";
      } else if (finding.sentiment === "solution") {
        bgColor = "#dbeafe"; // Blue for solutions
        icon = "💡";
        iconColor = "#2563eb";
      }

      // V1-style text box with photo on right (if available)
      let photoHtml = "";
      if (finding.photos && finding.photos.length > 0) {
        const photo = finding.photos[0]; // Use first photo
        photoHtml = `
          <img src="${photo.url}" alt="${photo.caption || 'Photo'}" 
               style="float: right; width: 180px; margin-left: 12px; border-radius: 4px;" />
        `;
      }

      htmlParts.push(`
        <div style="background-color: ${bgColor}; border-radius: 4px; padding: 12px; margin-bottom: 8px; overflow: auto;">
          ${photoHtml}
          <span style="color: ${iconColor}; font-weight: bold; margin-right: 8px;">${icon}</span>
          ${finding.text}
        </div>
      `);
    }
  }

  return htmlParts.join("\n");
}
