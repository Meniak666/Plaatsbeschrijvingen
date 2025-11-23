import { extractVariables } from './utils.js';
import type { ReportTemplate, ReportTemplateBlock } from '../shared/schema.js';

export interface ReportData {
  // Survey-related data
  surveyId?: string;
  projectName?: string;
  projectAddress?: string;
  clientName?: string;
  address?: string;
  
  // Company data
  companyName?: string;
  companyAddress?: string;
  companyPhone?: string;
  companyEmail?: string;
  companyWebsite?: string;
  
  // Report metadata
  reportNumber?: string;
  reportDate?: string;
  inspectorName?: string;
  
  // Survey results
  overallScore?: number;
  totalSubsections?: number;
  completedSubsections?: number;
  
  // Contact information
  contacts?: Array<{
    name: string;
    role?: string;
    email?: string;
    phone?: string;
  }>;
  
  // Survey photos
  photos?: Array<{
    url: string;
    caption?: string;
    subsectionName?: string;
  }>;
  
  // Survey data by section
  surveyData?: {
    subjects: Array<{
      name: string;
      score: number;
      subsections: Array<{
        name: string;
        score: number;
        selectedTexts: string[];
        photos: string[];
        notes?: string;
      }>;
    }>;
  };
  
  // Allow any additional custom fields
  [key: string]: any;
}

export interface ProcessedBlock {
  id: string;
  type: string;
  orderIndex: number;
  layoutZone: string;
  alignment: "left" | "center" | "right";
  settings: any;
  content: any;
  processedContent?: any; // Content after variable substitution
}

export interface GeneratedReport {
  template: ReportTemplate;
  blocks: ProcessedBlock[];
  data: ReportData;
  generatedAt: string;
}

/**
 * Gets a nested value from an object using dot notation
 * @param obj - The object to get the value from
 * @param path - The dot-separated path (e.g., "project.EXPERT")
 * @returns The value at the path, or undefined if not found
 */
function getNestedValue(obj: any, path: string): any {
  const keys = path.split('.');
  let value = obj;
  
  for (const key of keys) {
    if (value == null) return undefined;
    value = value[key];
  }
  
  return value;
}

/**
 * Replaces all {{variable}} patterns in text with values from data object
 * Supports both flat variables ({{variableName}}) and nested paths ({{project.EXPERT}})
 * Converts line breaks in variable values to <br> tags for HTML rendering
 * Preserves indentation for multi-line values
 */
export function substituteVariables(text: string, data: ReportData): string {
  if (!text) return text;
  
  // Use regex replace to capture indentation context
  const variableRegex = /\{\{([^}]+)\}\}/g;
  
  return text.replace(variableRegex, (match, variablePath, offset) => {
    const trimmedPath = variablePath.trim();
    let value: any = undefined;
    
    // First try direct nested value lookup
    value = getNestedValue(data, trimmedPath);
    
    // If not found and it's a project variable, check customFields
    if ((value === undefined || value === null) && trimmedPath.startsWith('project.')) {
      const fieldPath = trimmedPath.substring('project.'.length); // Remove 'project.' prefix
      const parts = fieldPath.split('.');
      
      if (data.project && data.project.customFields) {
        const customFields = typeof data.project.customFields === 'string'
          ? JSON.parse(data.project.customFields)
          : data.project.customFields;
        
        // Navigate through nested structure
        let customValue = customFields;
        for (const part of parts) {
          if (customValue && typeof customValue === 'object') {
            customValue = customValue[part];
          } else {
            customValue = undefined;
            break;
          }
        }
        
        if (customValue !== undefined && customValue !== null && typeof customValue !== 'object') {
          value = customValue;
        }
      }
    }
    
    if (value === undefined || value === null) {
      return match; // Keep placeholder if no value found
    }
    
    // Convert newlines to <br> tags
    let valueStr = String(value).replace(/\n/g, '<br>');
    
    // Detect indentation: find start of current line and count leading spaces
    const textBeforeVariable = text.substring(0, offset);
    const lastNewlineIndex = textBeforeVariable.lastIndexOf('\n');
    const lineStart = lastNewlineIndex === -1 ? 0 : lastNewlineIndex + 1;
    const lineBeforeVariable = text.substring(lineStart, offset);
    
    // Extract leading whitespace (spaces and tabs)
    const indentMatch = lineBeforeVariable.match(/^([ \t]*)/);
    const indent = indentMatch ? indentMatch[1] : '';
    
    // If the value contains <br> tags (from multi-line content),
    // add the same indentation after each <br> tag
    if (indent && valueStr.includes('<br>')) {
      valueStr = valueStr.replace(/<br>/g, `<br>${indent}`);
    }
    
    return valueStr;
  });
}

