import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

// Variable validation utilities for {{variable}} syntax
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
 * Checks if a text string contains any variables
 * @param text - The text to check
 * @returns True if text contains any {{variable}} patterns
 */
export function hasVariables(text: string): boolean {
  if (!text) return false;
  return /\{\{[^}]+\}\}/.test(text);
}
