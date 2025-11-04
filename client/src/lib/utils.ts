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
  
  // Always allow project.* variables (for dynamic custom fields)
  // This allows users to reference any custom field they've added to projects
  const invalidVariables = uniqueVariables.filter(
    variable => {
      // Allow if in the allowed list
      if (allowedVariables.includes(variable)) return false;
      
      // Allow all project.* variables (dynamic custom fields)
      if (variable.startsWith('project.')) return false;
      
      // Otherwise, it's invalid
      return true;
    }
  );
  
  const validVariables = uniqueVariables.filter(
    variable => allowedVariables.includes(variable) || variable.startsWith('project.')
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
