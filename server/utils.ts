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
  expert?: any;
  contacts?: any[];
  templateData?: any;
}): Record<string, any> {
  const { survey, client, project, expert, contacts, templateData } = surveyData;
  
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
    
    // Expert fields (for {{expert.signature}})
    expert: expert ? {
      id: expert.id,
      name: expert.name || '',
      email: expert.email || '',
      signatureUrl: expert.signatureUrl || '',
    } : {},
    
    // Company info (from environment or config)
    companyName: process.env.COMPANY_NAME || 'SafetyPro Inspections Inc.',
    companyAddress: process.env.COMPANY_ADDRESS || '',
    companyPhone: process.env.COMPANY_PHONE || '',
    companyEmail: process.env.COMPANY_EMAIL || '',
    
    // Date fields
    currentDate: new Date().toLocaleDateString(),
    currentYear: new Date().getFullYear().toString(),
  };
  
  // Add contacts as array - filter by presence if available
  let filteredContacts = contacts || [];
  
  // Filter contacts based on contactsPresent if available (new format)
  if (survey?.contactsPresent && Array.isArray(survey.contactsPresent)) {
    const presentContactIds = survey.contactsPresent
      .filter((cp: any) => cp.wasPresent)
      .map((cp: any) => cp.contactId);
    
    filteredContacts = filteredContacts.filter(c => presentContactIds.includes(c.id));
  }
  // Fall back to selectedContactIds for backward compatibility (old format)
  else if (survey?.selectedContactIds && Array.isArray(survey.selectedContactIds)) {
    filteredContacts = filteredContacts.filter(c => survey.selectedContactIds.includes(c.id));
  }
  // If neither field exists, include all contacts (backward compatibility with very old surveys)
  
  // Add wasPresent flag to contacts for PDF display
  data.contacts = filteredContacts.length > 0
    ? filteredContacts.map(contact => {
        // Check if this contact was marked as present
        const wasPresent = survey?.contactsPresent?.some((cp: any) => 
          cp.contactId === contact.id && cp.wasPresent
        ) || false;
        
        return {
          name: contact.name || '',
          email: contact.email || '',
          phone: contact.phone || '',
          role: contact.role || '',
          wasPresent,
        };
      })
    : [];
  
  // Also add first contact as primary contact if exists
  if (filteredContacts.length > 0) {
    data.primaryContactName = filteredContacts[0].name || '';
    data.primaryContactEmail = filteredContacts[0].email || '';
    data.primaryContactPhone = filteredContacts[0].phone || '';
    data.primaryContactRole = filteredContacts[0].role || '';
  }
  
  // Add findings data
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
      
      // Get photo URL for this finding based on photoIndex
      let photoUrl = '';
      if (f.photoIndex !== undefined && survey.sitePhotoUrls && survey.sitePhotoUrls[f.photoIndex]) {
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
  } else {
    data.totalFindings = '0';
    data.totalViolations = '0';
    data.totalGoodPractices = '0';
    data.findingsData = [];
  }
  
  // Add template data for template-based surveys
  if (templateData) {
    const { subjects, responses } = templateData;
    
    // Create a map of responses by subsectionId for quick lookup
    const responseMap = new Map();
    responses.forEach((response: any) => {
      responseMap.set(response.subsectionId, response);
    });
    
    // Transform template structure into a format suitable for PDF rendering
    const templateSurveyData = subjects.map((subject: any) => {
      return {
        subjectId: subject.id,
        subjectName: subject.name,
        subsections: subject.subsections.map((subsection: any) => {
          const response = responseMap.get(subsection.id);
          
          // Get selected text content with status information
          const selectedTexts: Array<{ text: string; status: string }> = [];
          if (response?.selectedTextIds && Array.isArray(response.selectedTextIds)) {
            response.selectedTextIds.forEach((textId: string) => {
              const text = subsection.texts.find((t: any) => t.id === textId);
              if (text) {
                selectedTexts.push({
                  text: text.text,
                  status: text.status || 'neutral'
                });
              }
            });
          }
          
          return {
            subsectionId: subsection.id,
            subsectionName: subsection.name,
            selectedTexts,
            notes: response?.notes || '',
            photoUrls: response?.photoUrls || [],
            customViolations: response?.customViolations || [],
          };
        }).filter((sub: any) => {
          // Only include subsections that have data
          return sub.selectedTexts.length > 0 || sub.notes || sub.photoUrls.length > 0 || sub.customViolations.length > 0;
        }),
      };
    }).filter((subject: any) => {
      // Only include subjects that have subsections with data
      return subject.subsections.length > 0;
    });
    
    data.templateSurveyData = templateSurveyData;
    data.hasTemplateData = templateSurveyData.length > 0;
    
    // Also convert template responses into findings format for compatibility with preview/reports
    const templateFindings: any[] = [];
    const templateFindingsData: any[] = [];
    
    templateSurveyData.forEach((subject: any) => {
      subject.subsections.forEach((subsection: any) => {
        // Add selected texts as findings
        subsection.selectedTexts.forEach((textObj: { text: string; status: string }) => {
          templateFindings.push({
            category: subsection.subsectionName,
            description: textObj.text,
            isPositive: false,
          });
          
          templateFindingsData.push({
            category: subsection.subsectionName,
            description: textObj.text,
            solution: survey.aiLanguage === 'nl' 
              ? 'Neem onmiddellijk corrigerende maatregelen om dit veiligheidsrisico te verhelpen en herhaling te voorkomen.'
              : 'Prenez immédiatement des mesures correctives pour remédier à ce risque de sécurité et prévenir sa récurrence.',
            isPositive: false,
            photoUrl: '',
          });
        });
        
        // Add custom violations as findings
        subsection.customViolations.forEach((violation: any) => {
          const violationText = violation.text || violation.description || '';
          if (violationText) {
            templateFindings.push({
              category: subsection.subsectionName,
              description: violationText,
              isPositive: false,
            });
            
            templateFindingsData.push({
              category: subsection.subsectionName,
              description: violationText,
              solution: survey.aiLanguage === 'nl' 
                ? 'Neem onmiddellijk corrigerende maatregelen om dit veiligheidsrisico te verhelpen en herhaling te voorkomen.'
                : 'Prenez immédiatement des mesures correctives pour remédier à ce risque de sécurité et prévenir sa récurrence.',
              isPositive: false,
              photoUrl: '',
            });
          }
        });
      });
    });
    
    // If we have template findings and no AI findings, use template findings
    if (templateFindings.length > 0 && (!data.findings || data.findings.length === 0)) {
      data.findings = templateFindings;
      data.totalFindings = templateFindings.length.toString();
      data.totalViolations = templateFindings.length.toString();
      data.totalGoodPractices = '0';
      
      data.violations = templateFindings.map((f: any, idx: number) => {
        return `${idx + 1}. ${f.category}: ${f.description}`;
      }).join('\n');
      
      data.goodPractices = '';
      data.findingsData = templateFindingsData;
    }
  }
  
  return data;
}

