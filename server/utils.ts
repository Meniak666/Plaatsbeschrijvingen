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

/**
 * Transforms survey data (with related entities) into a flat data object for report generation
 * @param surveyData - Object containing survey and related entities
 * @returns Flat object with all variables for template substitution
 */
export function transformSurveyDataForReport(surveyData: {
  survey: any;
  client?: any;
  project?: any;
  template?: any;
  contacts?: any[];
  responses?: any[];
}): Record<string, any> {
  const { survey, client, project, template, contacts, responses } = surveyData;
  
  // Create flat data object with all available variables
  const data: Record<string, any> = {
    // Survey fields
    surveyId: survey?.id || '',
    surveyDate: survey?.date ? new Date(survey.date).toLocaleDateString() : '',
    surveyScore: survey?.score || '0',
    surveyStatus: survey?.status || '',
    surveyNotes: survey?.notes || '',
    conductedBy: survey?.conductedBy || '',
    
    // Client fields
    clientId: client?.id || '',
    clientName: client?.name || '',
    clientNumber: client?.number || '',
    clientAddress: client?.address || '',
    clientEmail: client?.email || '',
    clientPhone: client?.phone || '',
    
    // Project fields
    projectId: project?.id || '',
    projectName: project?.name || '',
    projectNumber: project?.number || '',
    projectDescription: project?.description || '',
    projectAddress: project?.address || '',
    projectStartDate: project?.startDate ? new Date(project.startDate).toLocaleDateString() : '',
    projectEndDate: project?.endDate ? new Date(project.endDate).toLocaleDateString() : '',
    
    // Template fields
    templateName: template?.name || '',
    templateDescription: template?.description || '',
    
    // Company info (from environment or config)
    companyName: process.env.COMPANY_NAME || 'SafetyPro Inspections Inc.',
    companyAddress: process.env.COMPANY_ADDRESS || '',
    companyPhone: process.env.COMPANY_PHONE || '',
    companyEmail: process.env.COMPANY_EMAIL || '',
    
    // Date fields
    currentDate: new Date().toLocaleDateString(),
    currentYear: new Date().getFullYear().toString(),
  };
  
  // Add contacts as array
  if (contacts && contacts.length > 0) {
    data.contacts = contacts.map(contact => ({
      name: contact.name || '',
      email: contact.email || '',
      phone: contact.phone || '',
      role: contact.role || '',
    }));
    
    // Also add first contact as primary contact
    data.primaryContactName = contacts[0].name || '';
    data.primaryContactEmail = contacts[0].email || '';
    data.primaryContactPhone = contacts[0].phone || '';
    data.primaryContactRole = contacts[0].role || '';
  }
  
  // Add responses data
  if (responses && responses.length > 0) {
    data.totalResponses = responses.length.toString();
    
    // Process responses to extract useful data
    const allNotes: string[] = [];
    const allPhotoUrls: string[] = [];
    const allSelectedTexts: string[] = [];
    
    responses.forEach((response: any) => {
      if (response.notes) {
        allNotes.push(response.notes);
      }
      if (response.photoUrls && Array.isArray(response.photoUrls)) {
        allPhotoUrls.push(...response.photoUrls);
      }
      if (response.selectedTextIds && Array.isArray(response.selectedTextIds)) {
        allSelectedTexts.push(...response.selectedTextIds);
      }
    });
    
    // Add summary fields
    data.totalNotes = allNotes.length.toString();
    data.totalPhotos = allPhotoUrls.length.toString();
    data.allNotes = allNotes.join('\n\n');
    data.photoUrls = allPhotoUrls;
    
    // Add raw responses for advanced templates
    data.responses = responses;
  } else {
    data.totalResponses = '0';
    data.totalNotes = '0';
    data.totalPhotos = '0';
  }
  
  return data;
}
