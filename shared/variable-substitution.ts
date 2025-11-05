import { format } from "date-fns";
import { ReportDataContext } from "./report-variables";

export interface SubstitutionOptions {
  dateFormat?: string;
  numberFormat?: Intl.NumberFormatOptions;
  fallbackText?: string;
}

const DEFAULT_OPTIONS: SubstitutionOptions = {
  dateFormat: "MMM d, yyyy",
  numberFormat: { minimumFractionDigits: 0, maximumFractionDigits: 2 },
  fallbackText: "-",
};

export function getNestedValue(obj: any, path: string): any {
  const keys = path.split(".");
  let value = obj;

  for (const key of keys) {
    if (value == null) return null;
    value = value[key];
  }

  return value;
}

export function formatValue(value: any, options: SubstitutionOptions = {}): string {
  const opts = { ...DEFAULT_OPTIONS, ...options };

  if (value == null || value === "") {
    return opts.fallbackText || "";
  }

  // Handle Date objects
  if (value instanceof Date) {
    return format(value, opts.dateFormat!);
  }

  // Handle string dates
  if (typeof value === "string" && !isNaN(Date.parse(value))) {
    try {
      const date = new Date(value);
      return format(date, opts.dateFormat!);
    } catch {
      return value;
    }
  }

  // Handle numbers
  if (typeof value === "number") {
    return value.toLocaleString(undefined, opts.numberFormat);
  }

  // Handle booleans
  if (typeof value === "boolean") {
    return value ? "Yes" : "No";
  }

  // Handle arrays
  if (Array.isArray(value)) {
    return value.map(v => formatValue(v, options)).join(", ");
  }

  // Return as string and convert line breaks to <br> tags for HTML rendering
  return String(value).replace(/\n/g, '<br>');
}

export function substituteVariables(
  text: string,
  context: Partial<ReportDataContext>,
  options: SubstitutionOptions = {}
): string {
  // Regular expression to match {{variable}} or {{variable|format}}
  const variableRegex = /\{\{([^}|]+)(?:\|([^}]+))?\}\}/g;

  return text.replace(variableRegex, (match, variablePath, formatOptions, offset) => {
    const trimmedPath = variablePath.trim();
    
    // Special handling for expert.signature - return img tag
    if (trimmedPath === 'expert.signature') {
      const signatureUrl = getNestedValue(context, 'expert.signatureUrl');
      console.log('[SIGNATURE DEBUG] Looking for expert.signatureUrl');
      console.log('[SIGNATURE DEBUG] signatureUrl value:', signatureUrl);
      console.log('[SIGNATURE DEBUG] Full expert object:', context.expert);
      if (signatureUrl) {
        console.log('[SIGNATURE DEBUG] Returning img tag for:', signatureUrl);
        return `<img src="${signatureUrl}" style="max-width: 150px; max-height: 75px; display: block;" alt="Expert signature" />`;
      }
      console.log('[SIGNATURE DEBUG] No signature URL found');
      return ''; // No signature available
    }
    
    // Get the value from context using dot notation
    const value = getNestedValue(context, trimmedPath);

    // Apply formatting if specified
    const opts = { ...options };
    if (formatOptions) {
      const formatParts = formatOptions.trim().split(":");
      const formatType = formatParts[0];

      if (formatType === "date" && formatParts[1]) {
        opts.dateFormat = formatParts[1];
      } else if (formatType === "number" && formatParts[1]) {
        opts.numberFormat = { minimumFractionDigits: parseInt(formatParts[1]) || 0 };
      }
    }

    // Get formatted value
    let formattedValue = formatValue(value, opts);
    
    // Detect indentation: find start of current line and count leading spaces
    const textBeforeVariable = text.substring(0, offset);
    const lastNewlineIndex = textBeforeVariable.lastIndexOf('\n');
    const lineStart = lastNewlineIndex === -1 ? 0 : lastNewlineIndex + 1;
    const lineBeforeVariable = text.substring(lineStart, offset);
    
    // Extract leading whitespace (spaces and tabs)
    const indentMatch = lineBeforeVariable.match(/^([ \t]*)/);
    const indent = indentMatch ? indentMatch[1] : '';
    
    // If the formatted value contains <br> tags (from multi-line content),
    // add the same indentation after each <br> tag
    if (indent && formattedValue.includes('<br>')) {
      formattedValue = formattedValue.replace(/<br>/g, `<br>${indent}`);
    }

    return formattedValue;
  });
}

export function substituteAllBlockContent(
  content: Record<string, any>,
  context: Partial<ReportDataContext>,
  options: SubstitutionOptions = {}
): Record<string, any> {
  const result: Record<string, any> = {};

  for (const [key, value] of Object.entries(content)) {
    if (typeof value === "string") {
      result[key] = substituteVariables(value, context, options);
    } else if (typeof value === "object" && value !== null && !Array.isArray(value)) {
      result[key] = substituteAllBlockContent(value, context, options);
    } else {
      result[key] = value;
    }
  }

  return result;
}

export function hasVariables(text: string): boolean {
  return /\{\{[^}]+\}\}/.test(text);
}

export function extractVariableNames(text: string): string[] {
  const matches = text.matchAll(/\{\{([^}|]+)(?:\|[^}]+)?\}\}/g);
  return Array.from(matches).map(m => m[1].trim());
}
