import { openDB, DBSchema, IDBPDatabase } from 'idb';

interface SafetyProDB extends DBSchema {
  surveys: {
    key: string;
    value: {
      id: string;
      projectId: string;
      templateId: string;
      aiLanguage: 'nl' | 'fr';
      currentSubsectionIndex: number;
      subsections: Array<{
        subsectionId: string;
        photos: string[];
        selectedTexts: string[];
        selectedAiSuggestionIndices: number[];
        aiSuggestions: Array<{
          text: string;
          selected: boolean;
        }>;
        customViolations: string[];
        notes: string;
      }>;
      timestamp: number;
      synced: boolean;
    };
  };
  surveysV2: {
    key: string;
    value: {
      id: string;
      projectId: string;
      aiLanguage: 'nl' | 'fr' | 'both';
      currentPage: number;
      overview: {
        globalPhotoId: string | null;
        contractorPhotoId: string | null;
        aiIntroText: { nl: string; fr: string } | null;
        noActivity?: boolean;
      };
      sitePhotoIds: string[];
      selectedContactIds?: string[];
      contactsPresent?: {contactId: string; wasPresent: boolean}[];
      timestamp: number;
      synced: boolean;
      syncError?: string | null;
      lastSyncAttempt?: number | null;
      syncAttempts?: number;
      surveyMode?: 'pure-ai' | 'ai-template' | 'manual-template';
      templateId?: string;
      templateMappings?: Array<{
        violationId: string;
        photoId: string;
        originalIdx: number;
        textId: string;
        violationText: string;
      }>;
    };
  };
  photos: {
    key: string;
    value: {
      id: string;
      surveyId: string;
      subsectionId: string;
      dataUrl: string;
      timestamp: number;
    };
  };
  photosV2: {
    key: string;
    value: {
      id: string;
      surveyId: string;
      dataUrl: string;
      aiViolations: Array<{
        category: string | { nl: string; fr: string };
        description: string | { nl: string; fr: string };
        severity: string;
        confidence: number;
        isPositive?: boolean;
      }>;
      selectedViolationIndices: number[];
      customViolations: string[];
      timestamp: number;
    };
  };
  templates: {
    key: string;
    value: {
      templateId: string;
      template: any;
      subjects: any[];
      timestamp: number;
      expiresAt: number;
    };
  };
}

let dbPromise: Promise<IDBPDatabase<SafetyProDB>> | null = null;

