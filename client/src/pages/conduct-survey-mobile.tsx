import { useState, useRef, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { Camera, Check, X, Loader2, AlertCircle, ChevronRight, Save, WifiOff, Wifi, ThumbsUp, ThumbsDown, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import type { SurveyTemplate, TemplateSubject, TemplateSubsection, TemplateText } from "@shared/schema";
import { 
  saveSurveyDraft, 
  getSurveyDraft, 
  getAllSurveyDrafts,
  deleteSurveyDraft,
  savePhoto,
  getPhotosForSurvey,
  getUnsyncedSurveys,
  markSurveyAsSynced,
  type OfflineSurvey 
} from "@/lib/offline-storage";

type Project = {
  id: string;
  name: string;
  clientId: string;
  client?: { templateId?: string };
};

interface SubsectionData {
  id: string;
  name: string;
  weight: number;
  texts: TemplateText[];
}

interface AIViolation {
  category: string;
  description: string;
  severity: "low" | "medium" | "high" | "critical";
  confidence: number;
  suggestedText?: string;
}

interface AIAnalysisResult {
  violations: AIViolation[];
  summary: string;
  hasViolations: boolean;
}

interface SubsectionResponse {
  subsectionId: string;
  photoUrl: string | null;
  photoBlob: Blob | null;
  aiSuggestions: AIViolation[];
  selectedAiSuggestionIndices: number[];
  customViolations: string[];
  selectedTextIds: string[];
  notes: string;
  status: string;
}

export default function ConductSurveyMobile() {
  const { toast } = useToast();
  const [location, navigate] = useLocation();
  const [selectedProject, setSelectedProject] = useState<string>("");
  const [selectedTemplate, setSelectedTemplate] = useState<string>("");
  const [currentSubsectionIndex, setCurrentSubsectionIndex] = useState(0);
  const [subsections, setSubsections] = useState<SubsectionData[]>([]);
  const [loadingSubsections, setLoadingSubsections] = useState(false);
  const [responses, setResponses] = useState<Record<string, SubsectionResponse>>({});
  const [showCamera, setShowCamera] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [surveyDraftId, setSurveyDraftId] = useState<string | null>(null);
  const [aiFeedbackGiven, setAiFeedbackGiven] = useState<Record<string, boolean>>({});
  const [autoLoadingFromUrl, setAutoLoadingFromUrl] = useState(false);
  const [aiLanguage, setAiLanguage] = useState<'nl' | 'fr'>('nl'); // Dutch by default
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const { data: projects } = useQuery<Project[]>({
    queryKey: ["/api/projects"],
  });

  const { data: templates } = useQuery<SurveyTemplate[]>({
    queryKey: ["/api/templates"],
  });

  const { data: subjects } = useQuery<TemplateSubject[]>({
    queryKey: ["/api/templates", selectedTemplate, "subjects"],
    enabled: !!selectedTemplate,
  });

  // Auto-select project from URL query parameter
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const projectId = params.get('projectId');
    
    if (projectId && !selectedProject) {
      // Set loading flag when we detect URL parameter
      setAutoLoadingFromUrl(true);
      
      if (projects && projects.length > 0) {
        const project = projects.find(p => p.id === projectId);
        if (project) {
          setSelectedProject(projectId);
          toast({
            title: "Loading Survey",
            description: `Preparing survey for: ${project.name}`,
          });
        } else {
          // Project not found - stop auto-loading
          setAutoLoadingFromUrl(false);
          toast({
            title: "Project Not Found",
            description: "The requested project could not be found.",
            variant: "destructive",
          });
        }
      }
    }
  }, [projects, selectedProject, toast]);

  // Auto-select template when project changes
  useEffect(() => {
    if (selectedProject) {
      const project = projects?.find(p => p.id === selectedProject);
      if (project?.client?.templateId) {
        setSelectedTemplate(project.client.templateId);
      }
    }
  }, [selectedProject, projects]);

  // Load all subsections when template is selected
  useEffect(() => {
    async function loadSubsections() {
      if (!selectedTemplate || !subjects) return;
      
      setLoadingSubsections(true);
      // Clear auto-loading flag once we start loading subsections
      setAutoLoadingFromUrl(false);
      
      try {
        const allSubsections: SubsectionData[] = [];
        
        for (const subject of subjects) {
          const subsectionsRes = await fetch(`/api/subjects/${subject.id}/subsections`);
          
          if (!subsectionsRes.ok) {
            throw new Error(`Failed to fetch subsections: ${subsectionsRes.status}`);
          }
          
          const subjectSubsections = await subsectionsRes.json();
          
          for (const subsection of subjectSubsections) {
            const textsRes = await fetch(`/api/subsections/${subsection.id}/texts`);
            
            if (!textsRes.ok) {
              throw new Error(`Failed to fetch texts: ${textsRes.status}`);
            }
            
            const texts = await textsRes.json();
            
            allSubsections.push({
              id: subsection.id,
              name: subsection.name,
              weight: subsection.weight,
              texts: texts,
            });
          }
        }
        
        setSubsections(allSubsections);
        console.log(`[MOBILE] Loaded ${allSubsections.length} subsections`);
      } catch (error) {
        console.error("Error loading subsections:", error);
        toast({
          title: "Loading Error",
          description: "Failed to load survey template. Please try again.",
          variant: "destructive",
        });
      } finally {
        setLoadingSubsections(false);
      }
    }
    
    loadSubsections();
  }, [selectedTemplate, subjects, toast]);

  // Online/offline detection with background sync
  useEffect(() => {
    async function syncUnsyncedSurveys() {
      const unsynced = await getUnsyncedSurveys();
      
      if (unsynced.length === 0) return;
      
      console.log(`[SYNC] Found ${unsynced.length} unsynced surveys`);
      toast({
        title: "Syncing Surveys",
        description: `Uploading ${unsynced.length} offline survey(s)...`,
      });
      
      let successCount = 0;
      let failCount = 0;
      
      for (const draft of unsynced) {
        try {
          console.log('[SYNC] Submitting survey:', draft.id);
          
          // Create survey
          const surveyRes = await apiRequest("POST", "/api/surveys", {
            projectId: draft.projectId,
            templateId: draft.templateId,
            status: "completed",
            conductedBy: "Mobile User", // TODO: Get from auth
            aiLanguage: draft.aiLanguage || 'nl', // Use stored language preference or default to Dutch
          });
          
          const survey = await surveyRes.json();
          console.log('[SYNC] Created survey:', survey.id);
          
          // Get photos from IndexedDB for this draft
          const draftPhotos = await getPhotosForSurvey(draft.id);
          console.log(`[SYNC] Found ${draftPhotos.length} photos for survey`);
          
          // Upload subsection responses
          for (const subsection of draft.subsections) {
            let photoUrls: string[] = [];
            
            // Find photos for this subsection
            const subsectionPhotos = draftPhotos.filter(p => p.subsectionId === subsection.subsectionId);
            
            // Upload each photo
            for (const photo of subsectionPhotos) {
              try {
                // Convert data URL back to blob
                const response = await fetch(photo.dataUrl);
                const blob = await response.blob();
                
                const formData = new FormData();
                formData.append("file", blob, `${subsection.subsectionId}-${Date.now()}.jpg`);
                
                const uploadRes = await fetch("/api/upload", {
                  method: "POST",
                  body: formData,
                });
                
                if (uploadRes.ok) {
                  const uploadResult = await uploadRes.json();
                  photoUrls.push(uploadResult.url);
                  console.log('[SYNC] Uploaded photo:', uploadResult.url);
                }
              } catch (photoError) {
                console.error('[SYNC] Failed to upload photo:', photoError);
              }
            }
            
            // Create subsection response (backward compatible with old drafts)
            const subsectionData = subsection as any;
            await apiRequest("POST", `/api/surveys/${survey.id}/subsection-responses`, {
              subsectionId: subsection.subsectionId,
              selectedTextIds: subsection.selectedTexts,
              notes: subsection.notes,
              photoUrls,
              status: "neutral",
              // New fields (with defaults for backward compatibility)
              aiSuggestions: subsectionData.aiSuggestions || undefined,
              customViolations: subsectionData.customViolations || undefined,
            });
          }
          
          // Mark as synced and delete
          await deleteSurveyDraft(draft.id);
          console.log('[SYNC] Successfully synced and deleted:', draft.id);
          
          successCount++;
        } catch (error) {
          console.error('[SYNC] Failed to sync survey:', draft.id, error);
          failCount++;
        }
      }
      
      if (successCount > 0) {
        toast({
          title: "Sync Complete",
          description: `Successfully uploaded ${successCount} survey(s)${failCount > 0 ? `, ${failCount} failed` : ''}`,
        });
        
        // Invalidate surveys cache to show new surveys
        queryClient.invalidateQueries({ queryKey: ["/api/surveys"] });
      } else if (failCount > 0) {
        toast({
          title: "Sync Failed",
          description: `Failed to upload ${failCount} survey(s). Will retry when online.`,
          variant: "destructive",
        });
      }
    }
    
    function handleOnline() {
      setIsOnline(true);
      console.log('[OFFLINE] Back online');
      toast({
        title: "Connection Restored",
        description: "You're back online",
      });
      
      // Trigger background sync when coming back online
      syncUnsyncedSurveys();
    }
    
    function handleOffline() {
      setIsOnline(false);
      console.log('[OFFLINE] Went offline');
      toast({
        title: "Offline Mode",
        description: "Working offline - changes saved locally",
      });
    }
    
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    
    // Sync on mount if already online
    if (navigator.onLine) {
      console.log('[OFFLINE] Already online, checking for unsynced surveys');
      syncUnsyncedSurveys();
    }
    
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [toast]);

  // Find and set draft ID when project/template selected
  useEffect(() => {
    async function findOrCreateDraft() {
      if (!selectedProject || !selectedTemplate || surveyDraftId) return;
      
      // Check for existing draft
      const allDrafts = await getAllSurveyDrafts();
      const existingDraft = allDrafts.find(d => d.projectId === selectedProject && d.templateId === selectedTemplate && !d.synced);
      
      if (existingDraft) {
        console.log('[OFFLINE] Found existing draft:', existingDraft.id);
        setSurveyDraftId(existingDraft.id);
      } else {
        // No existing draft, create new one
        const stableDraftId = `draft-${selectedProject}-${Date.now()}`;
        setSurveyDraftId(stableDraftId);
        console.log('[OFFLINE] Generated new draft ID:', stableDraftId);
      }
    }
    
    findOrCreateDraft();
  }, [selectedProject, selectedTemplate, surveyDraftId]);

  // Restore responses from draft when both subsections and draft ID are ready
  useEffect(() => {
    async function restoreResponses() {
      if (!surveyDraftId || subsections.length === 0 || Object.keys(responses).length > 0) return;
      
      const draft = await getSurveyDraft(surveyDraftId);
      if (!draft || draft.subsections.length === 0) return;
      
      console.log('[OFFLINE] Restoring responses from draft:', surveyDraftId);
      
      const restoredResponses: Record<string, SubsectionResponse> = {};
      const draftPhotos = await getPhotosForSurvey(surveyDraftId);
      
      for (const subsection of draft.subsections) {
        // Find photos for this subsection
        const subsectionPhotos = draftPhotos.filter(p => p.subsectionId === subsection.subsectionId);
        const photoDataUrl = subsectionPhotos[0]?.dataUrl || null;
        
        // Convert data URL back to blob for submission
        let photoBlob: Blob | null = null;
        if (photoDataUrl) {
          try {
            const response = await fetch(photoDataUrl);
            photoBlob = await response.blob();
          } catch (error) {
            console.error('[OFFLINE] Failed to convert photo data URL to blob:', error);
          }
        }
        
        restoredResponses[subsection.subsectionId] = {
          subsectionId: subsection.subsectionId,
          photoUrl: photoDataUrl,
          photoBlob,
          aiSuggestions: [],
          selectedAiSuggestionIndices: [],
          customViolations: [],
          selectedTextIds: subsection.selectedTexts,
          notes: subsection.notes,
          status: "neutral",
        };
      }
      
      setResponses(restoredResponses);
      
      // Restore subsection index
      if (draft.currentSubsectionIndex !== undefined) {
        setCurrentSubsectionIndex(draft.currentSubsectionIndex);
        console.log(`[OFFLINE] Restored subsection index: ${draft.currentSubsectionIndex}`);
      }
      
      console.log(`[OFFLINE] Restored ${Object.keys(restoredResponses).length} responses`);
      
      toast({
        title: "Draft Restored",
        description: "Resuming your in-progress survey",
      });
    }
    
    restoreResponses();
  }, [surveyDraftId, subsections, responses, toast]);

  // Auto-save draft to IndexedDB (throttled)
  useEffect(() => {
    if (!selectedProject || !selectedTemplate || !surveyDraftId || subsections.length === 0) return;
    
    const timeoutId = setTimeout(async () => {
      const draft: OfflineSurvey = {
        id: surveyDraftId,
        projectId: selectedProject,
        templateId: selectedTemplate,
        aiLanguage: aiLanguage,
        currentSubsectionIndex,
        subsections: subsections.map(sub => {
          const response = responses[sub.id];
          // Prepare AI suggestions with selection metadata
          const aiSuggestionsWithSelection = response?.aiSuggestions?.map((violation, idx) => ({
            text: violation.suggestedText || violation.description,
            selected: response.selectedAiSuggestionIndices.includes(idx),
          })) || [];
          
          return {
            subsectionId: sub.id,
            photos: response?.photoUrl ? [response.photoUrl] : [],
            selectedTexts: response?.selectedTextIds || [],
            selectedAiSuggestionIndices: response?.selectedAiSuggestionIndices || [],
            aiSuggestions: aiSuggestionsWithSelection,
            customViolations: response?.customViolations || [],
            notes: response?.notes || "",
          };
        }),
        timestamp: Date.now(),
        synced: false,
      };
      
      await saveSurveyDraft(draft);
      console.log('[OFFLINE] Auto-saved draft:', surveyDraftId);
    }, 1000); // Throttle to 1 second
    
    return () => clearTimeout(timeoutId);
  }, [selectedProject, selectedTemplate, subsections, responses, surveyDraftId, currentSubsectionIndex, aiLanguage]);

  const currentSubsection = subsections[currentSubsectionIndex];
  const currentResponse = currentSubsection ? responses[currentSubsection.id] : null;

  // Start camera
  async function startCamera() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment", width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: false,
      });
      
      // Store stream first
      streamRef.current = stream;
      
      // Show camera UI (this will mount the video element)
      setShowCamera(true);
      
      // The video element will be mounted after showCamera becomes true
      // The useEffect below will attach the stream to the video
    } catch (error: any) {
      console.error("Camera error:", error);
      let description = "Unable to access camera. Please check permissions.";
      
      if (error.name === "NotAllowedError") {
        description = "Camera permission denied. Please allow camera access in your browser settings.";
      } else if (error.name === "NotFoundError") {
        description = "No camera found on this device.";
      } else if (error.name === "NotReadableError") {
        description = "Camera is already in use by another application.";
      } else if (error.name === "OverconstrainedError") {
        description = "Camera doesn't support the requested settings.";
      }
      
      toast({
        title: "Camera Error",
        description,
        variant: "destructive",
      });
    }
  }
  
  // Attach stream to video element when it mounts
  useEffect(() => {
    if (showCamera && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      
      // Explicitly play the video (required for some mobile browsers)
      videoRef.current.play().catch(playError => {
        console.error("Video play error:", playError);
      });
    }
  }, [showCamera]);

  // Stop camera
  function stopCamera() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    setShowCamera(false);
  }

  // Capture photo and analyze
  async function capturePhoto() {
    if (!videoRef.current || !canvasRef.current || !currentSubsection) return;
    
    const video = videoRef.current;
    const canvas = canvasRef.current;
    
    // Check if video has loaded and has dimensions
    if (video.videoWidth === 0 || video.videoHeight === 0) {
      toast({
        title: "Camera Not Ready",
        description: "Please wait for the camera to fully load.",
        variant: "destructive",
      });
      return;
    }
    
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    
    ctx.drawImage(video, 0, 0);
    
    // Convert to blob
    canvas.toBlob(async (blob) => {
      if (!blob) return;
      
      // Stop camera immediately
      stopCamera();
      
      // Import compression utility dynamically
      const { compressImage, formatFileSize } = await import("@/lib/image-compression");
      
      try {
        // Compress image for faster upload (800x600, 70% quality)
        const originalSize = blob.size;
        const compressedBlob = await compressImage(blob, 800, 600, 0.7);
        const compressedSize = compressedBlob.size;
        
        console.log(`[COMPRESSION] Original: ${formatFileSize(originalSize)} → Compressed: ${formatFileSize(compressedSize)} (${Math.round((1 - compressedSize / originalSize) * 100)}% reduction)`);
        
        // Create preview URL from compressed image
        const photoUrl = URL.createObjectURL(compressedBlob);
        
        // Save photo immediately (non-blocking UI)
        setResponses(prev => ({
          ...prev,
          [currentSubsection.id]: {
            subsectionId: currentSubsection.id,
            photoUrl,
            photoBlob: compressedBlob,
            aiSuggestions: [],
            selectedAiSuggestionIndices: [],
            customViolations: [],
            selectedTextIds: prev[currentSubsection.id]?.selectedTextIds || [],
            notes: prev[currentSubsection.id]?.notes || "",
            status: "neutral",
          },
        }));
        
        // Start AI analysis in background (non-blocking)
        setAnalyzing(true);
        
        // Convert compressed image to base64
        const reader = new FileReader();
        
        reader.onerror = () => {
          console.error('FileReader error');
          toast({
            title: "Photo Processing Error",
            description: "Failed to process photo. Please try again.",
            variant: "destructive",
          });
          setAnalyzing(false);
        };
        
        reader.onloadend = async () => {
          const base64 = (reader.result as string).split(",")[1];
          const dataUrl = reader.result as string;
          
          // Save photo to IndexedDB for offline access
          if (surveyDraftId) {
            try {
              await savePhoto({
                id: `photo-${currentSubsection.id}-${Date.now()}`,
                surveyId: surveyDraftId,
                subsectionId: currentSubsection.id,
                dataUrl,
                timestamp: Date.now(),
              });
              console.log('[OFFLINE] Saved photo to IndexedDB');
            } catch (error) {
              console.error('[OFFLINE] Failed to save photo to IndexedDB:', error);
            }
          }
          
          // AI Analysis (background - doesn't block UI)
          try {
            const response = await apiRequest("POST", "/api/ai/analyze-photo", {
              imageBase64: base64,
              subsectionName: currentSubsection.name,
              language: aiLanguage,
            });
            
            const aiResult: AIAnalysisResult = await response.json();
            
            // Update with AI results
            setResponses(prev => ({
              ...prev,
              [currentSubsection.id]: {
                ...prev[currentSubsection.id],
                aiSuggestions: aiResult.violations,
                selectedAiSuggestionIndices: [],
                notes: prev[currentSubsection.id]?.notes || aiResult.summary,
                status: aiResult.hasViolations ? "warning" : "neutral",
              },
            }));
            
            toast({
              title: "AI Analysis Complete",
              description: aiResult.hasViolations 
                ? `Found ${aiResult.violations.length} potential issue(s)` 
                : "No violations detected",
            });
          } catch (error) {
            console.error("AI analysis error:", error);
            toast({
              title: "AI Analysis Failed",
              description: "Photo saved. You can continue without AI suggestions.",
              variant: "destructive",
            });
          } finally {
            setAnalyzing(false);
          }
        };
      } catch (error) {
        console.error("Compression error:", error);
        toast({
          title: "Photo Error",
          description: "Failed to process photo. Please try again.",
          variant: "destructive",
        });
        setAnalyzing(false);
      }
    }, "image/jpeg", 0.9);
  }

  // Toggle text selection
  function toggleText(textId: string) {
    if (!currentSubsection) return;
    
    setResponses(prev => {
      const current = prev[currentSubsection.id] || {
        subsectionId: currentSubsection.id,
        photoUrl: null,
        photoBlob: null,
        aiSuggestions: [],
        selectedAiSuggestionIndices: [],
        customViolations: [],
        selectedTextIds: [],
        notes: "",
        status: "neutral",
      };
      
      const isSelected = current.selectedTextIds.includes(textId);
      
      return {
        ...prev,
        [currentSubsection.id]: {
          ...current,
          selectedTextIds: isSelected
            ? current.selectedTextIds.filter(id => id !== textId)
            : [...current.selectedTextIds, textId],
        },
      };
    });
  }
  
  // Toggle AI suggestion selection
  function toggleAiSuggestion(index: number) {
    if (!currentSubsection) return;
    
    setResponses(prev => {
      const current = prev[currentSubsection.id] || {
        subsectionId: currentSubsection.id,
        photoUrl: null,
        photoBlob: null,
        aiSuggestions: [],
        selectedAiSuggestionIndices: [],
        customViolations: [],
        selectedTextIds: [],
        notes: "",
        status: "neutral",
      };
      
      const isSelected = current.selectedAiSuggestionIndices.includes(index);
      
      return {
        ...prev,
        [currentSubsection.id]: {
          ...current,
          selectedAiSuggestionIndices: isSelected
            ? current.selectedAiSuggestionIndices.filter(i => i !== index)
            : [...current.selectedAiSuggestionIndices, index],
        },
      };
    });
  }
  
  // Add custom violation text
  function addCustomViolation(text: string) {
    if (!currentSubsection || !text.trim()) return;
    
    setResponses(prev => {
      const current = prev[currentSubsection.id] || {
        subsectionId: currentSubsection.id,
        photoUrl: null,
        photoBlob: null,
        aiSuggestions: [],
        selectedAiSuggestionIndices: [],
        customViolations: [],
        selectedTextIds: [],
        notes: "",
        status: "neutral",
      };
      
      return {
        ...prev,
        [currentSubsection.id]: {
          ...current,
          customViolations: [...current.customViolations, text.trim()],
        },
      };
    });
  }
  
  // Remove custom violation
  function removeCustomViolation(index: number) {
    if (!currentSubsection) return;
    
    setResponses(prev => {
      const current = prev[currentSubsection.id];
      if (!current) return prev;
      
      return {
        ...prev,
        [currentSubsection.id]: {
          ...current,
          customViolations: current.customViolations.filter((_, i) => i !== index),
        },
      };
    });
  }

  // Update notes
  function updateNotes(notes: string) {
    if (!currentSubsection) return;
    
    setResponses(prev => ({
      ...prev,
      [currentSubsection.id]: {
        ...(prev[currentSubsection.id] || {
          subsectionId: currentSubsection.id,
          photoUrl: null,
          photoBlob: null,
          aiSuggestions: [],
          selectedAiSuggestionIndices: [],
          customViolations: [],
          selectedTextIds: [],
          notes: "",
          status: "neutral",
        }),
        notes,
      },
    }));
  }

  // Submit AI feedback for training
  async function submitAiFeedback(feedbackType: 'confirmation' | 'correction' | 'rejection') {
    if (!currentSubsection || !currentResponse || !selectedTemplate) return;
    
    // Don't submit if already submitted for this subsection
    if (aiFeedbackGiven[currentSubsection.id]) {
      toast({
        title: "Feedback Already Submitted",
        description: "You've already provided feedback for this section",
      });
      return;
    }
    
    try {
      // Create detailed feedback about which AI suggestions were accepted
      const aiPredictionWithSelection = currentResponse.aiSuggestions.map((violation, idx) => ({
        ...violation,
        wasSelected: currentResponse.selectedAiSuggestionIndices.includes(idx),
      }));
      
      await apiRequest("POST", "/api/ai-feedback", {
        subsectionId: currentSubsection.id,
        templateId: selectedTemplate,
        photoUrl: currentResponse.photoUrl || "",
        aiPrediction: aiPredictionWithSelection,
        userCorrection: [
          ...currentResponse.selectedTextIds, // Template text IDs
          ...currentResponse.customViolations, // Custom violation text
        ],
        feedbackType,
        notes: `User ${feedbackType} for AI suggestions. Selected ${currentResponse.selectedAiSuggestionIndices.length}/${currentResponse.aiSuggestions.length} AI suggestions, added ${currentResponse.customViolations.length} custom violations`,
      });
      
      // Mark as feedback given for this subsection
      setAiFeedbackGiven(prev => ({ ...prev, [currentSubsection.id]: true }));
      
      toast({
        title: "Feedback Submitted",
        description: "Thank you! This helps improve AI accuracy",
      });
    } catch (error) {
      console.error("Failed to submit AI feedback:", error);
      // Silently fail - feedback is optional
    }
  }

  // Navigate subsections
  function goToNext() {
    if (currentSubsectionIndex < subsections.length - 1) {
      setCurrentSubsectionIndex(prev => prev + 1);
    } else {
      // All done - submit survey
      submitSurvey();
    }
  }

  function goToPrevious() {
    if (currentSubsectionIndex > 0) {
      setCurrentSubsectionIndex(prev => prev - 1);
    }
  }

  // Submit survey
  async function submitSurvey() {
    if (!selectedProject || !selectedTemplate) return;
    
    try {
      // Create survey
      const surveyRes = await apiRequest("POST", "/api/surveys", {
        projectId: selectedProject,
        templateId: selectedTemplate,
        status: "completed",
        conductedBy: "Mobile User", // TODO: Get from auth
        aiLanguage: aiLanguage, // Store selected language preference
      });
      
      const survey = await surveyRes.json();
      
      // Upload photos and create responses
      for (const response of Object.values(responses)) {
        let photoUrls: string[] = [];
        
        if (response.photoBlob) {
          const formData = new FormData();
          formData.append("file", response.photoBlob, `${response.subsectionId}-${Date.now()}.jpg`);
          
          const uploadRes = await fetch("/api/upload", {
            method: "POST",
            body: formData,
          });
          
          const uploadResult = await uploadRes.json();
          photoUrls = [uploadResult.url];
        }
        
        // Prepare AI suggestions (only selected ones) for storage
        const selectedAiSuggestions = response.selectedAiSuggestionIndices
          .map(idx => response.aiSuggestions[idx])
          .filter(Boolean)
          .map(violation => ({
            text: violation.suggestedText || violation.description,
            selected: true
          }));
        
        await apiRequest("POST", `/api/surveys/${survey.id}/subsection-responses`, {
          subsectionId: response.subsectionId,
          selectedTextIds: response.selectedTextIds,
          notes: response.notes,
          photoUrls,
          status: response.status,
          aiSuggestions: selectedAiSuggestions.length > 0 ? selectedAiSuggestions : undefined,
          customViolations: response.customViolations.length > 0 ? response.customViolations : undefined,
        });
      }
      
      toast({
        title: "Survey Submitted",
        description: "Safety inspection completed successfully",
      });
      
      // Delete draft and photos from IndexedDB after successful submission
      if (surveyDraftId) {
        try {
          await deleteSurveyDraft(surveyDraftId);
          console.log('[OFFLINE] Deleted draft and photos after submission:', surveyDraftId);
        } catch (error) {
          console.error('[OFFLINE] Failed to delete draft:', error);
        }
      }
      
      queryClient.invalidateQueries({ queryKey: ["/api/surveys"] });
      navigate("/surveys");
    } catch (error) {
      console.error("Submit error:", error);
      toast({
        title: "Submission Error",
        description: "Failed to submit survey. Please try again.",
        variant: "destructive",
      });
    }
  }

  // Show loading screen if auto-loading from URL
  if (autoLoadingFromUrl && (!selectedProject || !selectedTemplate)) {
    return (
      <div className="min-h-screen bg-background p-4 flex items-center justify-center">
        <div className="text-center space-y-4">
          <Loader2 className="h-8 w-8 animate-spin mx-auto" />
          <p className="text-sm text-muted-foreground">Preparing survey...</p>
        </div>
      </div>
    );
  }

  // Show project selection screen only if user didn't come from URL parameter
  if (!selectedProject || !selectedTemplate) {
    return (
      <div className="min-h-screen bg-background p-4">
        <Card className="max-w-md mx-auto">
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Mobile Survey</CardTitle>
              <Badge variant={isOnline ? "default" : "secondary"} className="gap-1">
                {isOnline ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
                {isOnline ? "Online" : "Offline"}
              </Badge>
            </div>
            <CardDescription>Select a project to start inspection</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">Project</label>
              <Select value={selectedProject} onValueChange={setSelectedProject}>
                <SelectTrigger data-testid="select-project">
                  <SelectValue placeholder="Choose project..." />
                </SelectTrigger>
                <SelectContent>
                  {projects?.map((project) => (
                    <SelectItem key={project.id} value={project.id}>
                      {project.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            
            {selectedProject && !selectedTemplate && (
              <p className="text-sm text-destructive">
                <AlertCircle className="inline h-4 w-4 mr-1" />
                This project has no template assigned
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

  if (loadingSubsections || (selectedTemplate && subsections.length === 0 && !loadingSubsections)) {
    return (
      <div className="min-h-screen bg-background p-4 flex items-center justify-center">
        {loadingSubsections ? (
          <div className="text-center space-y-4">
            <Loader2 className="h-8 w-8 animate-spin mx-auto" />
            <p className="text-sm text-muted-foreground">Loading survey...</p>
          </div>
        ) : (
          <Card className="max-w-md">
            <CardContent className="pt-6">
              <p className="text-center text-muted-foreground">No survey sections found for this template.</p>
            </CardContent>
          </Card>
        )}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <div className="bg-card border-b px-4 py-3 sticky top-0 z-10">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <h1 className="font-semibold">Safety Inspection</h1>
            <Badge variant={isOnline ? "default" : "secondary"} className="gap-1">
              {isOnline ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
              {isOnline ? "Online" : "Offline"}
            </Badge>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex bg-muted rounded-md p-0.5">
              <button
                onClick={() => setAiLanguage('nl')}
                className={`px-2 py-1 text-xs font-medium rounded transition-colors ${
                  aiLanguage === 'nl'
                    ? 'bg-background shadow-sm'
                    : 'hover:bg-background/50'
                }`}
                data-testid="button-language-nl"
              >
                NL
              </button>
              <button
                onClick={() => setAiLanguage('fr')}
                className={`px-2 py-1 text-xs font-medium rounded transition-colors ${
                  aiLanguage === 'fr'
                    ? 'bg-background shadow-sm'
                    : 'hover:bg-background/50'
                }`}
                data-testid="button-language-fr"
              >
                FR
              </button>
            </div>
            <Badge variant="outline">
              {currentSubsectionIndex + 1} / {subsections.length}
            </Badge>
          </div>
        </div>
        <div className="h-1 bg-muted rounded-full overflow-hidden">
          <div
            className="h-full bg-primary transition-all"
            style={{ width: `${((currentSubsectionIndex + 1) / subsections.length) * 100}%` }}
          />
        </div>
      </div>

      {/* Camera View */}
      {showCamera && (
        <div className="fixed inset-0 bg-black z-50">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            className="w-full h-full object-cover"
          />
          <canvas ref={canvasRef} className="hidden" />
          <div className="fixed bottom-0 left-0 right-0 p-4 pb-8 flex gap-2 justify-center bg-gradient-to-t from-black via-black/80 to-transparent">
            <Button
              size="lg"
              variant="outline"
              onClick={stopCamera}
              data-testid="button-cancel-photo"
            >
              <X className="h-5 w-5 mr-2" />
              Cancel
            </Button>
            <Button
              size="lg"
              onClick={capturePhoto}
              data-testid="button-capture-photo"
            >
              <Camera className="h-5 w-5 mr-2" />
              Capture
            </Button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="p-4 space-y-4 pb-24">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">{currentSubsection.name}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Photo Section */}
            <div>
              {currentResponse?.photoUrl ? (
                <div className="space-y-2">
                  <img
                    src={currentResponse.photoUrl}
                    alt="Captured"
                    className="w-full rounded-lg"
                  />
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={startCamera}
                    className="w-full"
                    data-testid="button-retake-photo"
                  >
                    <Camera className="h-4 w-4 mr-2" />
                    Retake Photo
                  </Button>
                </div>
              ) : (
                <Button
                  size="lg"
                  onClick={startCamera}
                  className="w-full h-32"
                  data-testid="button-take-photo"
                >
                  <Camera className="h-8 w-8 mr-3" />
                  Take Photo
                </Button>
              )}
            </div>

            {/* AI Analysis Status */}
            {analyzing && (
              <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-800">
                <div className="flex items-center gap-3">
                  <Loader2 className="h-5 w-5 animate-spin text-blue-600 dark:text-blue-400 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-blue-900 dark:text-blue-100">AI Analyzing Photo...</p>
                    <p className="text-xs text-blue-700 dark:text-blue-300 mt-0.5">You can continue to next section while processing</p>
                  </div>
                </div>
              </div>
            )}

            {currentResponse?.aiSuggestions && currentResponse.aiSuggestions.length > 0 && (
              <div className="space-y-3">
                <p className="text-sm font-medium">AI Detected Issues (Select to Include):</p>
                {currentResponse.aiSuggestions.map((violation, idx) => {
                  const isSelected = currentResponse.selectedAiSuggestionIndices.includes(idx);
                  return (
                    <div
                      key={idx}
                      className={`p-4 rounded-lg border cursor-pointer transition-colors active:scale-[0.98] ${
                        isSelected ? 'bg-primary/10 border-primary' :
                        violation.severity === "critical" ? "bg-destructive/10 border-destructive" :
                        violation.severity === "high" ? "bg-orange-500/10 border-orange-500" :
                        violation.severity === "medium" ? "bg-yellow-500/10 border-yellow-500" :
                        "bg-blue-500/10 border-blue-500"
                      }`}
                      onClick={() => toggleAiSuggestion(idx)}
                      data-testid={`ai-suggestion-${idx}`}
                    >
                      <div className="flex items-start gap-4">
                        <Checkbox
                          checked={isSelected}
                          onCheckedChange={() => toggleAiSuggestion(idx)}
                          className="mt-1 h-5 w-5"
                          data-testid={`checkbox-ai-suggestion-${idx}`}
                        />
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-sm">{violation.category}</p>
                          <p className="text-xs text-muted-foreground mt-1">{violation.description}</p>
                          {violation.suggestedText && (
                            <p className="text-xs font-medium mt-2 text-primary">"{violation.suggestedText}"</p>
                          )}
                        </div>
                        <Badge variant="outline" className="text-xs shrink-0">
                          {Math.round(violation.confidence * 100)}%
                        </Badge>
                      </div>
                    </div>
                  );
                })}
                
                {/* AI Feedback - Help improve AI accuracy */}
                {!aiFeedbackGiven[currentSubsection.id] && (
                  <div className="pt-2 border-t">
                    <p className="text-xs text-muted-foreground mb-2">Was this AI analysis helpful?</p>
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => submitAiFeedback('confirmation')}
                        className="flex-1"
                        data-testid="button-ai-feedback-thumbs-up"
                      >
                        <ThumbsUp className="h-4 w-4 mr-1" />
                        Yes
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => submitAiFeedback('correction')}
                        className="flex-1"
                        data-testid="button-ai-feedback-correction"
                      >
                        Needs Review
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => submitAiFeedback('rejection')}
                        className="flex-1"
                        data-testid="button-ai-feedback-thumbs-down"
                      >
                        <ThumbsDown className="h-4 w-4 mr-1" />
                        No
                      </Button>
                    </div>
                  </div>
                )}
                
                {aiFeedbackGiven[currentSubsection.id] && (
                  <div className="pt-2 border-t">
                    <p className="text-xs text-muted-foreground flex items-center gap-1">
                      <Check className="h-3 w-3" />
                      Thank you for your feedback!
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* Violation Selection */}
            {currentSubsection.texts.length > 0 && (
              <div className="space-y-2">
                <p className="text-sm font-medium">Select Violations:</p>
                {currentSubsection.texts.map((text) => {
                  const isSelected = currentResponse?.selectedTextIds.includes(text.id) || false;
                  return (
                    <button
                      key={text.id}
                      onClick={() => toggleText(text.id)}
                      className={`w-full p-3 rounded-lg border text-left transition-colors ${
                        isSelected
                          ? "bg-primary/10 border-primary"
                          : "bg-card border-border hover-elevate"
                      }`}
                      data-testid={`button-toggle-text-${text.id}`}
                    >
                      <div className="flex items-start gap-2">
                        <div className={`mt-0.5 ${isSelected ? "text-primary" : "text-muted-foreground"}`}>
                          {isSelected ? <Check className="h-5 w-5" /> : <div className="h-5 w-5 rounded border-2" />}
                        </div>
                        <span className="flex-1 text-sm">{text.text}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Custom Violations */}
            <div className="space-y-2">
              <p className="text-sm font-medium">Custom Violations</p>
              {currentResponse?.customViolations && currentResponse.customViolations.length > 0 && (
                <div className="space-y-2">
                  {currentResponse.customViolations.map((customText, idx) => (
                    <div key={idx} className="flex items-start gap-2 p-2 bg-muted rounded-lg">
                      <Check className="h-4 w-4 text-primary mt-0.5" />
                      <span className="flex-1 text-sm">{customText}</span>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => removeCustomViolation(idx)}
                        className="h-6 w-6 p-0"
                        data-testid={`button-remove-custom-violation-${idx}`}
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
              <div className="flex gap-2">
                <Input
                  id="custom-violation-input"
                  placeholder="Add custom violation text..."
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && e.currentTarget.value.trim()) {
                      addCustomViolation(e.currentTarget.value);
                      e.currentTarget.value = '';
                    }
                  }}
                  data-testid="input-custom-violation"
                />
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => {
                    const input = document.getElementById('custom-violation-input') as HTMLInputElement;
                    if (input && input.value.trim()) {
                      addCustomViolation(input.value);
                      input.value = '';
                    }
                  }}
                  data-testid="button-add-custom-violation"
                >
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
            </div>

            {/* Notes */}
            <div className="space-y-2">
              <label className="text-sm font-medium">Notes</label>
              <Textarea
                value={currentResponse?.notes || ""}
                onChange={(e) => updateNotes(e.target.value)}
                placeholder="Add any additional observations..."
                rows={3}
                data-testid="textarea-notes"
              />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Navigation Footer */}
      <div className="fixed bottom-0 left-0 right-0 bg-card border-t p-4">
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={goToPrevious}
            disabled={currentSubsectionIndex === 0}
            className="flex-1"
            data-testid="button-previous"
          >
            Previous
          </Button>
          <Button
            onClick={goToNext}
            className="flex-1"
            data-testid="button-next"
          >
            {currentSubsectionIndex === subsections.length - 1 ? (
              <>
                <Save className="h-4 w-4 mr-2" />
                Submit
              </>
            ) : (
              <>
                Next
                <ChevronRight className="h-4 w-4 ml-2" />
              </>
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}
