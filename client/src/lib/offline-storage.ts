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
}

let dbPromise: Promise<IDBPDatabase<SafetyProDB>> | null = null;

export function getDB() {
  if (!dbPromise) {
    dbPromise = openDB<SafetyProDB>('safetypro-offline', 2, {
      upgrade(db, oldVersion) {
        if (!db.objectStoreNames.contains('surveys')) {
          db.createObjectStore('surveys', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('photos')) {
          db.createObjectStore('photos', { keyPath: 'id' });
        }
        // Version 2: Added AI language, AI suggestions, and custom violations fields
        // Existing data will be compatible as these fields are optional in the upgrade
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