/**
 * Transforms location survey data into a flat data object for report generation
 * @param surveyData - Object containing location survey and related entities
 * @returns Flat object with all variables for template substitution
 */
export function transformLocationSurveyDataForReport(surveyData: {
  survey: any;
  client?: any;
  project?: any;
  expert?: any;
  contacts?: any[];
}): Record<string, any> {
  const { survey, client, project, expert, contacts } = surveyData;
  
  // Create data object with nested structure for dot notation support
  const data: Record<string, any> = {
    // Survey fields
    surveyId: survey?.id || '',
    surveyName: survey?.name || '',
    surveyDate: survey?.date ? new Date(survey.date).toLocaleDateString() : '',
    globalPhotoUrl: survey?.globalPhotoUrl || '', // Site image URL for siteImage blocks
    
    // Client fields (flat for backward compatibility)
    clientId: client?.id || '',
    clientName: client?.name || '',
    clientNumber: client?.number || '',
    clientAddress: client?.address || '',
    clientEmail: client?.email || '',
    clientPhone: client?.phone || '',
    
    // Client object (nested for dot notation)
    client: client ? {
      id: client.id || '',
      name: client.name || '',
      number: client.number || '',
      address: client.address || '',
      email: client.email || '',
      phone: client.phone || '',
    } : {},
    
    // Project object (nested for dot notation including custom fields)
    project: project ? {
      id: project.id || '',
      name: project.name || '',
      address: project.address || '',
      status: project.status || '',
      // Safely parse and spread custom fields
      ...(project.customFields ? (() => {
        try {
          return typeof project.customFields === 'string' 
            ? JSON.parse(project.customFields)
            : project.customFields;
        } catch (error) {
          console.error('Error parsing project customFields:', error);
          return {};
        }
      })() : {}),
    } : {},
    
    // Company info (from environment or config)
    companyName: process.env.COMPANY_NAME || 'SafetyPro Inspections Inc.',
    companyAddress: process.env.COMPANY_ADDRESS || '',
    companyPhone: process.env.COMPANY_PHONE || '',
    companyEmail: process.env.COMPANY_EMAIL || '',
    
    // Expert info (nested for dot notation)
    expert: expert ? {
      name: expert.name || '',
      email: expert.email || '',
      signatureUrl: expert.signatureUrl || '',
    } : {},
    
    // Date fields
    currentDate: new Date().toLocaleDateString(),
    currentYear: new Date().getFullYear().toString(),
  };
  
  // Add contacts as array
  data.contacts = (contacts && contacts.length > 0) 
    ? contacts.map(contact => ({
        name: contact.name || '',
        email: contact.email || '',
        phone: contact.phone || '',
        role: contact.role || '',
      }))
    : [];
  
  // Add first contact as primary contact if exists
  if (contacts && contacts.length > 0) {
    data.primaryContactName = contacts[0].name || '';
    data.primaryContactEmail = contacts[0].email || '';
    data.primaryContactPhone = contacts[0].phone || '';
    data.primaryContactRole = contacts[0].role || '';
  }
  
  // Process location items
  if (survey.items && Array.isArray(survey.items)) {
    // Total counts
    data.totalLocations = survey.items.length.toString();
    
    let totalPhotos = 0;
    const allPhotoUrls: string[] = [];
    const locationsData: any[] = [];
    
    survey.items.forEach((item: any) => {
      const itemPhotos = item.photos || [];
      totalPhotos += itemPhotos.length;
      
      // Collect photo URLs
      itemPhotos.forEach((photo: any) => {
        if (photo.url) {
          allPhotoUrls.push(photo.url);
        }
      });
      
      // Create location data object
      locationsData.push({
        title: item.title || '',
        description: item.description || '',
        photoUrls: itemPhotos.map((p: any) => p.url || ''),
        photoCount: itemPhotos.length,
      });
    });
    
    data.totalPhotos = totalPhotos.toString();
    data.photoUrls = allPhotoUrls;
    data.locationsData = locationsData;
    
    // Create text summary of all locations
    const locationSummaries = locationsData.map((loc: any, idx: number) => {
      let summary = `${idx + 1}. ${loc.title}`;
      if (loc.description) {
        summary += `\n   ${loc.description}`;
      }
      if (loc.photoCount > 0) {
        summary += `\n   (${loc.photoCount} photo${loc.photoCount === 1 ? '' : 's'})`;
      }
      return summary;
    });
    
    data.locationsList = locationSummaries.join('\n\n');
  } else {
    data.totalLocations = '0';
    data.totalPhotos = '0';
    data.photoUrls = [];
    data.locationsData = [];
    data.locationsList = '';
  }
  
  return data;
}