export function getDB() {
  if (!dbPromise) {
    dbPromise = openDB<SafetyProDB>('safetypro-offline', 4, {
      upgrade(db, oldVersion) {
        if (!db.objectStoreNames.contains('surveys')) {
          db.createObjectStore('surveys', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('photos')) {
          db.createObjectStore('photos', { keyPath: 'id' });
        }
        // Version 2: Added AI language, AI suggestions, and custom violations fields
        // Version 3: Added V2 mobile survey structure
        if (!db.objectStoreNames.contains('surveysV2')) {
          db.createObjectStore('surveysV2', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('photosV2')) {
          db.createObjectStore('photosV2', { keyPath: 'id' });
        }
        // Version 4: Added templates caching for offline access
        if (!db.objectStoreNames.contains('templates')) {
          db.createObjectStore('templates', { keyPath: 'templateId' });
        }
      },
    });
  }
  return dbPromise;
}

export interface OfflineSurvey {
  id: string;
  projectId: string;
  templateId: string;
  aiLanguage: 'nl' | 'fr';
  currentSubsectionIndex: number;
  subsections: Array<{
    subsectionId: string;
    photos: string[];
    selectedTexts: string[];
    selectedAiSuggestionIndices: number[];
    aiSuggestions: Array<{
      text: string;
      selected: boolean;
    }>;
    customViolations: string[];
    notes: string;
  }>;
  timestamp: number;
  synced: boolean;
}

export interface OfflinePhoto {
  id: string;
  surveyId: string;
  subsectionId: string;
  dataUrl: string;
  timestamp: number;
}

export async function saveSurveyDraft(survey: OfflineSurvey): Promise<void> {
  const db = await getDB();
  await db.put('surveys', survey);
  console.log('[OFFLINE] Saved survey draft:', survey.id);
}

export async function getSurveyDraft(id: string): Promise<OfflineSurvey | undefined> {
  const db = await getDB();
  return await db.get('surveys', id);
}

export async function getAllSurveyDrafts(): Promise<OfflineSurvey[]> {
  const db = await getDB();
  return await db.getAll('surveys');
}

export async function deleteSurveyDraft(id: string): Promise<void> {
  const db = await getDB();
  
  // Delete associated photos first
  const photos = await getPhotosForSurvey(id);
  for (const photo of photos) {
    await db.delete('photos', photo.id);
  }
  console.log(`[OFFLINE] Deleted ${photos.length} photos for survey:`, id);
  
  // Delete the survey draft
  await db.delete('surveys', id);
  console.log('[OFFLINE] Deleted survey draft:', id);
}

export async function savePhoto(photo: OfflinePhoto): Promise<void> {
  const db = await getDB();
  await db.put('photos', photo);
  console.log('[OFFLINE] Saved photo:', photo.id);
}

export async function getPhoto(id: string): Promise<OfflinePhoto | undefined> {
  const db = await getDB();
  return await db.get('photos', id);
}

export async function getPhotosForSurvey(surveyId: string): Promise<OfflinePhoto[]> {
  const db = await getDB();
  const allPhotos = await db.getAll('photos');
  return allPhotos.filter(photo => photo.surveyId === surveyId);
}

export async function deletePhoto(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('photos', id);
  console.log('[OFFLINE] Deleted photo:', id);
}

export async function getUnsyncedSurveys(): Promise<OfflineSurvey[]> {
  const db = await getDB();
  const allSurveys = await db.getAll('surveys');
  return allSurveys.filter(survey => !survey.synced);
}

export async function markSurveyAsSynced(id: string): Promise<void> {
  const db = await getDB();
  const survey = await db.get('surveys', id);
  if (survey) {
    survey.synced = true;
    await db.put('surveys', survey);
    console.log('[OFFLINE] Marked survey as synced:', id);
  }
}

// ===== V2 Mobile Survey Functions =====

export interface OfflineSurveyV2 {
  id: string;
  projectId: string;
  aiLanguage: 'nl' | 'fr' | 'both';
  currentPage: number;
  overview: {
    globalPhotoId: string | null;
    contractorPhotoId: string | null;
    aiIntroText: { nl: string; fr: string } | null;
    noActivity?: boolean;
  };
  sitePhotoIds: string[];
  selectedContactIds?: string[]; // Optional for backwards compatibility
  contactsPresent?: {contactId: string; wasPresent: boolean}[]; // New presence tracking
  timestamp: number;
  synced: boolean;
  syncError?: string | null; // Error message from last sync attempt
  lastSyncAttempt?: number | null; // Timestamp of last sync attempt
  syncAttempts?: number; // Number of sync attempts
  // AI+Template mode specific data
  surveyMode?: 'pure-ai' | 'ai-template' | 'manual-template';
  templateId?: string;
  templateMappings?: Array<{
    violationId: string;
    photoId: string;
    originalIdx: number;
    textId: string;
    violationText: string;
  }>;
}

export interface OfflinePhotoV2 {
  id: string;
  surveyId: string;
  dataUrl: string;
  aiViolations: Array<{
    category: string | { nl: string; fr: string };
    description: string | { nl: string; fr: string };
    severity: string;
    confidence: number;
    isPositive?: boolean;
  }>;
  selectedViolationIndices: number[];
  autoSelectedIndices?: number[]; // Optional for backwards compatibility
  customViolations: string[];
  timestamp: number;
}

export async function saveSurveyDraftV2(survey: OfflineSurveyV2): Promise<void> {
  const db = await getDB();
  await db.put('surveysV2', survey);
  console.log('[OFFLINE V2] Saved survey draft:', survey.id);
}

export async function getSurveyDraftV2(id: string): Promise<OfflineSurveyV2 | undefined> {
  const db = await getDB();
  return await db.get('surveysV2', id);
}

export async function getAllSurveyDraftsV2(): Promise<OfflineSurveyV2[]> {
  const db = await getDB();
  return await db.getAll('surveysV2');
}

export async function deleteSurveyDraftV2(id: string): Promise<void> {
  const db = await getDB();
  
  // Delete associated photos first
  const photos = await getPhotosForSurveyV2(id);
  for (const photo of photos) {
    await db.delete('photosV2', photo.id);
  }
  console.log(`[OFFLINE V2] Deleted ${photos.length} photos for survey:`, id);
  
  // Delete the survey draft
  await db.delete('surveysV2', id);
  console.log('[OFFLINE V2] Deleted survey draft:', id);
}

export async function savePhotoV2(photo: OfflinePhotoV2): Promise<void> {
  const db = await getDB();
  await db.put('photosV2', photo);
  console.log('[OFFLINE V2] Saved photo:', photo.id);
}

export async function getPhotoV2(id: string): Promise<OfflinePhotoV2 | undefined> {
  const db = await getDB();
  return await db.get('photosV2', id);
}

export async function getPhotosForSurveyV2(surveyId: string): Promise<OfflinePhotoV2[]> {
  const db = await getDB();
  const allPhotos = await db.getAll('photosV2');
  return allPhotos.filter(photo => photo.surveyId === surveyId);
}

export async function deletePhotoV2(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('photosV2', id);
  console.log('[OFFLINE V2] Deleted photo:', id);
}

export async function getUnsyncedSurveysV2(): Promise<OfflineSurveyV2[]> {
  const db = await getDB();
  const allSurveys = await db.getAll('surveysV2');
  return allSurveys.filter(survey => !survey.synced);
}

export async function markSurveyAsSyncedV2(id: string): Promise<void> {
  const db = await getDB();
  const survey = await db.get('surveysV2', id);
  if (survey) {
    const updatedSurvey: OfflineSurveyV2 = {
      ...survey,
      synced: true,
      syncError: null,
      syncAttempts: 0,
      lastSyncAttempt: null,
    };
    await db.put('surveysV2', updatedSurvey);
    console.log('[OFFLINE V2] Marked survey as synced:', id);
  }
}

export async function markSurveyAsSyncFailedV2(id: string, error: string): Promise<void> {
  const db = await getDB();
  const survey = await db.get('surveysV2', id);
  if (survey) {
    const currentSurvey = survey as OfflineSurveyV2;
    const updatedSurvey: OfflineSurveyV2 = {
      ...currentSurvey,
      syncError: error,
      lastSyncAttempt: Date.now(),
      syncAttempts: (currentSurvey.syncAttempts || 0) + 1,
    };
    await db.put('surveysV2', updatedSurvey);
    console.log('[OFFLINE V2] Marked survey as sync failed:', id, error);
  }
}

export async function resetSyncErrorV2(id: string): Promise<void> {
  const db = await getDB();
  const survey = await db.get('surveysV2', id);
  if (survey) {
    const updatedSurvey: OfflineSurveyV2 = {
      ...survey,
      syncError: null,
      syncAttempts: 0,
      lastSyncAttempt: null,
    };
    await db.put('surveysV2', updatedSurvey);
    console.log('[OFFLINE V2] Reset sync error for survey:', id);
  }
}

// ===== Template Caching Functions =====

export interface CachedTemplate {
  templateId: string;
  template: any;
  subjects: any[];
  timestamp: number;
  expiresAt: number;
}

export async function cacheTemplate(templateData: { template: any; subjects: any[] }): Promise<void> {
  const db = await getDB();
  const cached: CachedTemplate = {
    templateId: templateData.template.id,
    template: templateData.template,
    subjects: templateData.subjects,
    timestamp: Date.now(),
    expiresAt: Date.now() + (7 * 24 * 60 * 60 * 1000), // 7 days
  };
  await db.put('templates', cached);
  console.log('[OFFLINE] Cached template:', cached.templateId);
}

export async function getCachedTemplate(templateId: string): Promise<CachedTemplate | undefined> {
  const db = await getDB();
  const cached = await db.get('templates', templateId);
  
  if (cached && cached.expiresAt > Date.now()) {
    console.log('[OFFLINE] Retrieved cached template:', templateId);
    return cached;
  } else if (cached) {
    // Template expired, delete it
    await db.delete('templates', templateId);
    console.log('[OFFLINE] Expired template deleted:', templateId);
  }
  
  return undefined;
}

export async function clearExpiredTemplates(): Promise<void> {
  const db = await getDB();
  const allTemplates = await db.getAll('templates');
  const now = Date.now();
  
  for (const template of allTemplates) {
    if (template.expiresAt <= now) {
      await db.delete('templates', template.templateId);
      console.log('[OFFLINE] Cleared expired template:', template.templateId);
    }
  }
}
