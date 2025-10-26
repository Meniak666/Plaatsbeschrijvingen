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
 * Generates a variation of "no activity" message based on survey ID
 * @param language - The language for the message ('nl' or 'fr')
 * @param surveyId - The survey ID (used to pick variation deterministically)
 * @returns A localized "no activity" message
 */
function getNoActivityMessage(language: 'nl' | 'fr', surveyId: string): string {
  const dutchVariations = [
    'Er was geen activiteit op de werf, ondanks dat de planning aangaf dat er werkzaamheden zouden plaatsvinden.',
    'Hoewel de planning werkzaamheden voorzag, werd er geen activiteit op de bouwplaats waargenomen.',
    'De werf was verlaten tijdens het bezoek, in tegenstelling tot wat in de planning was aangegeven.',
    'Volgens de planning zouden er werkzaamheden zijn, maar er was geen enkele activiteit op de locatie.',
    'Bij aankomst op de werf bleek er geen activiteit te zijn, hoewel dit volgens planning wel het geval zou zijn.',
  ];
  
  const frenchVariations = [
    'Il n\'y avait aucune activité sur le chantier, bien que la planification indiquait qu\'il y aurait des travaux.',
    'Bien que la planification prévoyait des travaux, aucune activité n\'a été observée sur le chantier.',
    'Le chantier était désert lors de la visite, contrairement à ce qui était indiqué dans la planification.',
    'Selon la planification, il devrait y avoir des travaux, mais il n\'y avait aucune activité sur place.',
    'À l\'arrivée sur le chantier, il s\'est avéré qu\'il n\'y avait aucune activité, bien que cela devrait être le cas selon la planification.',
  ];
  
  // Use survey ID to deterministically pick a variation (so same survey always gets same message)
  const variations = language === 'nl' ? dutchVariations : frenchVariations;
  const hash = surveyId.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
  const index = hash % variations.length;
  
  return variations[index];
}

/**
 * Transforms survey data (with related entities) into a flat data object for report generation
 * @param surveyData - Object containing survey and related entities
 * @returns Flat object for all variables for template substitution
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
  
  // Add contacts as array (always include, even if empty)
  data.contacts = (contacts && contacts.length > 0) 
    ? contacts.map(contact => ({
        name: contact.name || '',
        email: contact.email || '',
        phone: contact.phone || '',
        role: contact.role || '',
      }))
    : [];
  
  // Also add first contact as primary contact if exists
  if (contacts && contacts.length > 0) {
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

/**
 * Transforms mobile survey V2 data (with related entities) into a flat data object for report generation
 * @param surveyData - Object containing surveyV2 and related entities
 * @returns Flat object with all variables for template substitution
 */
