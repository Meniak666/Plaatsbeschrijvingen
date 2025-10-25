import { useState, useRef, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { Camera, ImagePlus, Loader2, WifiOff, Wifi, ThumbsUp, ThumbsDown, Plus, X, ChevronRight, ChevronLeft, Check, RefreshCw, ChevronsUpDown, Settings, Trash2, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { 
  saveSurveyDraftV2, 
  getSurveyDraftV2,
  savePhotoV2,
  getPhotoV2,
  getPhotosForSurveyV2,
  deleteSurveyDraftV2,
  markSurveyAsSyncedV2,
  OfflineSurveyV2,
  OfflinePhotoV2
} from "@/lib/offline-storage";

type Project = {
  id: string;
  name: string;
  clientId: string;
};

type Contact = {
  id: string;
  name: string;
  role: string;
  email: string | null;
  phone: string | null;
  projectId: string;
};

interface AIViolation {
  category: string | { nl: string; fr: string };
  description: string | { nl: string; fr: string };
  severity: "low" | "medium" | "high" | "critical";
  confidence: number;
  suggestedText?: string;
  solution?: string | { nl: string; fr: string }; // Solution for violations, explanation for good practices
  isPositive?: boolean; // True for good practices, false/undefined for violations
}

interface AIAnalysisResult {
  violations: AIViolation[];
  summary: string;
  hasViolations: boolean;
}

interface PhotoData {
  id: string;
  blob: Blob;
  url: string;
  aiAnalyzing: boolean;
  aiViolations: AIViolation[];
  selectedViolationIndices: number[];
  autoSelectedIndices: number[]; // Findings auto-selected by AI (100% trained)
  customViolations: string[];
}

interface OverviewData {
  globalPhoto: PhotoData | null;
  contractorPhoto: PhotoData | null;
  aiIntroText: {
    nl: string;
    fr: string;
  } | null;
  analyzing: boolean;
  streetAddress: string | null;
  noActivity: boolean;
}

export default function ConductSurveyMobileV2() {
  const { toast } = useToast();
  const [location, navigate] = useLocation();
  
  // State
  const [selectedProject, setSelectedProject] = useState<string>("");
  const [currentPage, setCurrentPage] = useState<number>(0); // 0 = overview, 1 = site photos, 2 = contacts, 3 = summary
  const [isOnline, setIsOnline] = useState(true); // Default to true, test connectivity below
  const [aiLanguage, setAiLanguage] = useState<'nl' | 'fr' | 'both'>('nl');
  const [selectedContactIds, setSelectedContactIds] = useState<string[]>([]);
  const [contactSearchQuery, setContactSearchQuery] = useState("");
  const [pendingOfflineSurveys, setPendingOfflineSurveys] = useState<number>(0);
  
  // Helper function to get string from dual-language field
  function getStringValue(value: string | { nl: string; fr: string }, lang: 'nl' | 'fr' = 'nl'): string {
    if (typeof value === 'string') return value;
    return value[lang];
  }
  
  // Cache location for the session
  const [cachedStreetAddress, setCachedStreetAddress] = useState<string | null>(null);
  const [locationRequested, setLocationRequested] = useState(false);
  
  // Get current location and reverse geocode to street address (with caching)
  async function getCurrentStreetAddress(): Promise<string | null> {
    // Return cached address if available
    if (cachedStreetAddress !== null) {
      console.log('[GEOLOCATION] Using cached address:', cachedStreetAddress);
      return cachedStreetAddress;
    }
    
    // Only request once
    if (locationRequested) {
      console.log('[GEOLOCATION] Already requested, waiting...');
      return null;
    }
    
    setLocationRequested(true);
    
    try {
      console.log('[GEOLOCATION] Requesting location...');
      // Get geolocation with timeout and long cache (24 hours)
      const position = await Promise.race([
        new Promise<GeolocationPosition>((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(resolve, reject, {
            enableHighAccuracy: false, // Faster response
            timeout: 8000, // Longer timeout for permission dialog
            maximumAge: 86400000 // Cache for 24 hours
          });
        }),
        new Promise<GeolocationPosition>((_, reject) => 
          setTimeout(() => reject(new Error('Geolocation timeout')), 8000)
        )
      ]);
      
      const { latitude, longitude } = position.coords;
      console.log('[GEOLOCATION] Location obtained:', { latitude, longitude });
      
      // Reverse geocode using Nominatim with timeout
      const response = await Promise.race([
        fetch(
          `https://nominatim.openstreetmap.org/reverse?lat=${latitude}&lon=${longitude}&format=json&accept-language=nl`
        ),
        new Promise<Response>((_, reject) => 
          setTimeout(() => reject(new Error('Geocoding timeout')), 3000)
        )
      ]);
      
      if (!response.ok) {
        console.log('[GEOLOCATION] Geocoding API error:', response.status);
        setCachedStreetAddress(null);
        return null;
      }
      
      const data = await response.json();
      console.log('[GEOLOCATION] Geocoding response:', data);
      const address = data.address;
      
      // Build street address
      let street = '';
      if (address.road) {
        street = address.road;
        if (address.house_number) {
          street += ` ${address.house_number}`;
        }
        if (address.city || address.town || address.village) {
          street += `, ${address.city || address.town || address.village}`;
        }
      } else if (address.city || address.town || address.village) {
        street = address.city || address.town || address.village;
      }
      
      console.log('[GEOLOCATION] Street address built:', street);
      const finalAddress = street || null;
      setCachedStreetAddress(finalAddress);
      return finalAddress;
    } catch (error) {
      console.error('[GEOLOCATION] Error:', error);
      setCachedStreetAddress(null);
      return null;
    }
  }
  
  // Request location permission early (when survey starts)
  useEffect(() => {
    if (selectedProject && currentPage === 0 && !locationRequested) {
      console.log('[GEOLOCATION] Pre-requesting location for survey...');
      getCurrentStreetAddress().catch(() => {
        console.log('[GEOLOCATION] Pre-request failed, will try again on photo capture');
      });
    }
  }, [selectedProject, currentPage]);
  
  // Page 1: Overview
  const [overview, setOverview] = useState<OverviewData>({
    globalPhoto: null,
    contractorPhoto: null,
    aiIntroText: null,
    analyzing: false,
    streetAddress: null,
    noActivity: false,
  });
  
  // Page 2: Site Photos (up to 10)
  const [sitePhotos, setSitePhotos] = useState<PhotoData[]>([]);
  
  // Learning system: track thumbs-up counts for auto-selection
  const [hazardLearning, setHazardLearning] = useState<Record<string, number>>(() => {
    const stored = localStorage.getItem('hazard_learning');
    return stored ? JSON.parse(stored) : {};
  });
  
  // Generate or retrieve survey ID
  const [surveyId] = useState(() => {
    const urlParams = new URLSearchParams(window.location.search);
    return urlParams.get('surveyId') || `survey-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  });
  
  // Settings sheet state
  const [showSettings, setShowSettings] = useState(false);
  const [incompleteSurveys, setIncompleteSurveys] = useState<Array<{ id: string, error: string }>>([]);
  const [isLoadingIncompleteSurveys, setIsLoadingIncompleteSurveys] = useState(false);
  const [showDeleteAllConfirm, setShowDeleteAllConfirm] = useState(false);
  
  // Camera state
  const [showCamera, setShowCamera] = useState(false);
  const [cameraTarget, setCameraTarget] = useState<'global' | 'contractor' | 'site' | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { data: projectsResponse } = useQuery<{ data: Project[], total: number, page: number, limit: number, totalPages: number }>({
    queryKey: ["/api/projects"],
  });

  const projects = projectsResponse?.data;

  const { data: contactsResponse } = useQuery<{ data: Contact[], total: number }>({
    queryKey: selectedProject 
      ? [`/api/contacts?projectId=${selectedProject}&limit=100`]
      : ["/api/contacts?limit=100"],
    enabled: !!selectedProject,
  });
  
  const contacts = contactsResponse?.data || [];

  // Restore draft on mount
  useEffect(() => {
    async function restoreDraft() {
      try {
        const draft = await getSurveyDraftV2(surveyId);
        if (!draft) return;
        
        console.log('[OFFLINE V2] Restoring draft:', surveyId);
        
        // Restore metadata
        setCurrentPage(draft.currentPage);
        setAiLanguage(draft.aiLanguage);
        if (draft.projectId && !selectedProject) {
          setSelectedProject(draft.projectId);
        }
        if (draft.selectedContactIds) {
          setSelectedContactIds(draft.selectedContactIds);
        }
        
        // Restore overview photos
        if (draft.overview.globalPhotoId) {
          const photo = await getPhotoV2(draft.overview.globalPhotoId);
          if (photo) {
            const blob = await (await fetch(photo.dataUrl)).blob();
            setOverview(prev => ({
              ...prev,
              globalPhoto: {
                id: photo.id,
                blob,
                url: photo.dataUrl,
                aiAnalyzing: false,
                aiViolations: [],
                selectedViolationIndices: [],
                autoSelectedIndices: [],
                customViolations: [],
              },
            }));
          }
        }
        
        if (draft.overview.contractorPhotoId) {
          const photo = await getPhotoV2(draft.overview.contractorPhotoId);
          if (photo) {
            const blob = await (await fetch(photo.dataUrl)).blob();
            setOverview(prev => ({
              ...prev,
              contractorPhoto: {
                id: photo.id,
                blob,
                url: photo.dataUrl,
                aiAnalyzing: false,
                aiViolations: [],
                selectedViolationIndices: [],
                autoSelectedIndices: [],
                customViolations: [],
              },
            }));
          }
        }
        
        if (draft.overview.aiIntroText) {
          setOverview(prev => ({
            ...prev,
            aiIntroText: draft.overview.aiIntroText,
          }));
        }
        
        if (draft.overview.noActivity !== undefined) {
          setOverview(prev => ({
            ...prev,
            noActivity: draft.overview.noActivity || false,
          }));
        }
        
        // Restore site photos
        const restoredPhotos: PhotoData[] = [];
        for (const photoId of draft.sitePhotoIds) {
          const photo = await getPhotoV2(photoId);
          if (photo) {
            const blob = await (await fetch(photo.dataUrl)).blob();
            restoredPhotos.push({
              id: photo.id,
              blob,
              url: photo.dataUrl,
              aiAnalyzing: false,
              aiViolations: photo.aiViolations as AIViolation[],
              selectedViolationIndices: photo.selectedViolationIndices,
              autoSelectedIndices: photo.autoSelectedIndices || [],
              customViolations: photo.customViolations,
            });
          }
        }
        if (restoredPhotos.length > 0) {
          setSitePhotos(restoredPhotos);
        }
        
        toast({
          title: "Draft Restored",
          description: `Loaded previous survey with ${restoredPhotos.length} site photos`,
        });
      } catch (error) {
        console.error('[OFFLINE V2] Failed to restore draft:', error);
      }
    }
    
    restoreDraft();
  }, [surveyId, toast]); // Only run on mount

  // Auto-save survey state (debounced)
  useEffect(() => {
    if (!selectedProject) return;
    
    const timeoutId = setTimeout(async () => {
      try {
        const surveyDraft: OfflineSurveyV2 = {
          id: surveyId,
          projectId: selectedProject,
          aiLanguage,
          currentPage,
          overview: {
            globalPhotoId: overview.globalPhoto?.id || null,
            contractorPhotoId: overview.contractorPhoto?.id || null,
            aiIntroText: overview.aiIntroText,
            noActivity: overview.noActivity,
          },
          sitePhotoIds: sitePhotos.map(p => p.id),
          selectedContactIds,
          timestamp: Date.now(),
          synced: false,
        };
        await saveSurveyDraftV2(surveyDraft);
        
        // Save photos
        const photosToSave: OfflinePhotoV2[] = [];
        if (overview.globalPhoto) {
          photosToSave.push({
            id: overview.globalPhoto.id,
            surveyId,
            dataUrl: overview.globalPhoto.url,
            aiViolations: [],
            selectedViolationIndices: [],
            customViolations: [],
            timestamp: Date.now(),
          });
        }
        if (overview.contractorPhoto) {
          photosToSave.push({
            id: overview.contractorPhoto.id,
            surveyId,
            dataUrl: overview.contractorPhoto.url,
            aiViolations: [],
            selectedViolationIndices: [],
            customViolations: [],
            timestamp: Date.now(),
          });
        }
        for (const sitePhoto of sitePhotos) {
          photosToSave.push({
            id: sitePhoto.id,
            surveyId,
            dataUrl: sitePhoto.url,
            aiViolations: sitePhoto.aiViolations.map(v => ({
              category: v.category,
              description: v.description,
              severity: v.severity,
              confidence: v.confidence,
              isPositive: v.isPositive,
            })),
            selectedViolationIndices: sitePhoto.selectedViolationIndices,
            autoSelectedIndices: sitePhoto.autoSelectedIndices,
            customViolations: sitePhoto.customViolations,
            timestamp: Date.now(),
          });
        }
        for (const photoData of photosToSave) {
          await savePhotoV2(photoData);
        }
        
        console.log('[OFFLINE V2] Auto-saved survey:', surveyId);
      } catch (error) {
        console.error('[OFFLINE V2] Auto-save failed:', error);
      }
    }, 1000);
    
    return () => clearTimeout(timeoutId);
  }, [surveyId, selectedProject, aiLanguage, currentPage, overview, sitePhotos, selectedContactIds]);

  // Auto-select project from URL
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const projectId = params.get('projectId');
    
    if (projectId && !selectedProject && projects) {
      const project = projects.find(p => p.id === projectId);
      if (project) {
        setSelectedProject(projectId);
        toast({
          title: "Loading Survey",
          description: `Preparing survey for: ${project.name}`,
        });
      }
    }
  }, [projects, selectedProject, toast]);

  // Online/offline detection with actual connectivity test
  useEffect(() => {
    // Test actual connectivity by making a lightweight API request
    const testConnectivity = async () => {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3000); // 3 second timeout
      
      try {
        const response = await fetch('/api/users', {
          method: 'GET',
          signal: controller.signal,
          cache: 'no-cache',
          credentials: 'include' // Include cookies for authentication
        });
        
        clearTimeout(timeoutId);
        
        // If we got ANY response (even 401), we're online
        // Only network errors mean we're offline
        setIsOnline(true);
        console.log('[CONNECTIVITY] Server reachable, status:', response.status);
      } catch (error) {
        clearTimeout(timeoutId);
        
        // Network error or timeout = offline
        console.warn('[CONNECTIVITY] Failed to reach server:', error);
        setIsOnline(false);
      }
    };
    
    // Test connectivity on mount
    testConnectivity();
    
    // Also listen to browser events as backup
    const handleOnline = () => {
      console.log('[CONNECTIVITY] Browser online event');
      testConnectivity(); // Verify with actual test
    };
    
    const handleOffline = () => {
      console.log('[CONNECTIVITY] Browser offline event');
      setIsOnline(false);
    };
    
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Helper function to retry a single offline survey
  async function retrySingleSurvey(surveyId: string) {
    const { 
      getSurveyDraftV2,
      getPhotosForSurveyV2,
      markSurveyAsSyncedV2,
      deleteSurveyDraftV2
    } = await import('@/lib/offline-storage');
    
    // Load draft
    const draft = await getSurveyDraftV2(surveyId);
    if (!draft) {
      console.warn('[SYNC] Draft not found:', surveyId);
      return { success: false, error: 'Draft not found' };
    }
    
    // Load photos
    const photos = await getPhotosForSurveyV2(surveyId);
    const globalPhoto = photos.find(p => p.id === draft.overview.globalPhotoId);
    const contractorPhoto = photos.find(p => p.id === draft.overview.contractorPhotoId);
    const sitePhotos = photos.filter(p => draft.sitePhotoIds.includes(p.id));
    
    // Check for missing photos
    if (!globalPhoto || !contractorPhoto) {
      console.warn('[SYNC] Missing overview photos for:', surveyId);
      const missingPhotos = [];
      if (!globalPhoto) missingPhotos.push('overview foto');
      if (!contractorPhoto) missingPhotos.push('aannemer foto');
      return { 
        success: false, 
        error: `Incomplete survey - missing ${missingPhotos.join(' en ')}`,
        isIncomplete: true
      };
    }
    
    try {
      // Convert data URLs to blobs - robust version that handles both data URLs and blob URLs
      const dataURLToBlob = async (dataUrl: string): Promise<Blob> => {
        // If it's already a blob URL, fetch it directly
        if (dataUrl.startsWith('blob:')) {
          const response = await fetch(dataUrl);
          return await response.blob();
        }
        
        // For data URLs, parse directly without fetch (more reliable)
        if (dataUrl.startsWith('data:')) {
          const parts = dataUrl.split(',');
          if (parts.length !== 2) {
            throw new Error('Invalid data URL format');
          }
          
          const [header, base64Data] = parts;
          const mimeMatch = header.match(/:(.*?);/);
          const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
          
          // Decode base64 to binary
          const binaryString = atob(base64Data);
          const bytes = new Uint8Array(binaryString.length);
          for (let i = 0; i < binaryString.length; i++) {
            bytes[i] = binaryString.charCodeAt(i);
          }
          
          return new Blob([bytes], { type: mime });
        }
        
        throw new Error(`Unsupported URL format: ${dataUrl.substring(0, 20)}...`);
      };
      
      // Upload global photo
      const globalBlob = await dataURLToBlob(globalPhoto.dataUrl);
      const globalFormData = new FormData();
      globalFormData.append('file', globalBlob, `global-${Date.now()}.jpg`);
      const globalResponse = await apiRequest('POST', '/api/upload', globalFormData);
      
      if (!globalResponse.ok) {
        const errorText = await globalResponse.text();
        console.error('[SYNC] Global photo upload failed:', errorText);
        throw new Error(`Failed to upload global photo: ${globalResponse.status} - ${errorText}`);
      }
      
      const globalResult = await globalResponse.json();
      const globalPhotoUrl = globalResult.url;
      
      // Upload contractor photo
      const contractorBlob = await dataURLToBlob(contractorPhoto.dataUrl);
      const contractorFormData = new FormData();
      contractorFormData.append('file', contractorBlob, `contractor-${Date.now()}.jpg`);
      const contractorResponse = await apiRequest('POST', '/api/upload', contractorFormData);
      
      if (!contractorResponse.ok) {
        const errorText = await contractorResponse.text();
        console.error('[SYNC] Contractor photo upload failed:', errorText);
        throw new Error(`Failed to upload contractor photo: ${contractorResponse.status} - ${errorText}`);
      }
      
      const contractorResult = await contractorResponse.json();
      const contractorPhotoUrl = contractorResult.url;
      
      // Upload site photos
      const sitePhotoUrls: string[] = [];
      for (let i = 0; i < sitePhotos.length; i++) {
        const photo = sitePhotos[i];
        const blob = await dataURLToBlob(photo.dataUrl);
        const formData = new FormData();
        formData.append('file', blob, `site-${i + 1}-${Date.now()}.jpg`);
        const response = await apiRequest('POST', '/api/upload', formData);
        
        if (!response.ok) {
          const errorText = await response.text();
          console.error(`[SYNC] Site photo ${i + 1} upload failed:`, errorText);
          throw new Error(`Failed to upload site photo ${i + 1}: ${response.status} - ${errorText}`);
        }
        
        const result = await response.json();
        sitePhotoUrls.push(result.url);
      }
      
      // Reconstruct findings
      const findingsData = sitePhotos.map((photo, photoIndex) => {
        const selectedViolations = photo.aiViolations
          .filter((_, vIdx) => photo.selectedViolationIndices.includes(vIdx))
          .map((violation) => ({
            photoIndex,
            type: 'ai',
            category: violation.category,
            description: violation.description,
            isPositive: violation.isPositive || false,
            severity: violation.severity,
          }));
        
        const customObs = photo.customViolations.map((text) => ({
          photoIndex,
          type: 'custom',
          text,
        }));
        
        return [...selectedViolations, ...customObs];
      }).flat();
      
      // Reconstruct site photos data
      const sitePhotosData = sitePhotos.map((photo, photoIndex) => ({
        photoUrl: sitePhotoUrls[photoIndex],
        aiPrediction: photo.aiViolations.map((v) => ({
          category: v.category,
          description: v.description,
          isPositive: v.isPositive || false,
          severity: v.severity,
          confidence: v.confidence || 0.8,
        })),
        selectedIndices: photo.selectedViolationIndices,
        customViolations: photo.customViolations,
      }));
      
      // Build survey notes
      const allFindings: string[] = [];
      sitePhotos.forEach((photo, idx) => {
        const selectedViolations = photo.aiViolations.filter((_, vIdx) =>
          photo.selectedViolationIndices.includes(vIdx)
        );
        selectedViolations.forEach(v => {
          const description = typeof v.description === 'string' ? v.description : v.description.nl;
          allFindings.push(`[Photo ${idx + 1}] ${description}`);
        });
        photo.customViolations.forEach(custom => {
          allFindings.push(`[Photo ${idx + 1}] ${custom}`);
        });
      });
      
      let surveyNotes = '';
      if (draft.overview.aiIntroText) {
        surveyNotes += draft.overview.aiIntroText.nl + '\n\n';
      }
      if (allFindings.length > 0) {
        surveyNotes += 'Findings:\n' + allFindings.join('\n');
      }
      
      // Get project and client
      const project = projects?.find(p => p.id === draft.projectId);
      
      // Submit survey
      const response = await apiRequest('POST', '/api/surveys-v2', {
        projectId: draft.projectId,
        clientId: project?.clientId,
        aiLanguage: draft.aiLanguage,
        globalPhotoUrl,
        contractorPhotoUrl,
        aiIntroText: draft.overview.aiIntroText,
        noActivity: draft.overview.noActivity || false,
        sitePhotoUrls,
        findings: findingsData,
        sitePhotosData,
        selectedContactIds: draft.selectedContactIds || [],
        notes: surveyNotes,
      });
      
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        const errorMessage = errorData.error || `Server responded with ${response.status}`;
        const isValidationError = response.status >= 400 && response.status < 500;
        
        // For validation errors, mark as needing manual attention (don't retry)
        if (isValidationError) {
          console.warn('[SYNC] Validation error, marking survey for manual review:', surveyId, errorMessage);
          return { success: false, error: errorMessage, skipRetry: true };
        }
        
        throw new Error(errorMessage);
      }
      
      // Success - mark as synced and delete
      await markSurveyAsSyncedV2(surveyId);
      await deleteSurveyDraftV2(surveyId);
      
      console.log('[SYNC] Successfully synced survey:', surveyId);
      return { success: true };
      
    } catch (error: any) {
      console.error('[SYNC] Failed to sync survey:', surveyId, error);
      console.error('[SYNC] Error details:', {
        message: error?.message,
        stack: error?.stack,
        status: error?.status,
        isValidation: error?.isValidation,
      });
      return { success: false, error: error.message };
    }
  }

  // Background sync for offline surveys
  useEffect(() => {
    async function syncOfflineSurveys() {
      if (!isOnline) return;
      
      try {
        const { getUnsyncedSurveysV2 } = await import('@/lib/offline-storage');
        const unsyncedSurveys = await getUnsyncedSurveysV2();
        
        if (unsyncedSurveys.length === 0) {
          setPendingOfflineSurveys(0);
          return;
        }
        
        console.log(`[SYNC] Found ${unsyncedSurveys.length} offline surveys to sync`);
        
        // Attempt to sync each survey
        let successCount = 0;
        let validationErrorCount = 0;
        let incompleteErrorCount = 0;
        let networkErrorCount = 0;
        
        for (const survey of unsyncedSurveys) {
          const result = await retrySingleSurvey(survey.id);
          if (result.success) {
            successCount++;
          } else if ((result as any).isIncomplete) {
            incompleteErrorCount++;
          } else if ((result as any).skipRetry) {
            validationErrorCount++;
          } else {
            networkErrorCount++;
          }
        }
        
        // Update count after sync attempts
        const remainingUnsyncedSurveys = await getUnsyncedSurveysV2();
        setPendingOfflineSurveys(remainingUnsyncedSurveys.length);
        
        // Notify user of results
        if (successCount > 0) {
          let description = `${successCount} survey(s) gesynced.`;
          if (validationErrorCount > 0) description += ` ${validationErrorCount} vereisen handmatige controle.`;
          if (incompleteErrorCount > 0) description += ` ${incompleteErrorCount} incomplete survey(s) kunnen niet gesynced worden.`;
          
          toast({
            title: "Surveys Gesynchroniseerd",
            description,
            duration: 5000,
          });
        } else if (incompleteErrorCount > 0) {
          toast({
            title: "Incomplete Surveys",
            description: `${incompleteErrorCount} survey(s) zijn incompleet (ontbrekende foto's) en kunnen niet gesynced worden. Verwijder deze via de instellingen.`,
            variant: "destructive",
            duration: 10000,
          });
        } else if (validationErrorCount > 0) {
          toast({
            title: "Validatie Fouten",
            description: `${validationErrorCount} survey(s) hebben validatie fouten en vereisen handmatige controle.`,
            variant: "destructive",
            duration: 10000,
          });
        } else if (networkErrorCount > 0) {
          toast({
            title: "Sync Mislukt",
            description: `${networkErrorCount} survey(s) konden niet gesynchroniseerd worden. Probeer het later opnieuw.`,
            variant: "destructive",
            duration: 5000,
          });
        }
      } catch (error) {
        console.error('[SYNC] Background sync error:', error);
      }
    }
    
    // Run sync when coming online
    if (isOnline) {
      syncOfflineSurveys();
    }
  }, [isOnline, toast, projects]);
  
  // Update pending count on mount
  useEffect(() => {
    async function updateCount() {
      try {
        const { getUnsyncedSurveysV2 } = await import('@/lib/offline-storage');
        const unsyncedSurveys = await getUnsyncedSurveysV2();
        setPendingOfflineSurveys(unsyncedSurveys.length);
      } catch (error) {
        console.error('[COUNT] Failed to get unsynced count:', error);
      }
    }
    updateCount();
  }, []);

  // Submit Survey Function
  async function handleSubmitSurvey() {
    if (!selectedProject) return;
    
    try {
      toast({
        title: "Submitting Survey",
        description: "Uploading photos and creating survey...",
      });
      
      if (!isOnline) {
        // Mark for offline sync
        const currentDraft = await getSurveyDraftV2(surveyId);
        if (currentDraft) {
          currentDraft.synced = false;
          await saveSurveyDraftV2(currentDraft);
        }
        
        // Update pending count
        const { getUnsyncedSurveysV2 } = await import('@/lib/offline-storage');
        const unsyncedSurveys = await getUnsyncedSurveysV2();
        setPendingOfflineSurveys(unsyncedSurveys.length);
        
        toast({
          title: "Saved Offline",
          description: "Survey will be submitted when you're back online.",
        });
        
        // Save hazard learning
        localStorage.setItem('hazard_learning', JSON.stringify(hazardLearning));
        
        setTimeout(() => {
          window.location.href = '/schedule';
        }, 1500);
        return;
      }
      
      // Upload photos to server
      let globalPhotoUrl: string | undefined;
      let contractorPhotoUrl: string | undefined;
      const sitePhotoUrls: string[] = [];
      
      // Helper function to convert dataUrl to blob if needed
      const ensureBlob = async (photo: PhotoData): Promise<Blob> => {
        console.log('[UPLOAD] ensureBlob called with photo:', { id: photo.id, hasBlob: !!photo.blob, hasUrl: !!photo.url, blobType: photo.blob?.constructor?.name });
        
        if (photo.blob && photo.blob instanceof Blob) {
          console.log('[UPLOAD] Using existing blob, size:', photo.blob.size);
          return photo.blob;
        }
        
        // If blob is missing, try to create from URL
        if (photo.url) {
          console.log('[UPLOAD] Converting from URL:', photo.url.substring(0, 50));
          const fetchedBlob = await (await fetch(photo.url)).blob();
          console.log('[UPLOAD] Converted blob size:', fetchedBlob.size);
          return fetchedBlob;
        }
        
        console.error('[UPLOAD] Photo has no blob or URL!', photo);
        throw new Error("Photo has no blob or dataUrl");
      };
      
      // Upload overview photos
      if (overview.globalPhoto) {
        const blob = await ensureBlob(overview.globalPhoto);
        const formData = new FormData();
        const filename = `global-${Date.now()}.jpg`;
        formData.append('file', blob, filename);
        console.log('[UPLOAD] Uploading global photo, blob size:', blob.size, 'filename:', filename);
        const response = await apiRequest('POST', '/api/upload', formData);
        console.log('[UPLOAD] Global photo response status:', response.status);
        
        if (!response.ok) {
          const errorText = await response.text();
          throw new Error(`Failed to upload global photo: ${response.status} - ${errorText}`);
        }
        
        const result = await response.json();
        globalPhotoUrl = result.url;
        console.log('[UPLOAD] Global photo URL:', globalPhotoUrl);
      }
      
      if (overview.contractorPhoto) {
        const blob = await ensureBlob(overview.contractorPhoto);
        const formData = new FormData();
        const filename = `contractor-${Date.now()}.jpg`;
        formData.append('file', blob, filename);
        console.log('[UPLOAD] Uploading contractor photo, blob size:', blob.size, 'filename:', filename);
        const response = await apiRequest('POST', '/api/upload', formData);
        console.log('[UPLOAD] Contractor photo response status:', response.status);
        
        if (!response.ok) {
          const errorText = await response.text();
          throw new Error(`Failed to upload contractor photo: ${response.status} - ${errorText}`);
        }
        
        const result = await response.json();
        contractorPhotoUrl = result.url;
        console.log('[UPLOAD] Contractor photo URL:', contractorPhotoUrl);
      }
      
      // Guard: Require both overview photos
      if (!globalPhotoUrl || !contractorPhotoUrl) {
        throw new Error("Failed to upload overview photos");
      }
      
      // Upload site photos
      for (let i = 0; i < sitePhotos.length; i++) {
        const photo = sitePhotos[i];
        const blob = await ensureBlob(photo);
        const formData = new FormData();
        formData.append('file', blob, `site-${i + 1}-${Date.now()}.jpg`);
        const response = await apiRequest('POST', '/api/upload', formData);
        
        if (!response.ok) {
          const errorText = await response.text();
          throw new Error(`Failed to upload site photo ${i + 1}: ${response.status} - ${errorText}`);
        }
        
        const result = await response.json();
        sitePhotoUrls.push(result.url);
      }
      
      // Gather all selected violations and custom notes
      const allFindings: string[] = [];
      sitePhotos.forEach((photo, idx) => {
        const selectedViolations = photo.aiViolations.filter((_, vIdx) =>
          photo.selectedViolationIndices.includes(vIdx)
        );
        selectedViolations.forEach(v => {
          const description = typeof v.description === 'string' ? v.description : v.description.nl;
          allFindings.push(`[Photo ${idx + 1}] ${description}`);
        });
        photo.customViolations.forEach(custom => {
          allFindings.push(`[Photo ${idx + 1}] ${custom}`);
        });
      });
      
      // Create survey notes combining AI intro and findings
      let surveyNotes = '';
      if (overview.aiIntroText) {
        surveyNotes += overview.aiIntroText.nl + '\n\n';
      }
      if (allFindings.length > 0) {
        surveyNotes += 'Findings:\n' + allFindings.join('\n');
      }
      
      // Prepare findings data for server
      const findingsData = sitePhotos.map((photo, photoIndex) => {
        const selectedViolations = photo.aiViolations
          .filter((_, vIdx) => photo.selectedViolationIndices.includes(vIdx))
          .map((violation) => ({
            photoIndex,
            type: 'ai',
            category: violation.category,
            description: violation.description,
            isPositive: violation.isPositive || false,
            severity: violation.severity,
          }));
        
        const customObs = photo.customViolations.map((text) => ({
          photoIndex,
          type: 'custom',
          text,
        }));
        
        return [...selectedViolations, ...customObs];
      }).flat();
      
      // Prepare complete AI prediction data for feedback creation
      const sitePhotosData = sitePhotos.map((photo, photoIndex) => ({
        photoUrl: sitePhotoUrls[photoIndex],
        aiPrediction: photo.aiViolations.map((v) => ({
          category: v.category,
          description: v.description,
          isPositive: v.isPositive || false,
          severity: v.severity,
          confidence: v.confidence || 0.8,
        })),
        selectedIndices: photo.selectedViolationIndices,
        customViolations: photo.customViolations,
      }));
      
      // Get client ID from project
      const project = projects?.find(p => p.id === selectedProject);
      
      // Create survey record on server
      const response = await apiRequest('POST', '/api/surveys-v2', {
        projectId: selectedProject,
        clientId: project?.clientId,
        aiLanguage,
        globalPhotoUrl,
        contractorPhotoUrl,
        aiIntroText: overview.aiIntroText,
        noActivity: overview.noActivity,
        sitePhotoUrls,
        findings: findingsData,
        sitePhotosData,
        selectedContactIds,
        notes: surveyNotes,
      });
      
      // Check response status
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        const errorMessage = errorData.error || errorData.message || `Server responded with ${response.status}`;
        const hint = errorData.hint || '';
        const clientName = errorData.clientName || '';
        
        // Build detailed error message
        let fullMessage = errorMessage;
        if (clientName) {
          fullMessage = `${clientName}: ${errorMessage}`;
        }
        if (hint) {
          fullMessage += `\n\n${hint}`;
        }
        
        const error: any = new Error(fullMessage);
        error.status = response.status;
        error.isValidation = response.status >= 400 && response.status < 500;
        error.clientName = clientName;
        error.hint = hint;
        throw error;
      }
      
      const createdSurvey = await response.json();
      console.log('[SUBMIT] Survey created on server:', createdSurvey.id);
      
      // Only mark draft as synced after successful server response
      await markSurveyAsSyncedV2(surveyId);
      
      // Save hazard learning
      localStorage.setItem('hazard_learning', JSON.stringify(hazardLearning));
      
      // Delete draft after successful submission
      await deleteSurveyDraftV2(surveyId);
      
      toast({
        title: "Survey Submitted!",
        description: `Successfully uploaded ${2 + sitePhotoUrls.length} photos`,
      });
      
      setTimeout(() => {
        window.location.href = '/schedule';
      }, 1500);
    } catch (error: any) {
      console.error("Survey submission error:", error);
      console.error("Error details:", {
        message: error?.message,
        stack: error?.stack,
        status: error?.status,
        isValidation: error?.isValidation,
      });
      
      // Save offline for later sync
      const currentDraft = await getSurveyDraftV2(surveyId);
      if (currentDraft) {
        currentDraft.synced = false;
        await saveSurveyDraftV2(currentDraft);
      }
      
      // Update pending count
      const { getUnsyncedSurveysV2 } = await import('@/lib/offline-storage');
      const unsyncedSurveys = await getUnsyncedSurveysV2();
      setPendingOfflineSurveys(unsyncedSurveys.length);
      
      // Extract error message and type
      const errorMessage = error instanceof Error ? error.message : "Unknown error";
      const isValidationError = error.isValidation === true;
      
      // Show detailed toast for validation errors, generic message for network errors
      toast({
        title: isValidationError ? "Kan niet synchroniseren" : "Opgeslagen offline",
        description: isValidationError 
          ? errorMessage 
          : "Survey opgeslagen. Wordt gesynchroniseerd wanneer het probleem is opgelost.",
        variant: isValidationError ? "destructive" : "default",
        duration: isValidationError ? 10000 : 5000, // Longer duration for validation errors
      });
    }
  }

  // Settings: Load incomplete surveys by actually trying to sync them
  async function loadIncompleteSurveys() {
    setIsLoadingIncompleteSurveys(true);
    try {
      const { getUnsyncedSurveysV2, getSurveyDraftV2, getPhotosForSurveyV2 } = await import('@/lib/offline-storage');
      const unsyncedSurveys = await getUnsyncedSurveysV2();
      
      const incomplete: Array<{ id: string, error: string }> = [];
      
      console.log('[SETTINGS] Checking', unsyncedSurveys.length, 'unsynced surveys for errors');
      
      for (const survey of unsyncedSurveys) {
        const draft = await getSurveyDraftV2(survey.id);
        if (!draft) {
          incomplete.push({
            id: survey.id,
            error: 'Survey data niet gevonden'
          });
          continue;
        }
        
        // Check for missing project
        if (!draft.projectId) {
          incomplete.push({
            id: survey.id,
            error: 'Geen project geselecteerd'
          });
          continue;
        }
        
        // Check for missing photos
        const photos = await getPhotosForSurveyV2(survey.id);
        const globalPhoto = photos.find(p => p.id === draft.overview.globalPhotoId);
        const contractorPhoto = photos.find(p => p.id === draft.overview.contractorPhotoId);
        
        const errors = [];
        
        if (!globalPhoto) {
          errors.push('globale overzichtsfoto ontbreekt');
        } else if (!globalPhoto.blob && !globalPhoto.url) {
          errors.push('globale foto data ontbreekt (Load failed)');
        }
        
        if (!contractorPhoto) {
          errors.push('aannemer foto ontbreekt');
        } else if (!contractorPhoto.blob && !contractorPhoto.url) {
          errors.push('aannemer foto data ontbreekt (Load failed)');
        }
        
        // Check site photos
        for (let i = 0; i < draft.sitePhotos.length; i++) {
          const sitePhotoGroup = draft.sitePhotos[i];
          for (let j = 0; j < sitePhotoGroup.photoIds.length; j++) {
            const photoId = sitePhotoGroup.photoIds[j];
            const photo = photos.find(p => p.id === photoId);
            if (!photo) {
              errors.push(`site foto ${i + 1}-${j + 1} ontbreekt`);
            } else if (!photo.blob && !photo.url) {
              errors.push(`site foto ${i + 1}-${j + 1} data ontbreekt (Load failed)`);
            }
          }
        }
        
        if (errors.length > 0) {
          incomplete.push({
            id: survey.id,
            error: errors.join('; ')
          });
        }
      }
      
      console.log('[SETTINGS] Found', incomplete.length, 'incomplete surveys');
      setIncompleteSurveys(incomplete);
    } catch (error) {
      console.error('[SETTINGS] Failed to load incomplete surveys:', error);
      toast({
        title: "Fout",
        description: "Kon incomplete surveys niet laden",
        variant: "destructive",
      });
    } finally {
      setIsLoadingIncompleteSurveys(false);
    }
  }

  // Settings: Delete a single incomplete survey
  async function deleteIncompleteSurvey(surveyId: string) {
    try {
      // Get photos before deleting draft
      const { getPhotosForSurveyV2, deletePhotoV2 } = await import('@/lib/offline-storage');
      const photos = await getPhotosForSurveyV2(surveyId);
      
      // Delete all associated photos first
      for (const photo of photos) {
        try {
          await deletePhotoV2(photo.id);
        } catch (photoError) {
          console.warn('[SETTINGS] Failed to delete photo:', photo.id, photoError);
        }
      }
      
      // Then delete the draft
      await deleteSurveyDraftV2(surveyId);
      
      // Reload incomplete surveys
      await loadIncompleteSurveys();
      
      // Update pending count
      const { getUnsyncedSurveysV2 } = await import('@/lib/offline-storage');
      const unsyncedSurveys = await getUnsyncedSurveysV2();
      setPendingOfflineSurveys(unsyncedSurveys.length);
      
      toast({
        title: "Verwijderd",
        description: "Incomplete survey en bijbehorende foto's zijn verwijderd",
        duration: 3000,
      });
    } catch (error) {
      console.error('[SETTINGS] Failed to delete survey:', error);
      toast({
        title: "Fout",
        description: "Kon survey niet verwijderen",
        variant: "destructive",
        duration: 5000,
      });
    }
  }

  // Settings: Delete all incomplete surveys
  async function deleteAllIncompleteSurveys() {
    const count = incompleteSurveys.length;
    
    try {
      const { getPhotosForSurveyV2, deletePhotoV2 } = await import('@/lib/offline-storage');
      
      for (const survey of incompleteSurveys) {
        // Delete photos first
        try {
          const photos = await getPhotosForSurveyV2(survey.id);
          for (const photo of photos) {
            try {
              await deletePhotoV2(photo.id);
            } catch (photoError) {
              console.warn('[SETTINGS] Failed to delete photo:', photo.id, photoError);
            }
          }
        } catch (photoFetchError) {
          console.warn('[SETTINGS] Failed to fetch photos for survey:', survey.id, photoFetchError);
        }
        
        // Then delete the draft
        await deleteSurveyDraftV2(survey.id);
      }
      
      setIncompleteSurveys([]);
      
      // Update pending count
      const { getUnsyncedSurveysV2 } = await import('@/lib/offline-storage');
      const unsyncedSurveys = await getUnsyncedSurveysV2();
      setPendingOfflineSurveys(unsyncedSurveys.length);
      
      toast({
        title: "Verwijderd",
        description: `${count} incomplete survey(s) en bijbehorende foto's verwijderd`,
        duration: 3000,
      });
    } catch (error) {
      console.error('[SETTINGS] Failed to delete all incomplete surveys:', error);
      toast({
        title: "Fout",
        description: "Kon niet alle surveys verwijderen",
        variant: "destructive",
        duration: 5000,
      });
    }
  }

  // AI Analysis Functions
  async function analyzeOverviewPhotos(
    globalPhoto: PhotoData | null, 
    contractorPhoto: PhotoData | null,
    streetAddress: string | null
  ) {
    // Require at least global photo
    if (!globalPhoto) return;
    
    setOverview(prev => ({ ...prev, analyzing: true }));
    
    try {
      // Convert global photo to base64
      const reader1 = new FileReader();
      const base64Global = await new Promise<string>((resolve, reject) => {
        reader1.onloadend = () => resolve((reader1.result as string).split(",")[1]);
        reader1.onerror = reject;
        reader1.readAsDataURL(globalPhoto.blob);
      });
      
      // Convert contractor photo to base64 if available
      let base64Contractor: string | undefined;
      if (contractorPhoto) {
        const reader2 = new FileReader();
        base64Contractor = await new Promise<string>((resolve, reject) => {
          reader2.onloadend = () => resolve((reader2.result as string).split(",")[1]);
          reader2.onerror = reject;
          reader2.readAsDataURL(contractorPhoto.blob);
        });
      }
      
      // Analyze photos with AI to generate intro text
      const response = await apiRequest("POST", "/api/ai/analyze-overview", {
        globalImageBase64: base64Global,
        contractorImageBase64: base64Contractor, // May be undefined
        language: aiLanguage === 'both' ? 'nl' : aiLanguage,
        streetAddress: streetAddress || undefined,
      });
      
      const result = await response.json();
      
      setOverview(prev => ({
        ...prev,
        aiIntroText: result.introText,
        analyzing: false,
      }));
    } catch (error) {
      console.error("Overview AI analysis error:", error);
      setOverview(prev => ({ ...prev, analyzing: false }));
    }
  }

  async function analyzeSitePhoto(photo: PhotoData, photoIndex: number) {
    try {
      // Set analyzing state for this specific photo
      setSitePhotos(prev => prev.map((p, i) => 
        i === photoIndex ? { ...p, aiAnalyzing: true } : p
      ));
      
      // Convert to base64
      const reader = new FileReader();
      const base64 = await new Promise<string>((resolve, reject) => {
        reader.onloadend = () => resolve((reader.result as string).split(",")[1]);
        reader.onerror = reject;
        reader.readAsDataURL(photo.blob);
      });
      
      // Get language for AI
      const lang = aiLanguage === 'both' ? 'nl' : aiLanguage;
      
      // Fetch training accuracy if online
      let trainingAccuracy: Record<string, number> = {};
      if (isOnline) {
        try {
          const accuracyResponse = await apiRequest("GET", "/api/ai/training-accuracy");
          trainingAccuracy = await accuracyResponse.json();
        } catch (err) {
          console.warn("Failed to fetch training accuracy, continuing without auto-selection", err);
        }
      }
      
      // Get report type ID from project
      const selectedProjectData = projects?.find(p => p.id === selectedProject);
      const projectReportTypeId = (selectedProjectData as any)?.reportTypeId;
      if (!projectReportTypeId) {
        throw new Error("Project must have a report type assigned");
      }

      // Analyze with AI
      const response = await apiRequest("POST", "/api/ai/analyze-photo", {
        imageBase64: base64,
        reportTypeId: projectReportTypeId,
        subsectionName: `Site Photo ${photoIndex + 1}`,
        language: lang,
      });
      
      const result: AIAnalysisResult = await response.json();
      
      // Auto-select findings with 100% training accuracy
      const autoSelectedIndices: number[] = [];
      const manualSelectedIndices: number[] = [];
      
      result.violations.forEach((violation, idx) => {
        const category = getStringValue(violation.category, lang);
        const isPositive = violation.isPositive || false;
        const accuracyKey = `${category}:${isPositive}`;
        const accuracy = trainingAccuracy[accuracyKey] || 0;
        
        if (accuracy >= 100) {
          // Auto-select if 100% trained
          autoSelectedIndices.push(idx);
        }
      });
      
      // Update photo with AI results
      setSitePhotos(prev => prev.map((p, i) => 
        i === photoIndex ? {
          ...p,
          aiAnalyzing: false,
          aiViolations: result.violations,
          selectedViolationIndices: autoSelectedIndices, // Start with auto-selected ones
          autoSelectedIndices: autoSelectedIndices, // Track which were auto-selected
        } : p
      ));
      
      const autoSelectedCount = autoSelectedIndices.length;
      const totalCount = result.violations.length;
      const manualCount = totalCount - autoSelectedCount;
      
      toast({
        title: "AI Analysis Complete",
        description: result.hasViolations 
          ? autoSelectedCount > 0
            ? `Found ${totalCount} finding(s) - ${autoSelectedCount} auto-selected, ${manualCount} need review`
            : `Found ${totalCount} finding(s) - review and confirm each one`
          : "No issues detected",
      });
    } catch (error) {
      console.error("Site photo AI analysis error:", error);
      setSitePhotos(prev => prev.map((p, i) => 
        i === photoIndex ? { ...p, aiAnalyzing: false } : p
      ));
      toast({
        title: "AI Analysis Failed",
        description: "Photo saved. You can continue without AI suggestions.",
        variant: "destructive",
      });
    }
  }

  function toggleViolation(photoIndex: number, violationIndex: number) {
    setSitePhotos(prev => prev.map((photo, pIdx) => {
      if (pIdx === photoIndex) {
        const isSelected = photo.selectedViolationIndices.includes(violationIndex);
        return {
          ...photo,
          selectedViolationIndices: isSelected
            ? photo.selectedViolationIndices.filter(i => i !== violationIndex)
            : [...photo.selectedViolationIndices, violationIndex],
        };
      }
      return photo;
    }));
  }

  function addCustomViolation(photoIndex: number, text: string) {
    if (!text.trim()) return;
    setSitePhotos(prev => prev.map((photo, pIdx) => {
      if (pIdx === photoIndex) {
        return {
          ...photo,
          customViolations: [...photo.customViolations, text.trim()],
        };
      }
      return photo;
    }));
  }

  function removeCustomViolation(photoIndex: number, violationIndex: number) {
    setSitePhotos(prev => prev.map((photo, pIdx) => {
      if (pIdx === photoIndex) {
        return {
          ...photo,
          customViolations: photo.customViolations.filter((_, i) => i !== violationIndex),
        };
      }
      return photo;
    }));
  }

  function recordHazardFeedback(photoIndex: number, violationIndex: number, isThumbsUp: boolean) {
    const photo = sitePhotos[photoIndex];
    if (!photo) return;
    
    const violation = photo.aiViolations[violationIndex];
    if (!violation) return;
    
    const lang = aiLanguage === 'both' ? 'nl' : aiLanguage;
    const category = getStringValue(violation.category, lang);
    const description = getStringValue(violation.description, lang);
    const hazardKey = `${category}-${description.substring(0, 50)}`;
    
    if (isThumbsUp) {
      // Increment thumbs-up count
      setHazardLearning(prev => ({
        ...prev,
        [hazardKey]: (prev[hazardKey] || 0) + 1,
      }));
      
      // Auto-select if this is the 5th thumbs-up
      if ((hazardLearning[hazardKey] || 0) + 1 === 5) {
        toast({
          title: "Learning Activated",
          description: "This hazard will be auto-selected in future surveys",
        });
      }
    }
  }

  async function toggleFindingType(photoIndex: number, violationIndex: number) {
    const photo = sitePhotos[photoIndex];
    const violation = photo.aiViolations[violationIndex];
    
    // Get current language
    const lang = aiLanguage === 'both' ? 'nl' : aiLanguage;
    
    // Extract category and description as strings
    const category = getStringValue(violation.category, lang);
    const description = getStringValue(violation.description, lang);
    const currentIsPositive = violation.isPositive || false;
    
    try {
      // Show loading state on the specific violation
      setSitePhotos(prev => prev.map((p, pIdx) => {
        if (pIdx === photoIndex) {
          return {
            ...p,
            aiAnalyzing: true, // Use this as a general "processing" indicator
          };
        }
        return p;
      }));
      
      // Call AI to transform the finding
      const response = await apiRequest("POST", "/api/ai/transform-finding", {
        category,
        description,
        currentIsPositive,
        language: lang,
      });
      
      const transformedViolation: AIViolation = await response.json();
      
      // Update the violation with the new text and flipped sentiment
      setSitePhotos(prev => prev.map((p, pIdx) => {
        if (pIdx === photoIndex) {
          return {
            ...p,
            aiAnalyzing: false,
            aiViolations: p.aiViolations.map((v, vIdx) => {
              if (vIdx === violationIndex) {
                return transformedViolation;
              }
              return v;
            }),
          };
        }
        return p;
      }));
      
      toast({
        title: "Finding Transformed",
        description: transformedViolation.isPositive 
          ? "Converted to good practice" 
          : "Converted to violation",
      });
    } catch (error) {
      console.error("Transform finding error:", error);
      setSitePhotos(prev => prev.map((p, pIdx) => {
        if (pIdx === photoIndex) {
          return {
            ...p,
            aiAnalyzing: false,
          };
        }
        return p;
      }));
      toast({
        title: "Transform Failed",
        description: "Could not transform finding. Please try again.",
        variant: "destructive",
      });
    }
  }

  // Camera functions
  async function startCamera(target: 'global' | 'contractor' | 'site') {
    console.log('[CAMERA] Starting camera for target:', target);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment", width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: false,
      });
      
      console.log('[CAMERA] Camera stream acquired successfully');
      streamRef.current = stream;
      setCameraTarget(target);
      setShowCamera(true);
    } catch (error: any) {
      console.error("[CAMERA] Camera error:", error);
      let description = "Unable to access camera. Please check permissions.";
      
      if (error.name === "NotAllowedError") {
        description = "Camera permission denied. Please allow camera access in your browser settings.";
      } else if (error.name === "NotFoundError") {
        description = "No camera found on this device.";
      }
      
      toast({
        title: "Camera Error",
        description,
        variant: "destructive",
      });
    }
  }

  useEffect(() => {
    if (showCamera && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.play().catch(error => {
        console.error("Video play error:", error);
      });
    }
  }, [showCamera]);

  function stopCamera() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    setShowCamera(false);
    setCameraTarget(null);
  }

  async function capturePhoto() {
    console.log('[CAMERA] capturePhoto called, target:', cameraTarget);
    if (!videoRef.current || !canvasRef.current || !cameraTarget) {
      console.error('[CAMERA] Missing refs:', { video: !!videoRef.current, canvas: !!canvasRef.current, target: cameraTarget });
      return;
    }
    
    const video = videoRef.current;
    const canvas = canvasRef.current;
    
    if (video.videoWidth === 0 || video.videoHeight === 0) {
      console.error('[CAMERA] Video not ready:', { width: video.videoWidth, height: video.videoHeight });
      toast({
        title: "Camera Not Ready",
        description: "Please wait for the camera to fully load.",
        variant: "destructive",
      });
      return;
    }
    
    console.log('[CAMERA] Capturing photo from video:', { width: video.videoWidth, height: video.videoHeight });
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      console.error('[CAMERA] Failed to get canvas context');
      return;
    }
    
    ctx.drawImage(video, 0, 0);
    console.log('[CAMERA] Image drawn to canvas, creating blob...');
    
    canvas.toBlob(async (blob) => {
      if (!blob) {
        console.error('[CAMERA] Failed to create blob from canvas');
        return;
      }
      console.log('[CAMERA] Blob created, size:', blob.size);
      
      // Only stop camera for overview photos, keep it open for site photos
      const isOverviewPhoto = cameraTarget === 'global' || cameraTarget === 'contractor';
      if (isOverviewPhoto) {
        stopCamera();
      }
      
      try {
        console.log('[CAMERA] Starting image processing...');
        // Import compression utility
        const { compressImage } = await import("@/lib/image-compression");
        console.log('[CAMERA] Compression module loaded');
        
        // Compress image
        const compressedBlob = await compressImage(blob, 800, 600, 0.7);
        console.log('[CAMERA] Image compressed, size:', compressedBlob.size);
        
        const photoUrl = URL.createObjectURL(compressedBlob);
        console.log('[CAMERA] Photo URL created');
        
        const photoData: PhotoData = {
          id: `photo-${Date.now()}`,
          blob: compressedBlob,
          url: photoUrl,
          aiAnalyzing: false,
          aiViolations: [],
          selectedViolationIndices: [],
          autoSelectedIndices: [],
          customViolations: [],
        };
        
        console.log('[CAMERA] PhotoData created, processing target:', cameraTarget);
        
        // Add photo to appropriate location
        if (isOverviewPhoto) {
          // Get street address on first overview photo (non-blocking)
          let streetAddress = overview.streetAddress;
          if (!streetAddress) {
            try {
              streetAddress = await getCurrentStreetAddress();
              console.log('[GEOLOCATION] Got street address:', streetAddress);
            } catch (error) {
              console.error('[GEOLOCATION] Failed to get address:', error);
              // Continue without street address - photo capture should not fail
              streetAddress = null;
            }
          }
          
          if (cameraTarget === 'global') {
            console.log('[CAMERA] Setting global photo');
            setOverview(prev => {
              const newState = { ...prev, globalPhoto: photoData, streetAddress };
              // Trigger AI analysis if both photos are now available
              if (newState.globalPhoto && newState.contractorPhoto) {
                console.log('[CAMERA] Both photos available, analyzing...');
                // Use setTimeout to avoid blocking state update
                setTimeout(() => {
                  analyzeOverviewPhotos(newState.globalPhoto!, newState.contractorPhoto!, streetAddress);
                }, 0);
              }
              return newState;
            });
          } else {
            console.log('[CAMERA] Setting contractor photo');
            setOverview(prev => {
              const newState = { ...prev, contractorPhoto: photoData, streetAddress };
              // Trigger AI analysis if both photos are now available
              if (newState.globalPhoto && newState.contractorPhoto) {
                console.log('[CAMERA] Both photos available, analyzing...');
                // Use setTimeout to avoid blocking state update
                setTimeout(() => {
                  analyzeOverviewPhotos(newState.globalPhoto!, newState.contractorPhoto!, streetAddress);
                }, 0);
              }
              return newState;
            });
          }
        } else if (cameraTarget === 'site') {
          if (sitePhotos.length < 10) {
            const newPhoto = photoData;
            setSitePhotos(prev => [...prev, newPhoto]);
            // Trigger AI analysis for this site photo
            analyzeSitePhoto(newPhoto, sitePhotos.length);
          } else {
            toast({
              title: "Maximum Photos Reached",
              description: "You can take up to 10 site photos.",
              variant: "destructive",
            });
          }
        }
      } catch (error) {
        console.error("Compression error:", error);
        toast({
          title: "Photo Error",
          description: "Failed to process photo. Please try again.",
          variant: "destructive",
        });
      }
    }, "image/jpeg", 0.9);
  }

  // Gallery picker
  function openGallery(target: 'global' | 'contractor' | 'site') {
    setCameraTarget(target);
    fileInputRef.current?.click();
  }

  async function handleFileSelect(event: React.ChangeEvent<HTMLInputElement>) {
    const files = event.target.files;
    if (!files || files.length === 0 || !cameraTarget) return;
    
    try {
      const { compressImage } = await import("@/lib/image-compression");
      
      // For overview photos (global/contractor), process single file
      if (cameraTarget === 'global' || cameraTarget === 'contractor') {
        const file = files[0];
        const compressedBlob = await compressImage(file, 800, 600, 0.7);
        const photoUrl = URL.createObjectURL(compressedBlob);
        
        const photoData: PhotoData = {
          id: `photo-${Date.now()}`,
          blob: compressedBlob,
          url: photoUrl,
          aiAnalyzing: false,
          aiViolations: [],
          selectedViolationIndices: [],
          autoSelectedIndices: [],
          customViolations: [],
        };
        
        // Get street address on first overview photo (non-blocking)
        let streetAddress = overview.streetAddress;
        if (!streetAddress) {
          try {
            streetAddress = await getCurrentStreetAddress();
            console.log('[GEOLOCATION] Got street address from gallery:', streetAddress);
          } catch (error) {
            console.error('[GEOLOCATION] Failed to get address from gallery:', error);
            streetAddress = null;
          }
        }
        
        if (cameraTarget === 'global') {
          setOverview(prev => {
            const newState = { ...prev, globalPhoto: photoData, streetAddress };
            if (newState.globalPhoto && newState.contractorPhoto) {
              console.log('[GALLERY] Both photos available, analyzing...');
              setTimeout(() => {
                analyzeOverviewPhotos(newState.globalPhoto!, newState.contractorPhoto!, streetAddress);
              }, 0);
            }
            return newState;
          });
        } else {
          setOverview(prev => {
            const newState = { ...prev, contractorPhoto: photoData, streetAddress };
            if (newState.globalPhoto && newState.contractorPhoto) {
              console.log('[GALLERY] Both photos available, analyzing...');
              setTimeout(() => {
                analyzeOverviewPhotos(newState.globalPhoto!, newState.contractorPhoto!, streetAddress);
              }, 0);
            }
            return newState;
          });
        }
      } 
      // For site photos, process multiple files
      else if (cameraTarget === 'site') {
        const filesToProcess = Array.from(files).slice(0, 10 - sitePhotos.length);
        
        if (filesToProcess.length === 0) {
          toast({
            title: "Maximum Photos Reached",
            description: "You can take up to 10 site photos.",
            variant: "destructive",
          });
          event.target.value = '';
          return;
        }
        
        if (filesToProcess.length < files.length) {
          toast({
            title: "Photo Limit",
            description: `Only adding ${filesToProcess.length} photo(s) to stay within 10 photo limit.`,
          });
        }
        
        // Process all selected files in parallel
        const photoPromises = filesToProcess.map(async (file, index) => {
          const compressedBlob = await compressImage(file, 800, 600, 0.7);
          const photoUrl = URL.createObjectURL(compressedBlob);
          
          return {
            id: `photo-${Date.now()}-${index}`,
            blob: compressedBlob,
            url: photoUrl,
            aiAnalyzing: false,
            aiViolations: [],
            selectedViolationIndices: [],
            autoSelectedIndices: [],
            customViolations: [],
          } as PhotoData;
        });
        
        const newPhotos = await Promise.all(photoPromises);
        
        // Add all photos at once
        setSitePhotos(prev => {
          const updatedPhotos = [...prev, ...newPhotos];
          
          // Trigger AI analysis for each new photo
          newPhotos.forEach((photo, index) => {
            const photoIndex = prev.length + index;
            analyzeSitePhoto(photo, photoIndex);
          });
          
          return updatedPhotos;
        });
        
        toast({
          title: "Photos Added",
          description: `Added ${newPhotos.length} photo(s) successfully.`,
        });
      }
      
      // Reset file input
      event.target.value = '';
    } catch (error) {
      console.error("File processing error:", error);
      toast({
        title: "Photo Error",
        description: "Failed to process photo. Please try again.",
        variant: "destructive",
      });
    }
  }

  // Render project selection
  if (!selectedProject) {
    return (
      <div className="min-h-screen bg-background p-4">
        <Card>
          <CardHeader>
            <CardTitle>Select Project</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <Select value={selectedProject} onValueChange={setSelectedProject}>
              <SelectTrigger data-testid="select-project">
                <SelectValue placeholder="Choose a project..." />
              </SelectTrigger>
              <SelectContent>
                {projects?.map((project) => (
                  <SelectItem key={project.id} value={project.id}>
                    {project.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </CardContent>
        </Card>
      </div>
    );
  }

  const selectedProjectData = projects?.find(p => p.id === selectedProject);

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <div className="sticky top-0 z-10 bg-background border-b">
        <div className="p-4 flex items-center justify-between">
          <div>
            <h1 className="text-lg font-semibold">{selectedProjectData?.name}</h1>
            <p className="text-sm text-muted-foreground">
              {currentPage === 0 ? "Site Overview" : 
               currentPage === 1 ? `Site Photos (${sitePhotos.length}/10)` : 
               currentPage === 2 ? `Contacts (${selectedContactIds.length} selected)` :
               "Summary"}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1">
              {isOnline ? (
                <Wifi className="h-4 w-4 text-green-600" />
              ) : (
                <WifiOff className="h-4 w-4 text-destructive" />
              )}
              {pendingOfflineSurveys > 0 && (
                <Badge variant="destructive" className="h-5 px-1.5 text-xs" data-testid="badge-offline-surveys">
                  {pendingOfflineSurveys}
                </Badge>
              )}
            </div>
            
            <Sheet open={showSettings} onOpenChange={(open) => {
              setShowSettings(open);
              if (open) loadIncompleteSurveys();
            }}>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon" data-testid="button-settings">
                  <Settings className="h-4 w-4" />
                </Button>
              </SheetTrigger>
              <SheetContent side="bottom" className="h-[80vh]">
                <SheetHeader>
                  <SheetTitle>Offline Survey Beheer</SheetTitle>
                  <SheetDescription>
                    Beheer incomplete surveys die niet gesynchroniseerd kunnen worden
                  </SheetDescription>
                </SheetHeader>
                
                <div className="mt-6 space-y-4">
                  {isLoadingIncompleteSurveys ? (
                    <div className="flex items-center justify-center p-8">
                      <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                      <span className="ml-2 text-sm text-muted-foreground">Laden...</span>
                    </div>
                  ) : incompleteSurveys.length === 0 ? (
                    <Alert>
                      <Check className="h-4 w-4" />
                      <AlertDescription>
                        Geen incomplete surveys gevonden. Alle surveys kunnen gesynchroniseerd worden.
                      </AlertDescription>
                    </Alert>
                  ) : (
                    <>
                      <Alert variant="destructive">
                        <AlertCircle className="h-4 w-4" />
                        <AlertDescription>
                          {incompleteSurveys.length} incomplete survey(s) gevonden. Deze kunnen niet gesynchroniseerd worden omdat er foto's ontbreken.
                        </AlertDescription>
                      </Alert>
                      
                      <div className="space-y-2">
                        {incompleteSurveys.map((survey) => (
                          <Card key={survey.id}>
                            <CardContent className="p-4">
                              <div className="flex items-start justify-between gap-4">
                                <div className="flex-1 space-y-1">
                                  <p className="text-sm font-medium font-mono">{survey.id}</p>
                                  <p className="text-sm text-muted-foreground">{survey.error}</p>
                                </div>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => deleteIncompleteSurvey(survey.id)}
                                  data-testid={`button-delete-${survey.id}`}
                                  title="Verwijder survey"
                                >
                                  <Trash2 className="h-4 w-4 text-destructive" />
                                </Button>
                              </div>
                            </CardContent>
                          </Card>
                        ))}
                      </div>
                      
                      <Button
                        variant="destructive"
                        className="w-full"
                        onClick={() => setShowDeleteAllConfirm(true)}
                        data-testid="button-delete-all-incomplete"
                      >
                        <Trash2 className="h-4 w-4 mr-2" />
                        Verwijder alle incomplete surveys ({incompleteSurveys.length})
                      </Button>
                    </>
                  )}
                </div>
              </SheetContent>
            </Sheet>
            
            {/* Delete All Confirmation Dialog */}
            <AlertDialog open={showDeleteAllConfirm} onOpenChange={setShowDeleteAllConfirm}>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Weet je het zeker?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Je staat op het punt om {incompleteSurveys.length} incomplete survey(s) en alle bijbehorende foto's permanent te verwijderen. 
                    Deze actie kan niet ongedaan gemaakt worden.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel data-testid="button-cancel-delete-all">Annuleren</AlertDialogCancel>
                  <AlertDialogAction
                    onClick={() => {
                      deleteAllIncompleteSurveys();
                      setShowDeleteAllConfirm(false);
                    }}
                    className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                    data-testid="button-confirm-delete-all"
                  >
                    Verwijder Alles
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
            
            <Select value={aiLanguage} onValueChange={(val) => setAiLanguage(val as 'nl' | 'fr' | 'both')}>
              <SelectTrigger className="w-24">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="nl">NL</SelectItem>
                <SelectItem value="fr">FR</SelectItem>
                <SelectItem value="both">Both</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="p-4 pb-24">
        {currentPage === 0 ? (
          /* PAGE 1: OVERVIEW */
          <Card>
            <CardHeader>
              <CardTitle>Take Global Picture and Picture Name Contractor</CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Global Photo */}
              <div>
                <p className="text-sm font-medium mb-2">Global Site Photo</p>
                {overview.globalPhoto ? (
                  <div className="space-y-2">
                    <img src={overview.globalPhoto.url} alt="Global" className="w-full rounded-lg" />
                    <div className="flex gap-2">
                      <Button variant="outline" size="sm" onClick={() => startCamera('global')} className="flex-1">
                        <Camera className="h-4 w-4 mr-2" />
                        Retake
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => openGallery('global')} className="flex-1">
                        <ImagePlus className="h-4 w-4 mr-2" />
                        Choose
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <Button onClick={() => startCamera('global')} className="flex-1 h-32">
                      <Camera className="h-8 w-8 mr-2" />
                      Take Photo
                    </Button>
                    <Button variant="outline" onClick={() => openGallery('global')} className="flex-1 h-32">
                      <ImagePlus className="h-8 w-8 mr-2" />
                      Add Photo
                    </Button>
                  </div>
                )}
              </div>

              {/* Contractor Photo */}
              <div>
                <p className="text-sm font-medium mb-2">Contractor Name Board</p>
                {overview.contractorPhoto ? (
                  <div className="space-y-2">
                    <img src={overview.contractorPhoto.url} alt="Contractor" className="w-full rounded-lg" />
                    <div className="flex gap-2">
                      <Button variant="outline" size="sm" onClick={() => startCamera('contractor')} className="flex-1">
                        <Camera className="h-4 w-4 mr-2" />
                        Retake
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => openGallery('contractor')} className="flex-1">
                        <ImagePlus className="h-4 w-4 mr-2" />
                        Choose
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <Button onClick={() => startCamera('contractor')} className="flex-1 h-32">
                      <Camera className="h-8 w-8 mr-2" />
                      Take Photo
                    </Button>
                    <Button variant="outline" onClick={() => openGallery('contractor')} className="flex-1 h-32">
                      <ImagePlus className="h-8 w-8 mr-2" />
                      Add Photo
                    </Button>
                  </div>
                )}
              </div>

              {/* AI Analyzing Indicator */}
              {overview.analyzing && (
                <div className="flex items-center justify-center gap-3 p-4 border rounded-lg bg-primary/10 border-primary/20">
                  <Loader2 className="h-5 w-5 animate-spin text-primary" />
                  <span className="text-sm font-medium text-primary">AI analyzing photos...</span>
                </div>
              )}

              {/* No Activity Toggle */}
              <div className="flex items-center space-x-3 p-3 border rounded-lg bg-muted/20">
                <Checkbox
                  id="no-activity"
                  checked={overview.noActivity}
                  onCheckedChange={(checked) => 
                    setOverview(prev => ({ ...prev, noActivity: checked === true }))
                  }
                  data-testid="checkbox-no-activity"
                />
                <label
                  htmlFor="no-activity"
                  className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 cursor-pointer"
                >
                  No activity on site
                </label>
              </div>

              {/* AI Intro Text - Editable */}
              {overview.aiIntroText && (
                <div className="space-y-3">
                  <p className="text-sm font-medium">Introduction (Editable)</p>
                  {(aiLanguage === 'nl' || aiLanguage === 'both') && (
                    <div className="space-y-1">
                      <label className="text-xs text-muted-foreground">🇳🇱 Dutch</label>
                      <Textarea
                        value={overview.aiIntroText.nl}
                        onChange={(e) => setOverview(prev => ({
                          ...prev,
                          aiIntroText: prev.aiIntroText ? {
                            ...prev.aiIntroText,
                            nl: e.target.value
                          } : null
                        }))}
                        className="text-sm min-h-[80px]"
                        placeholder="Dutch introduction..."
                        data-testid="textarea-intro-nl"
                      />
                    </div>
                  )}
                  {(aiLanguage === 'fr' || aiLanguage === 'both') && (
                    <div className="space-y-1">
                      <label className="text-xs text-muted-foreground">🇫🇷 French</label>
                      <Textarea
                        value={overview.aiIntroText.fr}
                        onChange={(e) => setOverview(prev => ({
                          ...prev,
                          aiIntroText: prev.aiIntroText ? {
                            ...prev.aiIntroText,
                            fr: e.target.value
                          } : null
                        }))}
                        className="text-sm min-h-[80px]"
                        placeholder="French introduction..."
                        data-testid="textarea-intro-fr"
                      />
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        ) : currentPage === 1 ? (
          /* PAGE 2: SITE PHOTOS */
          <Card>
            <CardHeader>
              <CardTitle>Take 10 Photos of the Site</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Add Photo Buttons */}
              {sitePhotos.length < 10 && (
                <div className="flex gap-2">
                  <Button onClick={() => startCamera('site')} className="flex-1 h-24">
                    <Camera className="h-6 w-6 mr-2" />
                    Take Photo
                  </Button>
                  <Button variant="outline" onClick={() => openGallery('site')} className="flex-1 h-24">
                    <ImagePlus className="h-6 w-6 mr-2" />
                    Add Photo
                  </Button>
                </div>
              )}

              {/* Photo List with AI Hazard Display */}
              {sitePhotos.map((photo, photoIndex) => (
                <div key={photo.id} className="border rounded-lg p-4 space-y-4">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-medium">Photo {photoIndex + 1}</p>
                    {photo.aiAnalyzing && (
                      <Badge variant="secondary" className="gap-1">
                        <Loader2 className="h-3 w-3 animate-spin" />
                        Analyzing...
                      </Badge>
                    )}
                  </div>
                  
                  <img src={photo.url} alt={`Site ${photoIndex + 1}`} className="w-full rounded-lg" />
                  
                  {/* AI Detected Hazards */}
                  {photo.aiViolations.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-sm font-medium">AI Detected Findings:</p>
                      {photo.aiViolations.map((violation, violationIndex) => {
                        const isSelected = photo.selectedViolationIndices.includes(violationIndex);
                        const isAutoSelected = photo.autoSelectedIndices.includes(violationIndex);
                        const isPositive = violation.isPositive;
                        
                        return (
                          <div
                            key={violationIndex}
                            className={`p-3 rounded-lg border-2 ${
                              isPositive 
                                ? 'bg-green-50 dark:bg-green-950/20 border-green-500' 
                                : 'bg-red-50 dark:bg-red-950/20 border-red-500'
                            }`}
                          >
                            <div className="flex items-start gap-2">
                              {!isAutoSelected && (
                                <Checkbox
                                  checked={isSelected}
                                  onCheckedChange={() => toggleViolation(photoIndex, violationIndex)}
                                  className="mt-1"
                                  data-testid={`checkbox-violation-${photoIndex}-${violationIndex}`}
                                />
                              )}
                              {isAutoSelected && (
                                <div className="mt-1 flex items-center justify-center w-4 h-4 rounded-sm bg-primary text-primary-foreground">
                                  <Check className="w-3 h-3" />
                                </div>
                              )}
                              <div className="flex-1 space-y-1">
                                <div className="flex items-start justify-between gap-2">
                                  <div className="flex-1">
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <p className={`text-xs font-semibold ${
                                        isPositive ? 'text-green-700 dark:text-green-400' : 'text-red-700 dark:text-red-400'
                                      }`}>
                                        {aiLanguage === 'both' ? (
                                          <>
                                            🇳🇱 {getStringValue(violation.category, 'nl')}
                                            <br />
                                            🇫🇷 {getStringValue(violation.category, 'fr')}
                                          </>
                                        ) : (
                                          getStringValue(violation.category, aiLanguage === 'fr' ? 'fr' : 'nl')
                                        )}
                                      </p>
                                      {isAutoSelected && (
                                        <Badge variant="secondary" className="text-xs">
                                          Auto-selected
                                        </Badge>
                                      )}
                                    </div>
                                    <p className="text-sm mt-1">
                                      {aiLanguage === 'both' ? (
                                        <>
                                          🇳🇱 {getStringValue(violation.description, 'nl')}
                                          <br />
                                          🇫🇷 {getStringValue(violation.description, 'fr')}
                                        </>
                                      ) : (
                                        getStringValue(violation.description, aiLanguage === 'fr' ? 'fr' : 'nl')
                                      )}
                                    </p>
                                    {violation.solution && (
                                      <p className="text-sm mt-2 text-blue-600 dark:text-blue-400">
                                        {aiLanguage === 'both' ? (
                                          <>
                                            🇳🇱 {getStringValue(violation.solution, 'nl')}
                                            <br />
                                            🇫🇷 {getStringValue(violation.solution, 'fr')}
                                          </>
                                        ) : (
                                          getStringValue(violation.solution, aiLanguage === 'fr' ? 'fr' : 'nl')
                                        )}
                                      </p>
                                    )}
                                  </div>
                                  <div className="flex gap-1">
                                    <Button
                                      size="icon"
                                      variant="ghost"
                                      className={`h-8 w-8 border-2 ${
                                        isPositive 
                                          ? 'border-green-500 hover:border-green-600' 
                                          : 'border-red-500 hover:border-red-600'
                                      }`}
                                      onClick={() => toggleFindingType(photoIndex, violationIndex)}
                                      data-testid={`button-flip-${photoIndex}-${violationIndex}`}
                                      title={isPositive ? "Omzetten naar schending" : "Omzetten naar goede praktijk"}
                                    >
                                      <RefreshCw className={`h-4 w-4 ${isPositive ? 'text-green-600' : 'text-red-600'}`} />
                                    </Button>
                                    <Button
                                      size="icon"
                                      variant="ghost"
                                      className="h-8 w-8"
                                      onClick={() => recordHazardFeedback(photoIndex, violationIndex, true)}
                                      data-testid={`button-thumbsup-${photoIndex}-${violationIndex}`}
                                    >
                                      <ThumbsUp className="h-4 w-4 text-green-600" />
                                    </Button>
                                    <Button
                                      size="icon"
                                      variant="ghost"
                                      className="h-8 w-8"
                                      onClick={() => recordHazardFeedback(photoIndex, violationIndex, false)}
                                      data-testid={`button-thumbsdown-${photoIndex}-${violationIndex}`}
                                    >
                                      <ThumbsDown className="h-4 w-4 text-red-600" />
                                    </Button>
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                  
                  {/* Custom Violations */}
                  {photo.customViolations.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-sm font-medium">Custom Observations:</p>
                      {photo.customViolations.map((custom, customIndex) => (
                        <div key={customIndex} className="flex items-center gap-2 p-2 bg-muted rounded-lg">
                          <p className="flex-1 text-sm">{custom}</p>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-6 w-6"
                            onClick={() => removeCustomViolation(photoIndex, customIndex)}
                            data-testid={`button-remove-custom-${photoIndex}-${customIndex}`}
                          >
                            <X className="h-4 w-4" />
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                  
                  {/* Add Custom Violation */}
                  <div className="flex gap-2">
                    <Input
                      placeholder="Add custom observation..."
                      onKeyPress={(e) => {
                        if (e.key === 'Enter') {
                          addCustomViolation(photoIndex, e.currentTarget.value);
                          e.currentTarget.value = '';
                        }
                      }}
                      data-testid={`input-custom-${photoIndex}`}
                    />
                    <Button
                      size="icon"
                      onClick={(e) => {
                        const input = e.currentTarget.previousElementSibling as HTMLInputElement;
                        if (input) {
                          addCustomViolation(photoIndex, input.value);
                          input.value = '';
                        }
                      }}
                      data-testid={`button-add-custom-${photoIndex}`}
                    >
                      <Plus className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        ) : currentPage === 2 ? (
          /* PAGE 3: CONTACTS */
          <Card>
            <CardHeader>
              <CardTitle>Add Contacts to Report</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Contact Autocomplete */}
              {contacts.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  <p>No contacts available for this project.</p>
                  <p className="text-sm mt-2">Contacts can be added from the desktop version.</p>
                </div>
              ) : (
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      role="combobox"
                      className="w-full justify-between"
                      data-testid="button-add-contact"
                    >
                      <span className="text-muted-foreground">Typ om een contact toe te voegen...</span>
                      <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-[calc(100vw-2rem)] p-0" align="start">
                    <Command>
                      <CommandInput placeholder="Zoek op naam, functie of email..." />
                      <CommandList>
                        <CommandEmpty>Geen contacten gevonden.</CommandEmpty>
                        <CommandGroup>
                          {contacts
                            .filter(contact => !selectedContactIds.includes(contact.id))
                            .map((contact) => (
                              <CommandItem
                                key={contact.id}
                                value={`${contact.name} ${contact.role} ${contact.email || ''} ${contact.phone || ''}`}
                                onSelect={() => {
                                  setSelectedContactIds(prev => [...prev, contact.id]);
                                }}
                                data-testid={`contact-item-${contact.id}`}
                              >
                                <div className="flex-1">
                                  <p className="font-medium">{contact.name}</p>
                                  <p className="text-sm text-muted-foreground">{contact.role}</p>
                                  {contact.email && (
                                    <p className="text-xs text-muted-foreground">{contact.email}</p>
                                  )}
                                </div>
                              </CommandItem>
                            ))}
                        </CommandGroup>
                      </CommandList>
                    </Command>
                  </PopoverContent>
                </Popover>
              )}

              {/* Selected Contacts */}
              {selectedContactIds.length > 0 && (
                <div className="space-y-2">
                  <p className="text-sm font-medium">Geselecteerde contacten ({selectedContactIds.length})</p>
                  {selectedContactIds.map(contactId => {
                    const contact = contacts.find(c => c.id === contactId);
                    if (!contact) return null;
                    return (
                      <div
                        key={contact.id}
                        className="p-3 border rounded-lg bg-muted/50"
                        data-testid={`selected-contact-${contact.id}`}
                      >
                        <div className="flex items-start gap-3">
                          <div className="flex-1">
                            <p className="font-medium">{contact.name}</p>
                            <p className="text-sm text-muted-foreground">{contact.role}</p>
                            {contact.email && (
                              <p className="text-xs text-muted-foreground mt-1">{contact.email}</p>
                            )}
                          </div>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8"
                            onClick={() => {
                              setSelectedContactIds(prev => prev.filter(id => id !== contact.id));
                            }}
                            data-testid={`button-remove-contact-${contact.id}`}
                          >
                            <X className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        ) : (
          /* PAGE 4: SUMMARY */
          <Card>
            <CardHeader>
              <CardTitle>Survey Summary</CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Overview Section */}
              <div>
                <h3 className="font-semibold mb-2">Overview Photos</h3>
                <div className="grid grid-cols-2 gap-2">
                  {overview.globalPhoto && (
                    <div>
                      <p className="text-xs text-muted-foreground mb-1">Global Site</p>
                      <img src={overview.globalPhoto.url} alt="Global" className="w-full rounded-lg" />
                    </div>
                  )}
                  {overview.contractorPhoto && (
                    <div>
                      <p className="text-xs text-muted-foreground mb-1">Contractor</p>
                      <img src={overview.contractorPhoto.url} alt="Contractor" className="w-full rounded-lg" />
                    </div>
                  )}
                </div>
                {overview.aiIntroText && (
                  <div className="mt-3 space-y-2">
                    <p className="text-xs font-medium text-muted-foreground">Introduction</p>
                    <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-950/20 border text-sm space-y-2">
                      {(aiLanguage === 'nl' || aiLanguage === 'both') && (
                        <p className="leading-relaxed">🇳🇱 {overview.aiIntroText.nl}</p>
                      )}
                      {(aiLanguage === 'fr' || aiLanguage === 'both') && (
                        <p className="leading-relaxed">🇫🇷 {overview.aiIntroText.fr}</p>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Site Photos Summary */}
              <div>
                <h3 className="font-semibold mb-2">Site Photos ({sitePhotos.length})</h3>
                <div className="space-y-4">
                  {sitePhotos.map((photo, photoIndex) => {
                    const selectedViolations = photo.aiViolations.filter((_, idx) => 
                      photo.selectedViolationIndices.includes(idx)
                    );
                    const positiveCount = selectedViolations.filter(v => v.isPositive).length;
                    const negativeCount = selectedViolations.filter(v => !v.isPositive).length;
                    const totalFindings = selectedViolations.length + photo.customViolations.length;
                    
                    return (
                      <div key={photo.id} className="border rounded-lg p-3">
                        <div className="flex items-start gap-3">
                          <img src={photo.url} alt={`Site ${photoIndex + 1}`} className="w-20 h-20 rounded object-cover" />
                          <div className="flex-1">
                            <p className="font-medium text-sm mb-1">Photo {photoIndex + 1}</p>
                            {totalFindings > 0 ? (
                              <div className="space-y-1 text-xs text-muted-foreground">
                                {positiveCount > 0 && (
                                  <p className="text-green-600 dark:text-green-400">
                                    ✓ {positiveCount} good practice{positiveCount !== 1 ? 's' : ''}
                                  </p>
                                )}
                                {negativeCount > 0 && (
                                  <p className="text-red-600 dark:text-red-400">
                                    ✗ {negativeCount} issue{negativeCount !== 1 ? 's' : ''}
                                  </p>
                                )}
                                {photo.customViolations.length > 0 && (
                                  <p>📝 {photo.customViolations.length} custom note{photo.customViolations.length !== 1 ? 's' : ''}</p>
                                )}
                              </div>
                            ) : (
                              <p className="text-xs text-muted-foreground">No findings</p>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Overall Statistics */}
              <div className="p-4 rounded-lg bg-muted">
                <h3 className="font-semibold mb-3">Overall Statistics</h3>
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <p className="text-muted-foreground">Total Photos</p>
                    <p className="text-2xl font-bold">{sitePhotos.length + 2}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">AI Findings</p>
                    <p className="text-2xl font-bold">
                      {sitePhotos.reduce((sum, photo) => 
                        sum + photo.selectedViolationIndices.length, 0
                      )}
                    </p>
                  </div>
                  <div>
                    <p className="text-green-600 dark:text-green-400">Good Practices</p>
                    <p className="text-2xl font-bold text-green-600 dark:text-green-400">
                      {sitePhotos.reduce((sum, photo) => 
                        sum + photo.aiViolations.filter((v, idx) => 
                          photo.selectedViolationIndices.includes(idx) && v.isPositive
                        ).length, 0
                      )}
                    </p>
                  </div>
                  <div>
                    <p className="text-red-600 dark:text-red-400">Issues Found</p>
                    <p className="text-2xl font-bold text-red-600 dark:text-red-400">
                      {sitePhotos.reduce((sum, photo) => 
                        sum + photo.aiViolations.filter((v, idx) => 
                          photo.selectedViolationIndices.includes(idx) && !v.isPositive
                        ).length, 0
                      )}
                    </p>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Navigation Footer */}
      <div className="fixed bottom-0 left-0 right-0 bg-background border-t p-4">
        <div className="flex gap-2">
          {currentPage > 0 && (
            <Button variant="outline" onClick={() => setCurrentPage(currentPage - 1)} data-testid="button-back">
              <ChevronLeft className="h-4 w-4 mr-2" />
              Back
            </Button>
          )}
          {currentPage === 0 && overview.globalPhoto && overview.contractorPhoto && (
            <Button onClick={() => setCurrentPage(1)} className="flex-1" data-testid="button-next-page1">
              Next: Site Photos
              <ChevronRight className="h-4 w-4 ml-2" />
            </Button>
          )}
          {currentPage === 1 && sitePhotos.length > 0 && (
            <Button onClick={() => setCurrentPage(2)} className="flex-1" data-testid="button-next-page2">
              Next: Contacts
              <ChevronRight className="h-4 w-4 ml-2" />
            </Button>
          )}
          {currentPage === 2 && (
            <Button onClick={() => setCurrentPage(3)} className="flex-1" data-testid="button-next-page3">
              Review Summary
              <ChevronRight className="h-4 w-4 ml-2" />
            </Button>
          )}
          {currentPage === 3 && (
            <Button onClick={handleSubmitSurvey} className="flex-1" data-testid="button-submit-survey">
              <Check className="h-4 w-4 mr-2" />
              Submit Survey
            </Button>
          )}
        </div>
      </div>

      {/* Camera Modal */}
      {showCamera && (
        <div className="fixed inset-0 z-50 bg-black flex flex-col">
          <video
            ref={videoRef}
            className="absolute inset-0 w-full h-full object-cover"
            playsInline
            autoPlay
            muted
          />
          {/* Photo Counter (for site photos only) */}
          {cameraTarget === 'site' && (
            <div className="absolute top-4 right-4 bg-black/70 text-white px-4 py-2 rounded-lg text-lg font-semibold shadow-lg">
              {sitePhotos.length} / 10
            </div>
          )}
          <div className="absolute bottom-0 left-0 right-0 pb-8 pt-12 px-6 bg-gradient-to-t from-black via-black/60 to-transparent landscape:top-0 landscape:right-0 landscape:bottom-0 landscape:left-auto landscape:pb-6 landscape:pt-6 landscape:px-8 landscape:pr-12 landscape:bg-gradient-to-l">
            <div className="flex items-center justify-center gap-6 landscape:flex-col">
              <Button 
                size="lg" 
                variant="destructive" 
                onClick={stopCamera} 
                className="w-16 h-16 rounded-full shadow-lg"
                data-testid="button-camera-close"
              >
                <X className="h-6 w-6" />
              </Button>
              <Button 
                size="lg" 
                onClick={capturePhoto} 
                className="w-20 h-20 rounded-full bg-white hover:bg-gray-200 shadow-lg"
                data-testid="button-camera-capture"
              >
                <div className="w-16 h-16 rounded-full border-4 border-black" />
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Hidden canvas for photo capture */}
      <canvas ref={canvasRef} className="hidden" />
      
      {/* Hidden file input for gallery */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={handleFileSelect}
      />
    </div>
  );
}