/**
 * Processes block content by substituting variables
 */
export function processBlockContent(block: ReportTemplateBlock, data: ReportData): any {
  if (!block.content) return block.content;
  
  const content: Record<string, any> = { ...block.content };
  
  // Process all string fields in content
  Object.keys(content).forEach(key => {
    const value = content[key];
    if (typeof value === 'string') {
      content[key] = substituteVariables(value, data);
    }
  });
  
  return content;
}

/**
 * Generates a complete report from a template and data
 */
export function generateReport(
  template: ReportTemplate,
  blocks: ReportTemplateBlock[],
  data: ReportData
): GeneratedReport {
  // Sort blocks by order
  const sortedBlocks = [...blocks].sort((a, b) => a.orderIndex - b.orderIndex);
  
  // Process each block
  const processedBlocks: ProcessedBlock[] = sortedBlocks.map(block => ({
    ...block,
    processedContent: processBlockContent(block, data),
  }));
  
  return {
    template,
    blocks: processedBlocks,
    data,
    generatedAt: new Date().toISOString(),
  };
}

/**
 * Generates sample data for preview purposes
 */
export function generateSampleData(): ReportData {
  return {
    // Project info (flat for backward compatibility)
    projectName: 'Downtown Office Building',
    projectAddress: '123 Main Street, Suite 500',
    address: '123 Main Street, Suite 500',
    clientName: 'ABC Construction Corp',
    
    // Nested project object with custom fields
    project: {
      id: 'sample-project-123',
      name: 'Downtown Office Building',
      address: '123 Main Street, Suite 500',
      status: 'active',
      // Sample custom fields (these can be any field name users add)
      'OPMAKEN PLAATSBESCHRIJVING NAAR AANLEIDING VAN': 'Renovatie werkzaamheden',
      'AARD': 'Bouwkundig onderzoek',
      'LIGGING': 'Centrum, commerciële zone',
      'OPDRACHT': 'Plaatsbeschrijving en veiligheidsrapportage',
      'EXPERT': 'Joeri Van Eeckhaut voor AB-Solid bvba, Koedreef 32, 9070 Destelbergen',
      'DATUM EXPERTISE': new Date().toLocaleDateString('nl-NL'),
      'OPDRACHTGEVER': 'ABC Construction Corp',
    },
    
    // Nested client object
    client: {
      id: 'sample-client-456',
      name: 'ABC Construction Corp',
      number: 'CLI-001',
      address: '789 Business Park Drive',
      email: 'info@abcconstruction.com',
      phone: '+1 (555) 888-9999',
    },
    
    // Company info
    companyName: 'SafetyPro Inspections Inc.',
    companyAddress: '456 Safety Avenue, Inspection City, IC 12345',
    companyPhone: '+1 (555) 123-4567',
    companyEmail: 'contact@safetypro.com',
    companyWebsite: 'www.safetypro.com',
    
    // Report metadata
    reportNumber: 'RPT-2025-001',
    reportDate: new Date().toLocaleDateString('en-US', { 
      year: 'numeric', 
      month: 'long', 
      day: 'numeric' 
    }),
    inspectorName: 'John Smith',
    
    // Survey results
    overallScore: 85,
    totalSubsections: 12,
    completedSubsections: 12,
    
    // Contacts
    contacts: [
      {
        name: 'Jane Doe',
        role: 'Site Manager',
        email: 'jane.doe@abcconstruction.com',
        phone: '+1 (555) 987-6543',
      },
      {
        name: 'Bob Wilson',
        role: 'Safety Coordinator',
        email: 'bob.wilson@abcconstruction.com',
        phone: '+1 (555) 456-7890',
      },
    ],
    
    // Sample photos
    photos: [
      {
        url: '/uploads/sample-photo-1.jpg',
        caption: 'Main entrance safety signage',
        subsectionName: 'Entrance & Exits',
      },
      {
        url: '/uploads/sample-photo-2.jpg',
        caption: 'Fire extinguisher location',
        subsectionName: 'Fire Safety',
      },
    ],
    
    // Survey data (legacy template-based)
    surveyData: {
      subjects: [
        {
          name: 'General Safety',
          score: 90,
          subsections: [
            {
              name: 'Personal Protective Equipment',
              score: 95,
              selectedTexts: ['All workers wearing hard hats', 'Safety vests visible'],
              photos: ['/uploads/ppe-check.jpg'],
              notes: 'Excellent PPE compliance observed',
            },
            {
              name: 'Housekeeping',
              score: 85,
              selectedTexts: ['Work area clean', 'Materials properly stored'],
              photos: [],
              notes: 'Minor clutter in corner area',
            },
          ],
        },
        {
          name: 'Fire Safety',
          score: 88,
          subsections: [
            {
              name: 'Fire Extinguishers',
              score: 90,
              selectedTexts: ['Extinguishers accessible', 'Monthly inspection tags current'],
              photos: ['/uploads/fire-ext.jpg'],
            },
            {
              name: 'Emergency Exits',
              score: 85,
              selectedTexts: ['Exit signs illuminated', 'Paths clear'],
              photos: [],
              notes: 'One exit door slightly obstructed',
            },
          ],
        },
      ],
    },
    
    // Expert info (nested for dot notation)
    expert: {
      name: 'Dr. Sarah Johnson, P.E.',
      email: 'sarah.johnson@safetypro.com',
      signatureUrl: '/uploads/sample-signature.png', // Sample signature URL
    },
    
    // V2 Survey data (findings-based for mobile surveys)
    totalFindings: '5',
    totalViolations: '2',
    totalGoodPractices: '3',
    violations: '1. Fire Safety: Fire extinguisher blocked by storage boxes\n2. PPE: Worker observed without safety glasses in active work zone',
    goodPractices: '1. Fire Safety: All emergency exits clearly marked and unobstructed\n2. PPE: Hard hats worn by all personnel on site\n3. Housekeeping: Work areas clean and organized',
    
    // Detailed findings data for categoryLayout
    findingsData: [
      {
        category: 'Fire Safety',
        description: 'Fire extinguisher blocked by storage boxes in the northwest corner of the warehouse. This creates a safety hazard as workers cannot quickly access emergency equipment during a fire emergency.',
        solution: 'Remove storage boxes immediately and establish a clear 3-foot radius around all fire extinguishers. Post "Keep Clear" signage to prevent future obstructions.',
        isPositive: false,
        photoUrl: '/uploads/sample-photo-2.jpg',
      },
      {
        category: 'Fire Safety',
        description: 'All emergency exits are clearly marked with illuminated signs and pathways remain unobstructed. Exit doors are properly maintained and open freely without resistance.',
        solution: 'This is an excellent safety practice. Continue monthly inspections of all exit routes and maintain current standards.',
        isPositive: true,
        photoUrl: '/uploads/sample-photo-1.jpg',
      },
      {
        category: 'PPE',
        description: 'Worker observed without safety glasses in active work zone where metal grinding operations were being performed. This violates OSHA eye protection requirements.',
        solution: 'Provide immediate safety glasses to the worker and reinforce PPE requirements through toolbox talk. Consider implementing mandatory PPE check at entry points.',
        isPositive: false,
        photoUrl: '/uploads/ppe-check.jpg',
      },
      {
        category: 'PPE',
        description: 'All personnel on site are consistently wearing hard hats in designated areas. Workers demonstrate good understanding of head protection requirements and compliance is excellent.',
        solution: 'Maintain current training standards and continue to recognize workers for consistent PPE compliance.',
        isPositive: true,
        photoUrl: '/uploads/ppe-check.jpg',
      },
      {
        category: 'Housekeeping',
        description: 'Work areas are clean and well-organized with tools properly stored when not in use. Material staging areas are clearly marked and maintained according to site standards.',
        solution: 'This exemplary housekeeping reduces trip hazards and improves workflow efficiency. Continue current practices and share as a best practice example.',
        isPositive: true,
        photoUrl: '/uploads/sample-photo-1.jpg',
      },
    ],
  };
}
