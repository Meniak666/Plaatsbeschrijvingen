// Variable validation utilities for server-side validation

export interface VariableValidationResult {
  isValid: boolean;
  variables: string[];
  invalidVariables: string[];
  validVariables: string[];
}

/**
 * Extracts all {{variable}} patterns from text
 * @param text - The text to parse
 * @returns Array of variable names found (without the {{}} delimiters)
 */
export function extractVariables(text: string): string[] {
  if (!text) return [];
  
  const variablePattern = /\{\{([^}]+)\}\}/g;
  const matches = Array.from(text.matchAll(variablePattern));
  return matches.map(match => match[1].trim());
}

/**
 * Validates that all variables in text are in the allowed list
 * @param text - The text containing {{variable}} patterns
 * @param allowedVariables - Array of allowed variable names
 * @returns Validation result with details about valid/invalid variables
 */
export function validateVariables(text: string, allowedVariables: string[]): VariableValidationResult {
  const variables = extractVariables(text);
  const uniqueVariables = Array.from(new Set(variables));
  
  const invalidVariables = uniqueVariables.filter(
    variable => !allowedVariables.includes(variable)
  );
  
  const validVariables = uniqueVariables.filter(
    variable => allowedVariables.includes(variable)
  );
  
  return {
    isValid: invalidVariables.length === 0,
    variables: uniqueVariables,
    invalidVariables,
    validVariables,
  };
}

/**
 * Validates variables in block content against template's allowed variables
 * @param content - The block content object that may contain variables
 * @param allowedVariables - Array of allowed variable names from template
 * @returns Validation result
 */
export function validateBlockContent(content: any, allowedVariables: string[]): VariableValidationResult {
  if (!content) {
    return {
      isValid: true,
      variables: [],
      invalidVariables: [],
      validVariables: [],
    };
  }

  // Collect all text fields from content that might contain variables
  const textFields: string[] = [];
  
  if (typeof content === 'object') {
    Object.values(content).forEach(value => {
      if (typeof value === 'string') {
        textFields.push(value);
      }
    });
  }

  const allText = textFields.join(' ');
  return validateVariables(allText, allowedVariables);
}
