import { ReportType } from "@shared/schema";

/**
 * Report Type Registry
 * Central service for managing report type capabilities and validation rules
 */

export interface ReportTypeCapabilities {
  usesScoring: boolean;
  requiresContacts: boolean;
  hasPhotoGallery: boolean;
  requiresAIAnalysis: boolean;
  allowsScheduling: boolean;
  requiresProject: boolean;
}

export class ReportTypeRegistry {
  /**
   * Get capabilities for a given report type
   */
  static getCapabilities(reportType: ReportType): ReportTypeCapabilities {
    return {
      usesScoring: reportType.usesScoring,
      requiresContacts: reportType.requiresContacts,
      hasPhotoGallery: reportType.hasPhotoGallery,
      requiresAIAnalysis: reportType.requiresAIAnalysis,
      allowsScheduling: reportType.allowsScheduling,
      requiresProject: reportType.requiresProject,
    };
  }

  /**
   * Check if a report type uses scoring
   */
  static usesScoring(reportType: ReportType): boolean {
    return reportType.usesScoring;
  }

  /**
   * Check if a report type requires contacts
   */
  static requiresContacts(reportType: ReportType): boolean {
    return reportType.requiresContacts;
  }

  /**
   * Check if a report type has photo gallery
   */
  static hasPhotoGallery(reportType: ReportType): boolean {
    return reportType.hasPhotoGallery;
  }

  /**
   * Check if a report type requires AI analysis
   */
  static requiresAIAnalysis(reportType: ReportType): boolean {
    return reportType.requiresAIAnalysis;
  }

  /**
   * Check if a report type allows scheduling
   */
  static allowsScheduling(reportType: ReportType): boolean {
    return reportType.allowsScheduling;
  }

  /**
   * Check if a report type requires a project
   */
  static requiresProject(reportType: ReportType): boolean {
    return reportType.requiresProject;
  }

  /**
   * Validate that a survey/template matches the report type's requirements
   * @throws Error if validation fails
   */
  static validateSurveyData(reportType: ReportType, data: {
    projectId?: string | null;
    selectedContactIds?: string[];
    score?: number | null;
  }): void {
    // Validate project requirement
    if (this.requiresProject(reportType) && !data.projectId) {
      throw new Error(`Report type "${reportType.displayName}" requires a project`);
    }

    // Validate contacts requirement
    if (this.requiresContacts(reportType) && (!data.selectedContactIds || data.selectedContactIds.length === 0)) {
      throw new Error(`Report type "${reportType.displayName}" requires at least one contact`);
    }

    // Validate scoring is only used when appropriate
    if (!this.usesScoring(reportType) && data.score !== undefined && data.score !== null) {
      throw new Error(`Report type "${reportType.displayName}" does not support scoring`);
    }
  }

  /**
   * Get workflow type for mobile app based on report type
   */
  static getWorkflowType(reportType: ReportType): 'safety-survey' | 'photo-report' | 'site-description' | 'asbestos-inventory' {
    return reportType.slug as 'safety-survey' | 'photo-report' | 'site-description' | 'asbestos-inventory';
  }

  /**
   * Get available PDF blocks for a report type
   */
  static getAvailableBlocks(reportType: ReportType): string[] {
    const baseBlocks = ['logo', 'companyInfo', 'reportHeader', 'siteImage', 'contacts', 'text'];
    
    if (this.usesScoring(reportType)) {
      baseBlocks.push('reportData', 'scoreCard');
    }
    
    if (this.hasPhotoGallery(reportType)) {
      baseBlocks.push('photoGallery');
    }
    
    return baseBlocks;
  }

  /**
   * Check if a block type is allowed for a given report type
   */
  static isBlockAllowed(reportType: ReportType, blockType: string): boolean {
    const allowedBlocks = this.getAvailableBlocks(reportType);
    return allowedBlocks.includes(blockType);
  }
}

/**
 * Report Type Slugs - for type-safe slug references
 */
export const REPORT_TYPE_SLUGS = {
  SAFETY_SURVEY: 'safety-survey',
  PHOTO_REPORT: 'photo-report',
  SITE_DESCRIPTION: 'site-description',
  ASBESTOS_INVENTORY: 'asbestos-inventory',
} as const;

export type ReportTypeSlug = typeof REPORT_TYPE_SLUGS[keyof typeof REPORT_TYPE_SLUGS];