export function transformSurveyV2DataForReport(surveyData: {
  survey: any;
  client?: any;
  project?: any;
  contacts?: any[];
}): Record<string, any> {
  const { survey, client, project, contacts } = surveyData;
  
  // Helper to get language-specific text
  const getTextValue = (text: any, lang: 'nl' | 'fr' = 'nl') => {
    if (!text) return '';
    if (typeof text === 'string') return text;
    return text[lang] || '';
  };
  
  // Create flat data object with all available variables
  const data: Record<string, any> = {
    // Survey fields
    surveyId: survey?.id || '',
    surveyDate: survey?.date ? new Date(survey.date).toLocaleDateString() : '',
    surveyStatus: survey?.status || '',
    surveyNotes: survey?.notes || '',
    conductedBy: survey?.conductedBy || '',
    aiLanguage: survey?.aiLanguage || 'nl',
    
    // AI-generated intro text (support both languages) or no activity message
    aiIntroTextNl: survey?.noActivity 
      ? getNoActivityMessage('nl', survey?.id || '')
      : (survey?.aiIntroText ? getTextValue(survey.aiIntroText, 'nl') : ''),
    aiIntroTextFr: survey?.noActivity 
      ? getNoActivityMessage('fr', survey?.id || '')
      : (survey?.aiIntroText ? getTextValue(survey.aiIntroText, 'fr') : ''),
    aiIntroText: survey?.noActivity 
      ? getNoActivityMessage(survey.aiLanguage || 'nl', survey?.id || '')
      : (survey?.aiIntroText ? getTextValue(survey.aiIntroText, survey.aiLanguage || 'nl') : ''),
    
    // Photos - Global photo is mapped to siteImage
    siteImage: survey?.globalPhotoUrl || '',
    globalPhotoUrl: survey?.globalPhotoUrl || '',
    contractorPhotoUrl: survey?.contractorPhotoUrl || '',
    
    // Site photos
    sitePhotoUrls: survey?.sitePhotoUrls || [],
    totalSitePhotos: (survey?.sitePhotoUrls || []).length.toString(),
    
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
    
    // Company info (from environment or config)
    companyName: process.env.COMPANY_NAME || 'SafetyPro Inspections Inc.',
    companyAddress: process.env.COMPANY_ADDRESS || '',
    companyPhone: process.env.COMPANY_PHONE || '',
    companyEmail: process.env.COMPANY_EMAIL || '',
    
    // Date fields
    currentDate: new Date().toLocaleDateString(),
    currentYear: new Date().getFullYear().toString(),
  };
  
  // Add contacts as array (always include, even if empty)
  data.contacts = (contacts && contacts.length > 0) 
    ? contacts.map(contact => ({
        name: contact.name || '',
        email: contact.email || '',
        phone: contact.phone || '',
        role: contact.role || '',
      }))
    : [];
  
  // Also add first contact as primary contact if exists
  if (contacts && contacts.length > 0) {
    data.primaryContactName = contacts[0].name || '';
    data.primaryContactEmail = contacts[0].email || '';
    data.primaryContactPhone = contacts[0].phone || '';
    data.primaryContactRole = contacts[0].role || '';
  }
  
  // Add findings data
  console.log('[TRANSFORM SURVEY] survey.findings:', survey?.findings, 'isArray:', Array.isArray(survey?.findings));
  if (survey?.findings && Array.isArray(survey.findings)) {
    const violations = survey.findings.filter((f: any) => !f.isPositive);
    const goodPractices = survey.findings.filter((f: any) => f.isPositive);
    
    data.totalFindings = survey.findings.length.toString();
    data.totalViolations = violations.length.toString();
    data.totalGoodPractices = goodPractices.length.toString();
    
    // Format findings for display
    data.violations = violations.map((f: any, idx: number) => {
      const desc = f.description ? getTextValue(f.description, survey.aiLanguage || 'nl') : f.text || '';
      const cat = f.category ? getTextValue(f.category, survey.aiLanguage || 'nl') : '';
      return `${idx + 1}. ${cat ? cat + ': ' : ''}${desc}`;
    }).join('\n');
    
    data.goodPractices = goodPractices.map((f: any, idx: number) => {
      const desc = f.description ? getTextValue(f.description, survey.aiLanguage || 'nl') : f.text || '';
      const cat = f.category ? getTextValue(f.category, survey.aiLanguage || 'nl') : '';
      return `${idx + 1}. ${cat ? cat + ': ' : ''}${desc}`;
    }).join('\n');
    
    // Add raw findings for advanced templates
    data.findings = survey.findings;
    
    // Add detailed findings data for categoryLayout (with photo URLs and solutions)
    console.log('[TRANSFORM SURVEY] Creating findingsData from', survey.findings.length, 'findings');
    data.findingsData = survey.findings.map((f: any) => {
      const category = f.category ? getTextValue(f.category, survey.aiLanguage || 'nl') : '';
      const description = f.description ? getTextValue(f.description, survey.aiLanguage || 'nl') : f.text || '';
      let solution = f.solution ? getTextValue(f.solution, survey.aiLanguage || 'nl') : '';
      
      // Generate generic solution if missing
      if (!solution) {
        const isPositive = f.isPositive || false;
        const lang = survey.aiLanguage || 'nl';
        
        if (isPositive) {
          // Good practice - explain why it's beneficial
          solution = lang === 'nl' 
            ? 'Deze goede praktijk draagt bij aan de veiligheid op de werf en moet worden voortgezet.'
            : 'Cette bonne pratique contribue à la sécurité sur le chantier et doit être maintenue.';
        } else {
          // Violation - provide generic action
          solution = lang === 'nl'
            ? 'Neem onmiddellijk corrigerende maatregelen om dit veiligheidsrisico te verhelpen en herhaling te voorkomen.'
            : 'Prenez immédiatement des mesures correctives pour remédier à ce risque de sécurité et prévenir sa récurrence.';
        }
      }
      
      // Get photo URL for this finding
      // Support both direct photoUrl (new V2 system) and photoIndex (legacy)
      let photoUrl = f.photoUrl || '';
      if (!photoUrl && f.photoIndex !== undefined && survey.sitePhotoUrls && survey.sitePhotoUrls[f.photoIndex]) {
        photoUrl = survey.sitePhotoUrls[f.photoIndex];
      }
      
      return {
        category,
        description,
        solution,
        isPositive: f.isPositive || false,
        photoUrl,
      };
    });
    console.log('[TRANSFORM SURVEY] Created findingsData with', data.findingsData.length, 'items');
  } else {
    data.totalFindings = '0';
    data.totalViolations = '0';
    data.totalGoodPractices = '0';
    data.findingsData = [];
  }
  
  // Add photos array for photoGallery blocks
  // Combine site photos with findings data to create a comprehensive photo gallery
  if (survey?.sitePhotoUrls && Array.isArray(survey.sitePhotoUrls) && survey.sitePhotoUrls.length > 0) {
    data.photos = survey.sitePhotoUrls.map((url: string, index: number) => {
      // Find any finding that references this photo
      const relatedFinding = survey.findings?.find((f: any) => f.photoIndex === index);
      
      let caption = '';
      let subsectionName = '';
      
      if (relatedFinding) {
        const category = relatedFinding.category ? getTextValue(relatedFinding.category, survey.aiLanguage || 'nl') : '';
        const description = relatedFinding.description ? getTextValue(relatedFinding.description, survey.aiLanguage || 'nl') : relatedFinding.text || '';
        
        // Create caption from category and description
        if (category && description) {
          caption = `${category}: ${description}`;
        } else if (description) {
          caption = description;
        }
        
        // Use category as subsection name
        subsectionName = category;
      }
      
      return {
        url,
        caption,
        subsectionName,
      };
    });
  } else {
    data.photos = [];
  }
  
  return data;
}
