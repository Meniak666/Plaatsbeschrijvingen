import { useState, useRef, useCallback, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { ChevronLeft, ChevronRight, Check, Upload, X, Image as ImageIcon, AlertTriangle, CheckCircle2, Edit2, Plus, Trash2, GripVertical, Camera, Search, UserPlus, ThumbsUp, ThumbsDown, RefreshCw, Loader2 } from "lucide-react";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import type { Project, ReportType, SurveyV2, ReportItem, ReportPhoto, Contact, Client, ReportTemplate, PresetList } from "@shared/schema";

interface MakeReportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  preselectedProjectId?: string;
}

type Step = "project" | "upload" | "analysis" | "grouping" | "contacts" | "preview" | "generate";

const STEPS: { id: Step; label: string; description: string }[] = [
  { id: "project", label: "Select Project", description: "Choose the project for this report" },
  { id: "upload", label: "Upload Photos", description: "Drag and drop photos to upload" },
  { id: "analysis", label: "AI Analysis", description: "Review AI-detected findings" },
  { id: "grouping", label: "Group Items", description: "Organize photos into report items" },
  { id: "contacts", label: "Select Recipients", description: "Choose who receives the report" },
  { id: "preview", label: "Preview PDF", description: "Review the generated PDF report" },
  { id: "generate", label: "Generate Report", description: "Create and send the PDF report" },
];

interface UploadedPhoto {
  id?: string;
  file: File;
  preview: string;
  progress: number;
  uploaded: boolean;
  error?: string;
}

interface SafetyFinding {
  category: string;
  description: string;
  severity: "low" | "medium" | "high" | "critical";
  confidence: number;
  suggestedText?: string;
  solution?: string;
  isPositive?: boolean;
}

interface AnalysisResult {
  violations: SafetyFinding[];
  summary: string;
  hasViolations: boolean;
}

export function MakeReportDialog({ open, onOpenChange, preselectedProjectId }: MakeReportDialogProps) {
  const { toast } = useToast();
  const [currentStep, setCurrentStep] = useState<Step>("project");
  const [selectedProjectId, setSelectedProjectId] = useState<string>("");
  const [createdSurveyId, setCreatedSurveyId] = useState<string | null>(null);
  const [uncategorizedItemId, setUncategorizedItemId] = useState<string | null>(null);
  const [uploadedPhotos, setUploadedPhotos] = useState<UploadedPhoto[]>([]);
  const [analyzedPhotos, setAnalyzedPhotos] = useState<ReportPhoto[]>([]);
  const [analyzingPhotoId, setAnalyzingPhotoId] = useState<string | null>(null);
  const [editingFindings, setEditingFindings] = useState<Map<string, Map<number, Partial<SafetyFinding>>>>(new Map());
  const [transformingFinding, setTransformingFinding] = useState<{ photoId: string; findingIndex: number } | null>(null);
  const [selectedFindings, setSelectedFindings] = useState<Set<string>>(new Set()); // Format: "photoId-findingIndex"
  const [hazardLearning, setHazardLearning] = useState<Record<string, number>>({}); // Track thumbs up count per hazard type
  const [reportItems, setReportItems] = useState<ReportItem[]>([]);
  const [selectedContacts, setSelectedContacts] = useState<string[]>([]);
  const [newItemTitle, setNewItemTitle] = useState<string>("");
  const [dragOverSection, setDragOverSection] = useState<string | null>(null);
  const [draggingPhoto, setDraggingPhoto] = useState<string | null>(null);
  const [selectedPhotoIds, setSelectedPhotoIds] = useState<Set<string>>(new Set());
  const [projectSearchQuery, setProjectSearchQuery] = useState<string>("");
  const [contactSearchQuery, setContactSearchQuery] = useState<string>("");
  const [extractingContact, setExtractingContact] = useState<boolean>(false);
  const [contactPhotoPreview, setContactPhotoPreview] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [uploadProgress, setUploadProgress] = useState<{ current: number; total: number }>({ current: 0, total: 0 });
  const [pdfPreviewError, setPdfPreviewError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const contactPhotoInputRef = useRef<HTMLInputElement>(null);

  const { data: projectsResponse, isLoading: projectsLoading } = useQuery<{ data: Project[], total: number }>({
    queryKey: ["/api/projects"],
    enabled: open,
  });

  const projects = projectsResponse?.data;

  const { data: reportTypes } = useQuery<ReportType[]>({
    queryKey: ["/api/report-types"],
    enabled: open,
  });

  // Handle preselected project - auto-select and move to upload step
  useEffect(() => {
    if (open && preselectedProjectId && !selectedProjectId && projects && !createdSurveyId && !createSurveyMutation.isPending) {
      const projectExists = projects.find(p => p.id === preselectedProjectId);
      if (projectExists) {
        setSelectedProjectId(preselectedProjectId);
        // Create survey immediately with the preselected project ID (not from state)
        createSurveyMutation.mutate(preselectedProjectId);
      }
    }
  }, [open, preselectedProjectId, selectedProjectId, projects, createdSurveyId]);

  // Get selected project details
  const selectedProject = projects?.find((p) => p.id === selectedProjectId);
  
  // Auto-populate report type from selected project
  const selectedReportTypeId = selectedProject?.reportTypeId || "";

  // Fetch preset lists (filtered by report type if selected)
  const { data: presetLists } = useQuery<PresetList[]>({
    queryKey: ["/api/preset-lists", selectedReportTypeId],
    enabled: open && currentStep === "grouping",
  });
  const selectedReportType = reportTypes?.find((rt) => rt.id === selectedReportTypeId);

  // Fetch uploaded photos for analysis step
  const { data: fetchedPhotos, refetch: refetchPhotos } = useQuery<ReportPhoto[]>({
    queryKey: [`/api/report-items/${uncategorizedItemId}/photos`],
    enabled: currentStep === "analysis" && !!uncategorizedItemId,
  });

  // Fetch all report items for grouping step
  const { data: fetchedItems, refetch: refetchItems } = useQuery<ReportItem[]>({
    queryKey: [`/api/surveys-v2/${createdSurveyId}/items`],
    enabled: (currentStep === "grouping" || currentStep === "contacts" || currentStep === "preview" || currentStep === "generate") && !!createdSurveyId,
  });

  // Fetch contacts for contact selection step
  const { data: contactsResponse } = useQuery<{ data: Contact[], total: number }>({
    queryKey: ["/api/contacts"],
    enabled: currentStep === "contacts" && !!selectedProject?.clientId,
  });
  
  const contacts = contactsResponse?.data || [];

  // Fetch client to get default report template
  const { data: client, isLoading: isLoadingClient } = useQuery<Client>({
    queryKey: [`/api/clients/${selectedProject?.clientId}`],
    enabled: !!selectedProject?.clientId && currentStep === "preview",
  });

  // Fetch report templates for fallback
  const { data: reportTemplates, isLoading: isLoadingTemplates } = useQuery<ReportTemplate[]>({
    queryKey: ["/api/report-templates"],
    enabled: currentStep === "preview",
  });

  // Get the template ID to use for preview (client default or first matching report type)
  const previewTemplateId = client?.defaultReportTemplateId || 
    reportTemplates?.find((t) => t.reportTypeId === selectedReportTypeId)?.id;

  // Debug logging
  useEffect(() => {
    if (currentStep === "preview") {
      console.log("[PDF Preview Debug]", {
        client,
        reportTemplates,
        selectedReportTypeId,
        previewTemplateId,
        isLoadingClient,
        isLoadingTemplates,
      });
    }
  }, [currentStep, client, reportTemplates, selectedReportTypeId, previewTemplateId, isLoadingClient, isLoadingTemplates]);

  // Test PDF preview availability when entering preview step
  useEffect(() => {
    if (currentStep === "preview" && previewTemplateId && createdSurveyId) {
      setPdfPreviewError(null);
      
      // Test if PDF endpoint is accessible
      fetch(`/api/surveys-v2/${createdSurveyId}/preview-pdf?templateId=${previewTemplateId}`, {
        method: 'HEAD',
      })
        .then(response => {
          if (!response.ok) {
            setPdfPreviewError(`PDF kon niet geladen worden (HTTP ${response.status}). Probeer de pagina te verversen of neem contact op met support.`);
          }
        })
        .catch(error => {
          console.error("[PDF Preview] Failed to load:", error);
          setPdfPreviewError("PDF preview kon niet geladen worden. Controleer je internetverbinding en probeer opnieuw.");
        });
    }
  }, [currentStep, previewTemplateId, createdSurveyId]);

  // Update report items when fetched
  useEffect(() => {
    if (fetchedItems) {
      setReportItems(fetchedItems);
    }
  }, [fetchedItems]);

  // Helper function to render violation count badge
  const renderViolationBadge = (aiAnalysis: unknown): React.ReactNode => {
    const analysis = parseAiAnalysis(aiAnalysis);
    if (!analysis) return null;
    
    const hasViolations = analysis.hasViolations || false;
    const violationCount = analysis.violations?.length || 0;
    if (violationCount === 0) return null;
    
    return (
      <div className="absolute top-1 right-1">
        <Badge 
          variant={hasViolations ? "destructive" : "secondary"}
          className="text-xs px-1 py-0"
        >
          {violationCount}
        </Badge>
      </div>
    );
  };

  // Helper function to parse aiAnalysis JSON with defensive guards
  const parseAiAnalysis = (aiAnalysis: unknown): AnalysisResult | null => {
    if (!aiAnalysis) return null;
    try {
      let parsed: any;
      if (typeof aiAnalysis === 'string') {
        parsed = JSON.parse(aiAnalysis);
      } else {
        parsed = aiAnalysis;
      }
      
      // Defensive: Ensure violations is always an array
      if (!Array.isArray(parsed.violations)) {
        parsed.violations = [];
      }
      
      return {
        violations: parsed.violations || [],
        summary: parsed.summary || "",
        hasViolations: parsed.hasViolations || false,
      } as AnalysisResult;
    } catch (error) {
      console.error("Failed to parse AI analysis:", error);
      return null;
    }
  };

  // Get edited finding or fall back to original
  const getEditedFinding = (photoId: string, findingIndex: number, original: SafetyFinding): SafetyFinding => {
    const photoEdits = editingFindings.get(photoId);
    if (!photoEdits) return original;
    const findingEdit = photoEdits.get(findingIndex);
    if (!findingEdit) return original;
    return { ...original, ...findingEdit };
  };

  // Update editing state for a finding
  const updateEditingState = (photoId: string, findingIndex: number, updates: Partial<SafetyFinding>) => {
    setEditingFindings((prev) => {
      const newMap = new Map(prev);
      if (!newMap.has(photoId)) {
        newMap.set(photoId, new Map());
      }
      const photoEdits = newMap.get(photoId)!;
      const existing = photoEdits.get(findingIndex) || {};
      photoEdits.set(findingIndex, { ...existing, ...updates });
      return newMap;
    });
  };

  // Clear editing state for a photo-finding pair
  const clearEditingState = (photoId: string, findingIndex: number) => {
    setEditingFindings((prev) => {
      const newMap = new Map(prev);
      const photoEdits = newMap.get(photoId);
      if (photoEdits) {
        photoEdits.delete(findingIndex);
        if (photoEdits.size === 0) {
          newMap.delete(photoId);
        }
      }
      return newMap;
    });
  };

  // Update analyzed photos when fetched photos change
  useEffect(() => {
    if (fetchedPhotos) {
      setAnalyzedPhotos(fetchedPhotos);
    }
  }, [fetchedPhotos]);

  // Mutation to analyze a single photo
  const analyzePhotoMutation = useMutation({
    mutationFn: async (photoId: string) => {
      setAnalyzingPhotoId(photoId);
      const res = await apiRequest("POST", `/api/report-photos/${photoId}/analyze`, {
        reportTypeId: selectedReportTypeId,
        language: "nl", // Default to Dutch
        surveyId: createdSurveyId,
      });
      const data = await res.json();
      return data as { photo: ReportPhoto; analysis: any; sectionSuggestion: { suggestedSection: string; confidence: number; isNewSection: boolean; reasoning: string } };
    },
    onSuccess: async (data) => {
      const { photo: analyzedPhoto, sectionSuggestion } = data;
      
      setAnalyzedPhotos((prev) =>
        prev.map((p) => (p.id === analyzedPhoto.id ? analyzedPhoto : p))
      );
      setAnalyzingPhotoId(null);
      queryClient.invalidateQueries({ queryKey: [`/api/report-items/${uncategorizedItemId}/photos`] });

      // Auto-assign photo to suggested section
      if (sectionSuggestion && sectionSuggestion.suggestedSection) {
        const suggestedSection = sectionSuggestion.suggestedSection;
        
        // Check if section exists
        let targetItemId = reportItems.find(
          item => item.title.toLowerCase() === suggestedSection.toLowerCase()
        )?.id;

        // Create new section if it doesn't exist
        if (!targetItemId && sectionSuggestion.isNewSection && createdSurveyId) {
          try {
            const newItem = await createItemMutation.mutateAsync({
              surveyId: createdSurveyId,
              title: suggestedSection,
            });
            targetItemId = newItem.id;
          } catch (error) {
            console.error("Failed to create suggested section:", error);
          }
        }

        // Move photo to target section
        if (targetItemId) {
          try {
            await movePhotoMutation.mutateAsync({
              photoId: analyzedPhoto.id,
              targetItemId,
              isAutoMove: true, // Preserve AI metadata for auto-moves
            });

            toast({
              title: "Photo Auto-Categorized",
              description: `Moved to "${suggestedSection}" (${Math.round(sectionSuggestion.confidence * 100)}% confidence)`,
            });
          } catch (error) {
            console.error("Failed to move photo to suggested section:", error);
          }
        }
      }
    },
    onError: (error, photoId) => {
      console.error("Failed to analyze photo:", error);
      setAnalyzingPhotoId(null);
      toast({
        title: "Analysis Failed",
        description: "Failed to analyze photo. Please try again.",
        variant: "destructive",
      });
    },
  });

  // Function to analyze all photos
  const analyzeAllPhotos = useCallback(async () => {
    if (!analyzedPhotos.length) return;
    
    const photosToAnalyze = analyzedPhotos.filter((p) => !p.aiAnalysis);
    
    if (photosToAnalyze.length === 0) {
      toast({
        title: "Already Analyzed",
        description: "All photos have already been analyzed.",
      });
      return;
    }

    for (const photo of photosToAnalyze) {
      await analyzePhotoMutation.mutateAsync(photo.id);
    }

    toast({
      title: "Analysis Complete",
      description: `Successfully analyzed ${photosToAnalyze.length} photo(s).`,
    });
  }, [analyzedPhotos, analyzePhotoMutation, toast]);

  // Mutation to update photo metadata
  const updatePhotoMutation = useMutation({
    mutationFn: async ({ photoId, data }: { photoId: string; data: { caption?: string } }) => {
      const res = await apiRequest("PATCH", `/api/report-photos/${photoId}`, data);
      const updatedPhoto = await res.json();
      return updatedPhoto as ReportPhoto;
    },
    onSuccess: (updatedPhoto) => {
      setAnalyzedPhotos((prev) =>
        prev.map((p) => (p.id === updatedPhoto.id ? updatedPhoto : p))
      );
      queryClient.invalidateQueries({ queryKey: [`/api/report-items/${uncategorizedItemId}/photos`] });
    },
    onError: (error) => {
      console.error("Failed to update photo:", error);
      toast({
        title: "Update Failed",
        description: "Failed to update photo metadata. Please try again.",
        variant: "destructive",
      });
    },
  });

  // Mutation to update individual finding within aiAnalysis
  const updateFindingMutation = useMutation({
    mutationFn: async ({ 
      photoId, 
      findingIndex, 
      updatedFinding 
    }: { 
      photoId: string; 
      findingIndex: number; 
      updatedFinding: Partial<SafetyFinding> 
    }) => {
      const photo = analyzedPhotos.find((p) => p.id === photoId);
      if (!photo) throw new Error("Photo not found");

      const analysis = parseAiAnalysis(photo.aiAnalysis);
      if (!analysis) throw new Error("No analysis found");

      // Defensive: Ensure violations is an array
      if (!Array.isArray(analysis.violations) || !analysis.violations[findingIndex]) {
        throw new Error("Invalid finding index");
      }

      // Update the specific finding
      const updatedViolations = [...analysis.violations];
      updatedViolations[findingIndex] = { ...updatedViolations[findingIndex], ...updatedFinding };

      const updatedAnalysis: AnalysisResult = {
        ...analysis,
        violations: updatedViolations,
      };

      const response = await apiRequest("PATCH", `/api/report-photos/${photoId}`, {
        aiAnalysis: updatedAnalysis,
      });
      return { photo: response as any as ReportPhoto, photoId, findingIndex };
    },
    onSuccess: ({ photo: updatedPhoto, photoId, findingIndex }) => {
      setAnalyzedPhotos((prev) =>
        prev.map((p) => (p.id === updatedPhoto.id ? updatedPhoto : p))
      );
      // Clear editing state after successful save
      clearEditingState(photoId, findingIndex);
      queryClient.invalidateQueries({ queryKey: [`/api/report-items/${uncategorizedItemId}/photos`] });
    },
    onError: (error, { photoId, findingIndex }) => {
      console.error("Failed to update finding:", error);
      // Keep editing state on error so user can retry
      toast({
        title: "Update Failed",
        description: "Failed to update finding. Please try again.",
        variant: "destructive",
      });
    },
  });

  // Mutation to create a new report item (section)
  const createItemMutation = useMutation({
    mutationFn: async ({ surveyId, title }: { surveyId: string; title: string }) => {
      const itemData = {
        surveyV2Id: surveyId,
        title,
        type: "custom",
        order: reportItems.length,
      };
      const res = await apiRequest("POST", `/api/surveys-v2/${surveyId}/items`, itemData);
      const item = await res.json();
      return item as ReportItem;
    },
    onSuccess: async (newItem) => {
      setNewItemTitle("");
      // Only invalidate - don't manually update state to avoid duplicates
      await queryClient.invalidateQueries({ queryKey: [`/api/surveys-v2/${createdSurveyId}/items`] });
      toast({
        title: "Section Created",
        description: `Section "${newItem.title}" has been created.`,
      });
    },
    onError: (error) => {
      console.error("Failed to create item:", error);
      toast({
        title: "Error",
        description: "Failed to create section. Please try again.",
        variant: "destructive",
      });
    },
  });

  // Mutation to delete a report item
  const deleteItemMutation = useMutation({
    mutationFn: async (itemId: string) => {
      await apiRequest("DELETE", `/api/report-items/${itemId}`);
      return itemId;
    },
    onSuccess: async (deletedItemId) => {
      // Only invalidate - don't manually update state to avoid race conditions
      // Photos are automatically moved back to Uncategorized by backend
      await queryClient.invalidateQueries({ queryKey: [`/api/surveys-v2/${createdSurveyId}/items`] });
      await queryClient.invalidateQueries({ queryKey: [`/api/report-items/${uncategorizedItemId}/photos`] });
      toast({
        title: "Section Deleted",
        description: "Photos have been moved to Uncategorized.",
      });
    },
    onError: (error) => {
      console.error("Failed to delete item:", error);
      toast({
        title: "Error",
        description: "Failed to delete section. Please try again.",
        variant: "destructive",
      });
    },
  });

  // Mutation to move photo between items
  const movePhotoMutation = useMutation({
    mutationFn: async ({ photoId, targetItemId, isAutoMove = false }: { photoId: string; targetItemId: string; isAutoMove?: boolean }) => {
      const res = await apiRequest("PATCH", `/api/report-photos/${photoId}`, {
        reportItemId: targetItemId,
        // Clear AI suggestion metadata on manual move (but not on auto-move)
        ...(isAutoMove ? {} : { metadata: {} }),
      });
      const updatedPhoto = await res.json();
      return updatedPhoto as ReportPhoto;
    },
    onSuccess: (updatedPhoto) => {
      setAnalyzedPhotos((prev) =>
        prev.map((p) => (p.id === updatedPhoto.id ? updatedPhoto : p))
      );
      // Invalidate all item queries to refresh photo counts
      queryClient.invalidateQueries({ queryKey: [`/api/surveys-v2/${createdSurveyId}/items`] });
      queryClient.invalidateQueries({ queryKey: [`/api/report-items`] });
    },
    onError: (error) => {
      console.error("Failed to move photo:", error);
      toast({
        title: "Error",
        description: "Failed to move photo. Please try again.",
        variant: "destructive",
      });
    },
  });

  // Mutation to move multiple photos at once
  const moveBulkPhotosMutation = useMutation({
    mutationFn: async ({ photoIds, targetItemId }: { photoIds: string[]; targetItemId: string }) => {
      // Move all photos in parallel and clear AI metadata (manual bulk move)
      await Promise.all(
        photoIds.map(photoId =>
          apiRequest("PATCH", `/api/report-photos/${photoId}`, {
            reportItemId: targetItemId,
            metadata: {}, // Clear AI suggestions on manual bulk move
          }).then(res => res.json())
        )
      );
      return { photoIds, targetItemId };
    },
    onSuccess: ({ photoIds, targetItemId }) => {
      // Update local state and clear metadata
      setAnalyzedPhotos((prev) =>
        prev.map((p) => 
          photoIds.includes(p.id) ? { ...p, reportItemId: targetItemId, metadata: null } : p
        )
      );
      // Clear selection
      setSelectedPhotoIds(new Set());
      // Invalidate queries
      queryClient.invalidateQueries({ queryKey: [`/api/surveys-v2/${createdSurveyId}/items`] });
      queryClient.invalidateQueries({ queryKey: [`/api/report-items`] });
      
      toast({
        title: "Photos Moved",
        description: `Moved ${photoIds.length} photo(s) successfully.`,
      });
    },
    onError: (error) => {
      console.error("Failed to move photos:", error);
      toast({
        title: "Error",
        description: "Failed to move photos. Please try again.",
        variant: "destructive",
      });
    },
  });

  // Mutation to extract contact info from photo (business card, vehicle)
  const extractContactMutation = useMutation({
    mutationFn: async (file: File) => {
      const formData = new FormData();
      formData.append("photo", file);
      formData.append("clientId", selectedProject?.clientId || "");
      
      const res = await fetch("/api/contacts/extract-from-photo", {
        method: "POST",
        body: formData,
      });
      
      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.message || "Failed to extract contact");
      }
      
      return await res.json();
    },
    onSuccess: async (extractedContact) => {
      setContactPhotoPreview(null);
      setExtractingContact(false);
      await queryClient.invalidateQueries({ queryKey: ["/api/contacts"] });
      
      // Auto-select the newly added contact
      if (extractedContact.id) {
        setSelectedContacts((prev) => [...prev, extractedContact.id]);
      }
      
      toast({
        title: "Contact Toegevoegd",
        description: `${extractedContact.name} is toegevoegd aan je contactenlijst.`,
      });
    },
    onError: (error) => {
      setExtractingContact(false);
      console.error("Failed to extract contact:", error);
      toast({
        title: "Fout",
        description: error instanceof Error ? error.message : "Kon contact niet extraheren. Probeer opnieuw.",
        variant: "destructive",
      });
    },
  });

  const createSurveyMutation = useMutation({
    mutationFn: async (overrideProjectId?: string) => {
      const projectId = overrideProjectId || selectedProjectId;
      const selectedProject = projects?.find((p) => p.id === projectId);
      if (!selectedProject) throw new Error("Project not found");

      const surveyData = {
        projectId: projectId,
        clientId: selectedProject.clientId,
        reportTypeId: selectedProject.reportTypeId || "",
        conductedBy: "Current User", // TODO: Get from auth context
        aiLanguage: "nl" as const,
        status: "draft" as const,
      };

      const res = await apiRequest("POST", "/api/surveys-v2", surveyData);
      const survey = await res.json();
      
      // Validate response has required fields
      if (!survey || typeof survey !== 'object' || !('id' in survey)) {
        console.error("Invalid survey response - expected object with 'id' field, got:", survey);
        throw new Error("Invalid survey response from server");
      }
      
      return survey as SurveyV2;
    },
    onSuccess: async (survey: SurveyV2) => {
      // Defensive check
      if (!survey?.id) {
        console.error("Survey created but missing ID:", survey);
        toast({
          title: "Error",
          description: "Survey created but server response was invalid. Please refresh the page.",
          variant: "destructive",
        });
        return;
      }
      

      setCreatedSurveyId(survey.id);
      
      // Create uncategorized item for photo uploads
      try {
        const itemData = {
          surveyV2Id: survey.id,
          title: "Uncategorized Photos",
          type: "uncategorized",
          order: 0,
        };
        const res = await apiRequest("POST", `/api/surveys-v2/${survey.id}/items`, itemData);
        const item = await res.json() as ReportItem;
        
        // Validate item has ID
        if (!item?.id) {
          throw new Error("Report item created but missing ID");
        }
        
        setUncategorizedItemId(item.id);
        
        setCurrentStep("upload");
        toast({
          title: "Survey created",
          description: "You can now upload photos for this report.",
        });
      } catch (error) {
        console.error("Failed to create uncategorized item:", error);
        toast({
          title: "Error",
          description: "Survey created but failed to initialize photo container. Please contact support.",
          variant: "destructive",
        });
        // Stay on project step if uncategorized item creation fails
      }
    },
    onError: (error) => {
      const errorMessage = error instanceof Error ? error.message : "Unknown error";
      console.error("Failed to create survey:", error);
      console.error("Error details:", {
        message: errorMessage,
        type: typeof error,
        error: error
      });
      toast({
        title: "Error",
        description: `Failed to create survey: ${errorMessage}`,
        variant: "destructive",
      });
    },
  });

  // Finish survey mutation - updates status to completed
  const finishSurveyMutation = useMutation({
    mutationFn: async () => {
      if (!createdSurveyId) {
        throw new Error("No survey to finish");
      }

      const updateData = {
        status: "completed" as const,
        selectedContactIds: selectedContacts,
      };

      const res = await apiRequest("PATCH", `/api/surveys-v2/${createdSurveyId}`, updateData);
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/surveys-v2/all"] });
      queryClient.invalidateQueries({ queryKey: ["/api/stats"] });
      toast({
        title: "Report Completed!",
        description: "Your report has been saved and is now visible in Reports.",
      });
      handleClose();
    },
    onError: (error) => {
      console.error("Failed to finish survey:", error);
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to save report",
        variant: "destructive",
      });
    },
  });

  // Bulk delete selected findings
  const bulkDeleteMutation = useMutation({
    mutationFn: async (findingIds: string[]) => {
      if (!createdSurveyId) throw new Error("No survey ID");
      
      // Filter out selected findings from all photos
      const updatedPhotos = analyzedPhotos.map((photo: any) => ({
        ...photo,
        findings: (photo.findings || []).filter((_: any, idx: number) => {
          const findingId = `${photo.id}-${idx}`;
          return !findingIds.includes(findingId);
        })
      }));
      
      // Update survey with filtered findings
      await apiRequest("PATCH", `/api/surveys-v2/${createdSurveyId}`, {
        reportPhotos: updatedPhotos
      });

      return updatedPhotos;
    },
    onSuccess: (updatedPhotos) => {
      // Update local state immediately to avoid inconsistencies
      setAnalyzedPhotos(updatedPhotos);
      
      // Invalidate queries to sync with server
      queryClient.invalidateQueries({ queryKey: ["/api/surveys-v2", createdSurveyId] });
      
      // Clear selection
      setSelectedFindings(new Set());
      
      toast({
        title: "Findings deleted",
        description: "Selected findings have been removed.",
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to delete findings",
        variant: "destructive",
      });
    },
  });

  // Photo upload handlers
  const handleFilesSelected = useCallback(async (files: FileList | null) => {
    console.log("handleFilesSelected called", { 
      filesCount: files?.length, 
      uncategorizedItemId,
      hasFiles: !!files 
    });
    
    if (!files || files.length === 0) {
      console.log("No files selected");
      return;
    }
    
    if (!uncategorizedItemId) {
      console.error("Cannot upload: uncategorizedItemId is missing!", uncategorizedItemId);
      toast({
        title: "Error",
        description: "Photo container not initialized. Please try creating a new report.",
        variant: "destructive",
      });
      return;
    }

    const newPhotos: UploadedPhoto[] = Array.from(files).map((file) => ({
      file,
      preview: URL.createObjectURL(file),
      progress: 0,
      uploaded: false,
    }));

    setUploadedPhotos((prev) => [...prev, ...newPhotos]);
    
    // Set upload state
    setIsUploading(true);
    setUploadProgress({ current: 0, total: newPhotos.length });

    // Upload each photo
    for (let i = 0; i < newPhotos.length; i++) {
      const photo = newPhotos[i];
      const formData = new FormData();
      formData.append("photo", photo.file);

      try {
        const response = await fetch(`/api/report-items/${uncategorizedItemId}/photos/upload`, {
          method: "POST",
          body: formData,
        });

        if (!response.ok) throw new Error("Upload failed");

        const uploadedPhoto = await response.json() as ReportPhoto;

        setUploadedPhotos((prev) =>
          prev.map((p) =>
            p.file === photo.file
              ? { ...p, id: uploadedPhoto.id, progress: 100, uploaded: true }
              : p
          )
        );
        
        // Update progress
        setUploadProgress((prev) => ({ ...prev, current: i + 1 }));
      } catch (error) {
        console.error("Failed to upload photo:", error);
        setUploadedPhotos((prev) =>
          prev.map((p) =>
            p.file === photo.file ? { ...p, error: "Upload failed", uploaded: false } : p
          )
        );
      }
    }
    
    // Upload complete
    setIsUploading(false);
    setUploadProgress({ current: 0, total: 0 });
  }, [uncategorizedItemId, toast]);

  const handleDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      handleFilesSelected(e.dataTransfer.files);
    },
    [handleFilesSelected]
  );

  const handleDragOver = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
  }, []);

  const handleFileInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      handleFilesSelected(e.target.files);
      // Reset input so same file can be selected again
      e.target.value = "";
    },
    [handleFilesSelected]
  );

  const handleContactPhotoUpload = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = e.target.files;
      if (!files || files.length === 0) return;
      
      const file = files[0];
      
      // Create preview
      const reader = new FileReader();
      reader.onloadend = () => {
        setContactPhotoPreview(reader.result as string);
      };
      reader.readAsDataURL(file);
      
      // Start extraction
      setExtractingContact(true);
      extractContactMutation.mutate(file);
      
      // Reset input
      e.target.value = "";
    },
    [extractContactMutation]
  );

  const handleRemovePhoto = useCallback(async (index: number) => {
    const photo = uploadedPhotos[index];
    
    // If photo was successfully uploaded, delete from backend
    if (photo.uploaded && photo.id) {
      try {
        await apiRequest("DELETE", `/api/report-photos/${photo.id}`);
        await queryClient.invalidateQueries({ queryKey: ["/api/report-items", uncategorizedItemId] });
      } catch (error) {
        console.error("Failed to delete photo from backend:", error);
        toast({
          title: "Error",
          description: "Failed to delete photo. Please try again.",
          variant: "destructive",
        });
        return; // Don't remove from UI if backend deletion failed
      }
    }
    
    // Remove from local state and cleanup preview URL
    setUploadedPhotos((prev) => {
      const newPhotos = [...prev];
      URL.revokeObjectURL(newPhotos[index].preview);
      newPhotos.splice(index, 1);
      return newPhotos;
    });
  }, [uploadedPhotos, uncategorizedItemId, toast]);

  const currentStepIndex = STEPS.findIndex((s) => s.id === currentStep);
  const canGoBack = currentStepIndex > 0 && !isUploading;
  const canGoNext = currentStepIndex < STEPS.length - 1 && isStepComplete(currentStep) && !isUploading;

  function isStepComplete(step: Step): boolean {
    switch (step) {
      case "project":
        // Only need project selected - report type comes from project
        return selectedProjectId !== "" && selectedReportTypeId !== "";
      case "upload":
        // At least one photo must be uploaded successfully
        return uploadedPhotos.length > 0 && uploadedPhotos.some((p) => p.uploaded);
      case "analysis":
        // At least photos exist - AI analysis is optional, manual caption/notes are enough
        return analyzedPhotos.length > 0;
      case "grouping":
        // Photos are organized in items - allow progression
        return reportItems.length > 0;
      case "contacts":
        // Optional - can proceed even without selecting contacts
        return true;
      case "preview":
        // Preview is always complete - allow navigation to generate/submit step
        return true;
      case "generate":
        // Final step, no next button
        return true;
      default:
        return false;
    }
  }

  function handleNext() {
    if (!canGoNext) return;

    // If moving from project selection to upload, create the survey first
    if (currentStep === "project" && !createdSurveyId && !createSurveyMutation.isPending) {
      createSurveyMutation.mutate(undefined);
      return; // Survey creation will advance to next step on success
    }
    
    setCurrentStep(STEPS[currentStepIndex + 1].id);
  }

  function handleBack() {
    if (canGoBack) {
      setCurrentStep(STEPS[currentStepIndex - 1].id);
    }
  }

  function handleClose() {
    // Cleanup preview URLs
    uploadedPhotos.forEach((photo) => {
      URL.revokeObjectURL(photo.preview);
    });
    
    setCurrentStep("project");
    setSelectedProjectId("");
    setCreatedSurveyId(null);
    setUncategorizedItemId(null);
    setUploadedPhotos([]);
    setAnalyzedPhotos([]);
    setEditingFindings(new Map());
    setReportItems([]);
    setSelectedContacts([]);
    setNewItemTitle("");
    setSelectedPhotoIds(new Set());
    setProjectSearchQuery("");
    setContactSearchQuery("");
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-4xl max-h-[90vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>Make Report</DialogTitle>
          <DialogDescription>
            Create a new report with photo uploads and AI analysis
          </DialogDescription>
        </DialogHeader>

        {/* Progress Steps */}
        <div className="flex items-center justify-between mb-6">
          {STEPS.map((step, index) => {
            const isActive = step.id === currentStep;
            const isCompleted = index < currentStepIndex;

            return (
              <div key={step.id} className="flex items-center flex-1">
                <div className="flex flex-col items-center">
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-semibold transition-colors ${
                      isCompleted
                        ? "bg-primary text-primary-foreground"
                        : isActive
                        ? "bg-primary text-primary-foreground ring-4 ring-primary/20"
                        : "bg-muted text-muted-foreground"
                    }`}
                    data-testid={`step-indicator-${step.id}`}
                  >
                    {isCompleted ? <Check className="h-4 w-4" /> : index + 1}
                  </div>
                  <div className="text-xs mt-2 text-center max-w-[100px]">
                    <div className="font-medium">{step.label}</div>
                  </div>
                </div>
                {index < STEPS.length - 1 && (
                  <div
                    className={`flex-1 h-0.5 mx-2 transition-colors ${
                      index < currentStepIndex ? "bg-primary" : "bg-muted"
                    }`}
                  />
                )}
              </div>
            );
          })}
        </div>

        {/* Step Content */}
        <div className="flex-1 overflow-y-auto min-h-[400px]">
          {currentStep === "project" && (
            <div className="space-y-6">
              <div className="space-y-2">
                <Label htmlFor="project-search">Select Project</Label>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="project-search"
                    placeholder="Search projects by name, number, or address..."
                    value={projectSearchQuery}
                    onChange={(e) => setProjectSearchQuery(e.target.value)}
                    className="pl-9"
                    data-testid="input-project-search"
                  />
                </div>
                
                {/* Project List */}
                <div className="border rounded-md max-h-[400px] overflow-y-auto">
                  {projectsLoading ? (
                    <div className="p-4 text-center text-sm text-muted-foreground">
                      Loading projects...
                    </div>
                  ) : projects && projects.length > 0 ? (
                    (() => {
                      const filteredProjects = projects.filter((project) => {
                        if (!projectSearchQuery) return true;
                        const query = projectSearchQuery.toLowerCase();
                        return (
                          project.name?.toLowerCase().includes(query) ||
                          project.number?.toLowerCase().includes(query) ||
                          project.address?.toLowerCase().includes(query)
                        );
                      });
                      
                      return filteredProjects.length > 0 ? (
                        <div className="divide-y">
                          {filteredProjects.map((project) => {
                            const reportType = reportTypes?.find(rt => rt.id === project.reportTypeId);
                            return (
                              <div
                                key={project.id}
                                onClick={() => setSelectedProjectId(project.id)}
                                className={`p-3 cursor-pointer hover-elevate transition-colors ${
                                  selectedProjectId === project.id ? "bg-primary/10 border-l-4 border-l-primary" : ""
                                }`}
                                data-testid={`project-option-${project.id}`}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div className="flex-1 min-w-0">
                                    <div className="font-medium text-sm truncate">
                                      {project.name}
                                    </div>
                                    {project.number && (
                                      <div className="text-xs text-muted-foreground">
                                        Nr: {project.number}
                                      </div>
                                    )}
                                    {project.address && (
                                      <div className="text-xs text-muted-foreground truncate">
                                        {project.address}
                                      </div>
                                    )}
                                  </div>
                                  {reportType && (
                                    <Badge variant="secondary" className="text-xs flex-shrink-0">
                                      {reportType.displayName}
                                    </Badge>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="p-4 text-center text-sm text-muted-foreground">
                          No projects match your search
                        </div>
                      );
                    })()
                  ) : (
                    <div className="p-4 text-center text-sm text-muted-foreground">
                      No projects available
                    </div>
                  )}
                </div>

                {selectedProject && (
                  <div className="space-y-1 mt-3 p-3 bg-muted rounded-md">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium">Selected Project:</span>
                      <span className="text-sm">{selectedProject.name}</span>
                    </div>
                    {selectedProject.reportTypeId ? (
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-medium">Report Type:</span>
                        <Badge variant="secondary">
                          {selectedReportType?.displayName || "Unknown"}
                        </Badge>
                      </div>
                    ) : (
                      <div className="text-sm text-destructive mt-2">
                        ⚠️ This project has no report type assigned. Please update the project settings first.
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {currentStep === "upload" && (
            <div className="space-y-4">
              {/* Drag and Drop Zone */}
              <div
                onDrop={handleDrop}
                onDragOver={handleDragOver}
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed rounded-lg p-8 text-center cursor-pointer hover-elevate transition-colors"
                data-testid="upload-dropzone"
              >
                <Upload className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
                <p className="text-lg font-medium mb-2">Drop photos here or click to browse</p>
                <p className="text-sm text-muted-foreground">
                  Supports: JPG, PNG, HEIC. Multiple files allowed.
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handleFileInputChange}
                  className="hidden"
                  data-testid="input-file"
                />
              </div>

              {/* Upload Progress Indicator */}
              {isUploading && (
                <div className="border rounded-lg p-4 bg-muted/50">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-medium">Uploading photos...</span>
                    <span className="text-sm text-muted-foreground">
                      {uploadProgress.current} / {uploadProgress.total}
                    </span>
                  </div>
                  <Progress value={(uploadProgress.current / uploadProgress.total) * 100} className="h-2" />
                  <p className="text-xs text-muted-foreground mt-2">
                    Please wait while photos are being uploaded. You can continue once upload is complete.
                  </p>
                </div>
              )}

              {/* Photo Previews */}
              {uploadedPhotos.length > 0 && (
                <div className="space-y-2">
                  <Label>Uploaded Photos ({uploadedPhotos.length})</Label>
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                    {uploadedPhotos.map((photo, index) => (
                      <div
                        key={index}
                        className="relative border rounded-lg overflow-hidden"
                        data-testid={`photo-preview-${index}`}
                      >
                        {/* Preview Image */}
                        <div className="aspect-square bg-muted flex items-center justify-center">
                          {photo.preview ? (
                            <img
                              src={photo.preview}
                              alt={`Upload ${index + 1}`}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <ImageIcon className="h-12 w-12 text-muted-foreground" />
                          )}
                        </div>

                        {/* Upload Status */}
                        {!photo.uploaded && !photo.error && (
                          <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
                            <div className="text-white text-center w-full px-4">
                              <p className="text-sm mb-2">Uploading...</p>
                              <Progress value={photo.progress} className="bg-white/20" />
                            </div>
                          </div>
                        )}

                        {/* Error State */}
                        {photo.error && (
                          <div className="absolute inset-0 bg-destructive/80 flex items-center justify-center">
                            <p className="text-destructive-foreground text-sm font-medium px-2 text-center">
                              {photo.error}
                            </p>
                          </div>
                        )}

                        {/* Success Indicator */}
                        {photo.uploaded && (
                          <div className="absolute top-2 right-2">
                            <div className="bg-green-500 rounded-full p-1">
                              <Check className="h-4 w-4 text-white" />
                            </div>
                          </div>
                        )}

                        {/* Remove Button */}
                        <button
                          onClick={() => handleRemovePhoto(index)}
                          className="absolute top-2 left-2 bg-destructive text-destructive-foreground rounded-full p-1 hover:bg-destructive/90"
                          data-testid={`button-remove-photo-${index}`}
                        >
                          <X className="h-4 w-4" />
                        </button>

                        {/* File Name */}
                        <div className="absolute bottom-0 left-0 right-0 bg-black/60 text-white text-xs p-2 truncate">
                          {photo.file.name}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {uploadedPhotos.length === 0 && (
                <p className="text-sm text-muted-foreground text-center">
                  No photos uploaded yet. Add photos to continue.
                </p>
              )}
            </div>
          )}

          {currentStep === "analysis" && (
            <div className="space-y-4">
              {/* Analyze All Button */}
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-lg font-medium">Review & Annotate Photos</h3>
                  <p className="text-sm text-muted-foreground">
                    {analyzedPhotos.length} photo(s) uploaded. Add captions/notes or use AI analysis (optional).
                  </p>
                </div>
                <Button
                  onClick={analyzeAllPhotos}
                  disabled={analyzingPhotoId !== null}
                  variant="outline"
                  data-testid="button-analyze-all"
                >
                  {analyzingPhotoId ? "Analyzing..." : "AI Analyze All (Optional)"}
                </Button>
              </div>

              {/* Bulk Actions Toolbar */}
              {selectedFindings.size > 0 && (
                <div className="flex items-center justify-between p-3 bg-muted rounded-lg border">
                  <p className="text-sm font-medium">
                    {selectedFindings.size} finding(s) selected
                  </p>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setSelectedFindings(new Set())}
                      data-testid="button-deselect-all"
                    >
                      Deselect All
                    </Button>
                    <Button
                      variant="destructive"
                      size="sm"
                      onClick={() => {
                        const findingIds = Array.from(selectedFindings);
                        bulkDeleteMutation.mutate(findingIds);
                      }}
                      disabled={bulkDeleteMutation.isPending}
                      data-testid="button-bulk-delete"
                    >
                      {bulkDeleteMutation.isPending ? (
                        <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                      ) : (
                        <Trash2 className="h-4 w-4 mr-1" />
                      )}
                      Delete Selected
                    </Button>
                  </div>
                </div>
              )}

              {/* Photos List */}
              {analyzedPhotos.length > 0 ? (
                <div className="space-y-4">
                  {analyzedPhotos.map((photo, index) => (
                    <div
                      key={photo.id}
                      className="border rounded-lg p-4 space-y-3"
                      data-testid={`analysis-photo-${index}`}
                    >
                      <div className="flex gap-4">
                        {/* Photo Thumbnail */}
                        <div className="w-32 h-32 flex-shrink-0 border rounded-lg overflow-hidden bg-muted">
                          <img
                            src={photo.url}
                            alt={`Photo ${index + 1}`}
                            className="w-full h-full object-cover"
                          />
                        </div>

                        {/* AI Analysis Result */}
                        <div className="flex-1 space-y-2">
                          <div className="flex items-center justify-between">
                            <Label className="text-sm font-medium">AI Analysis</Label>
                            {analyzingPhotoId === photo.id && (
                              <span className="text-xs text-muted-foreground">Analyzing...</span>
                            )}
                            {!photo.aiAnalysis && analyzingPhotoId !== photo.id && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => analyzePhotoMutation.mutate(photo.id)}
                                data-testid={`button-analyze-${index}`}
                              >
                                Analyze
                              </Button>
                            )}
                          </div>

                          {photo.aiAnalysis ? (
                            (() => {
                              const analysis = parseAiAnalysis(photo.aiAnalysis);
                              if (!analysis) {
                                return (
                                  <div className="bg-destructive/10 rounded-md p-3 border border-destructive/20">
                                    <p className="text-sm text-destructive">
                                      Failed to parse analysis. Please re-analyze this photo.
                                    </p>
                                  </div>
                                );
                              }

                              return (
                                <div className="space-y-3">
                                  {/* Summary */}
                                  {analysis.summary && (
                                    <div className="bg-muted rounded-md p-3">
                                      <p className="text-xs font-medium mb-1">Summary</p>
                                      <p className="text-sm">{analysis.summary}</p>
                                    </div>
                                  )}

                                  {/* Findings */}
                                  {analysis.violations && analysis.violations.length > 0 ? (
                                    <div className="space-y-2">
                                      <Label className="text-xs font-medium">
                                        Findings ({analysis.violations.length})
                                      </Label>
                                      {analysis.violations.map((finding, findingIndex) => {
                                        const editedFinding = getEditedFinding(photo.id, findingIndex, finding);
                                        return (
                                        <div
                                          key={findingIndex}
                                          className="border rounded-md p-3 space-y-2 bg-card"
                                          data-testid={`finding-${index}-${findingIndex}`}
                                        >
                                          {/* Finding Header */}
                                          <div className="flex items-start justify-between gap-2">
                                            <div className="flex items-center gap-2 flex-wrap">
                                              <Checkbox
                                                id={`finding-checkbox-${photo.id}-${findingIndex}`}
                                                checked={selectedFindings.has(`${photo.id}-${findingIndex}`)}
                                                onCheckedChange={(checked) => {
                                                  const findingId = `${photo.id}-${findingIndex}`;
                                                  setSelectedFindings(prev => {
                                                    const newSet = new Set(prev);
                                                    if (checked) {
                                                      newSet.add(findingId);
                                                    } else {
                                                      newSet.delete(findingId);
                                                    }
                                                    return newSet;
                                                  });
                                                }}
                                                data-testid={`checkbox-finding-${index}-${findingIndex}`}
                                              />
                                              {editedFinding.isPositive ? (
                                                <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200">
                                                  <CheckCircle2 className="h-3 w-3 mr-1" />
                                                  Good Practice
                                                </Badge>
                                              ) : (
                                                <Badge variant="outline" className="bg-red-50 text-red-700 border-red-200">
                                                  <AlertTriangle className="h-3 w-3 mr-1" />
                                                  Schending
                                                </Badge>
                                              )}
                                              <Badge 
                                                variant={
                                                  editedFinding.severity === "critical" ? "destructive" :
                                                  editedFinding.severity === "high" ? "destructive" :
                                                  editedFinding.severity === "medium" ? "default" :
                                                  "secondary"
                                                }
                                              >
                                                {editedFinding.severity}
                                              </Badge>
                                            </div>
                                            <div className="flex gap-1">
                                              <Button
                                                size="icon"
                                                variant="ghost"
                                                className={`h-8 w-8 border-2 ${
                                                  editedFinding.isPositive 
                                                    ? 'border-green-500 hover:border-green-600' 
                                                    : 'border-red-500 hover:border-red-600'
                                                }`}
                                                disabled={transformingFinding?.photoId === photo.id && transformingFinding?.findingIndex === findingIndex}
                                                onClick={async () => {
                                                  // Set loading state
                                                  setTransformingFinding({ photoId: photo.id, findingIndex });
                                                  
                                                  try {
                                                    const response = await apiRequest("POST", "/api/ai/transform-finding", {
                                                      category: editedFinding.category,
                                                      description: editedFinding.description,
                                                      currentIsPositive: editedFinding.isPositive,
                                                      language: 'nl',
                                                    });
                                                    
                                                    const transformed = await response.json();
                                                    
                                                    // Update finding with transformed data
                                                    updateFindingMutation.mutate({
                                                      photoId: photo.id,
                                                      findingIndex,
                                                      updatedFinding: {
                                                        category: transformed.category,
                                                        description: transformed.description,
                                                        isPositive: transformed.isPositive,
                                                      },
                                                    });
                                                    
                                                    toast({
                                                      title: "Finding Transformed",
                                                      description: transformed.isPositive 
                                                        ? "Converted to good practice" 
                                                        : "Converted to violation",
                                                    });
                                                  } catch (error) {
                                                    console.error("Transform finding error:", error);
                                                    toast({
                                                      title: "Transform Failed",
                                                      description: "Could not transform finding. Please try again.",
                                                      variant: "destructive",
                                                    });
                                                  } finally {
                                                    // Clear loading state
                                                    setTransformingFinding(null);
                                                  }
                                                }}
                                                data-testid={`button-flip-${index}-${findingIndex}`}
                                                title={editedFinding.isPositive ? "Omzetten naar schending" : "Omzetten naar goede praktijk"}
                                              >
                                                {transformingFinding?.photoId === photo.id && transformingFinding?.findingIndex === findingIndex ? (
                                                  <Loader2 className="h-4 w-4 animate-spin" />
                                                ) : (
                                                  <RefreshCw className={`h-4 w-4 ${editedFinding.isPositive ? 'text-green-600' : 'text-red-600'}`} />
                                                )}
                                              </Button>
                                              <Button
                                                size="icon"
                                                variant="ghost"
                                                className="h-8 w-8"
                                                onClick={async () => {
                                                  // Record thumbs up for learning
                                                  const hazardKey = `${editedFinding.category}-${editedFinding.description.substring(0, 50)}`;
                                                  const newCount = (hazardLearning[hazardKey] || 0) + 1;
                                                  
                                                  setHazardLearning(prev => ({
                                                    ...prev,
                                                    [hazardKey]: newCount,
                                                  }));
                                                  
                                                  // Auto-select at 5th thumbs-up
                                                  if (newCount === 5) {
                                                    toast({
                                                      title: "Learning Activated",
                                                      description: "This hazard will be prioritized in future reports",
                                                    });
                                                  } else {
                                                    toast({
                                                      title: "Thumbs Up",
                                                      description: `Positive feedback recorded (${newCount}/5)`,
                                                    });
                                                  }
                                                  
                                                  // Save to database for analytics
                                                  try {
                                                    await apiRequest("POST", "/api/ai-feedback", {
                                                      photoUrl: photo.url,
                                                      aiPrediction: [editedFinding],
                                                      userCorrection: [findingIndex.toString()],
                                                      feedbackType: "thumbs_up",
                                                      userId: null, // Will be set by backend if needed
                                                      notes: `Thumbs up for ${editedFinding.category}`,
                                                    });
                                                  } catch (error) {
                                                    console.error("Failed to save feedback:", error);
                                                  }
                                                }}
                                                data-testid={`button-thumbsup-${index}-${findingIndex}`}
                                              >
                                                <ThumbsUp className="h-4 w-4 text-green-600" />
                                              </Button>
                                              <Button
                                                size="icon"
                                                variant="ghost"
                                                className="h-8 w-8"
                                                onClick={async () => {
                                                  toast({
                                                    title: "Thumbs Down",
                                                    description: "Negative feedback recorded",
                                                  });
                                                  
                                                  // Save to database for analytics
                                                  try {
                                                    await apiRequest("POST", "/api/ai-feedback", {
                                                      photoUrl: photo.url,
                                                      aiPrediction: [editedFinding],
                                                      userCorrection: [],
                                                      feedbackType: "thumbs_down",
                                                      userId: null,
                                                      notes: `Thumbs down for ${editedFinding.category}`,
                                                    });
                                                  } catch (error) {
                                                    console.error("Failed to save feedback:", error);
                                                  }
                                                }}
                                                data-testid={`button-thumbsdown-${index}-${findingIndex}`}
                                              >
                                                <ThumbsDown className="h-4 w-4 text-red-600" />
                                              </Button>
                                            </div>
                                          </div>

                                          {/* Editable Type/Category */}
                                          <div className="space-y-1">
                                            <Label htmlFor={`type-${photo.id}-${findingIndex}`} className="text-xs">
                                              Type / Categorie
                                            </Label>
                                            <Input
                                              id={`type-${photo.id}-${findingIndex}`}
                                              value={editedFinding.category}
                                              onChange={(e) => {
                                                // Update local editing state immediately
                                                updateEditingState(photo.id, findingIndex, { category: e.target.value });
                                              }}
                                              onBlur={() => {
                                                // Save to backend on blur if changed from original
                                                if (editedFinding.category !== finding.category) {
                                                  updateFindingMutation.mutate({
                                                    photoId: photo.id,
                                                    findingIndex,
                                                    updatedFinding: { category: editedFinding.category },
                                                  });
                                                }
                                              }}
                                              className="h-8 text-sm"
                                              data-testid={`input-type-${index}-${findingIndex}`}
                                            />
                                          </div>

                                          {/* Editable Severity/Risk */}
                                          <div className="space-y-1">
                                            <Label htmlFor={`severity-${photo.id}-${findingIndex}`} className="text-xs">
                                              Risiconiveau
                                            </Label>
                                            <Select
                                              value={editedFinding.severity}
                                              onValueChange={(value) => {
                                                const newSeverity = value as "low" | "medium" | "high" | "critical";
                                                // Update local editing state immediately
                                                updateEditingState(photo.id, findingIndex, { severity: newSeverity });
                                                // Save to backend immediately
                                                updateFindingMutation.mutate({
                                                  photoId: photo.id,
                                                  findingIndex,
                                                  updatedFinding: { severity: newSeverity },
                                                });
                                              }}
                                            >
                                              <SelectTrigger 
                                                id={`severity-${photo.id}-${findingIndex}`}
                                                className="h-8"
                                                data-testid={`select-severity-${index}-${findingIndex}`}
                                              >
                                                <SelectValue />
                                              </SelectTrigger>
                                              <SelectContent>
                                                <SelectItem value="low">Laag</SelectItem>
                                                <SelectItem value="medium">Gemiddeld</SelectItem>
                                                <SelectItem value="high">Hoog</SelectItem>
                                                <SelectItem value="critical">Kritiek</SelectItem>
                                              </SelectContent>
                                            </Select>
                                          </div>

                                          {/* Editable Description/Location */}
                                          <div className="space-y-1">
                                            <Label htmlFor={`desc-${photo.id}-${findingIndex}`} className="text-xs">
                                              Beschrijving / Locatie
                                            </Label>
                                            <Textarea
                                              id={`desc-${photo.id}-${findingIndex}`}
                                              value={editedFinding.description}
                                              onChange={(e) => {
                                                // Update local editing state immediately
                                                updateEditingState(photo.id, findingIndex, { description: e.target.value });
                                              }}
                                              onBlur={() => {
                                                // Save to backend on blur if changed from original
                                                if (editedFinding.description !== finding.description) {
                                                  updateFindingMutation.mutate({
                                                    photoId: photo.id,
                                                    findingIndex,
                                                    updatedFinding: { description: editedFinding.description },
                                                  });
                                                }
                                              }}
                                              rows={3}
                                              className="text-sm resize-none"
                                              data-testid={`textarea-description-${index}-${findingIndex}`}
                                            />
                                          </div>

                                          {/* Editable Solution */}
                                          <div className="space-y-1">
                                            <Label htmlFor={`solution-${photo.id}-${findingIndex}`} className="text-xs">
                                              Voorgestelde Oplossing
                                            </Label>
                                            <Textarea
                                              id={`solution-${photo.id}-${findingIndex}`}
                                              value={editedFinding.solution || ""}
                                              onChange={(e) => {
                                                // Update local editing state immediately
                                                updateEditingState(photo.id, findingIndex, { solution: e.target.value });
                                              }}
                                              onBlur={() => {
                                                // Save to backend on blur if changed from original
                                                if (editedFinding.solution !== finding.solution) {
                                                  updateFindingMutation.mutate({
                                                    photoId: photo.id,
                                                    findingIndex,
                                                    updatedFinding: { solution: editedFinding.solution },
                                                  });
                                                }
                                              }}
                                              rows={2}
                                              className="text-sm resize-none"
                                              placeholder="Voeg een oplossing toe..."
                                              data-testid={`textarea-solution-${index}-${findingIndex}`}
                                            />
                                          </div>
                                        </div>
                                      );
                                      })}
                                    </div>
                                  ) : (
                                    <div className="bg-muted rounded-md p-3">
                                      <p className="text-sm text-muted-foreground italic">
                                        No findings detected in this photo.
                                      </p>
                                    </div>
                                  )}
                                </div>
                              );
                            })()
                          ) : (
                            <div className="bg-muted rounded-md p-3">
                              <p className="text-sm text-muted-foreground italic">
                                Not yet analyzed. Click "Analyze" to detect findings.
                              </p>
                            </div>
                          )}

                          {/* Editable Caption */}
                          <div className="space-y-1">
                            <Label htmlFor={`caption-${photo.id}`} className="text-sm">
                              Caption / Notes
                            </Label>
                            <input
                              id={`caption-${photo.id}`}
                              type="text"
                              value={photo.caption || ""}
                              onChange={(e) => {
                                // Update local state
                                setAnalyzedPhotos((prev) =>
                                  prev.map((p) =>
                                    p.id === photo.id ? { ...p, caption: e.target.value } : p
                                  )
                                );
                              }}
                              onBlur={(e) => {
                                // Save to backend on blur
                                if (e.target.value !== photo.caption) {
                                  updatePhotoMutation.mutate({
                                    photoId: photo.id,
                                    data: { caption: e.target.value },
                                  });
                                }
                              }}
                              className="w-full px-3 py-2 border rounded-md text-sm"
                              placeholder="Add a caption or notes..."
                              data-testid={`input-caption-${index}`}
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-8">
                  <p className="text-sm text-muted-foreground">
                    No photos available for analysis. Please go back and upload photos.
                  </p>
                </div>
              )}
            </div>
          )}

          {currentStep === "grouping" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <p className="text-sm text-muted-foreground">
                    {selectedPhotoIds.size > 0 
                      ? `${selectedPhotoIds.size} photo(s) selected` 
                      : "Select photos or drag to organize"}
                  </p>
                  {/* Bulk Move Dropdown */}
                  {selectedPhotoIds.size > 0 && (
                    <Select
                      onValueChange={(targetItemId) => {
                        moveBulkPhotosMutation.mutate({
                          photoIds: Array.from(selectedPhotoIds),
                          targetItemId,
                        });
                      }}
                    >
                      <SelectTrigger className="w-48" data-testid="select-bulk-move">
                        <SelectValue placeholder="Move selected to..." />
                      </SelectTrigger>
                      <SelectContent>
                        {reportItems.map((item) => (
                          <SelectItem key={item.id} value={item.id}>
                            {item.title}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </div>
                {/* Create New Section Form - Compact */}
                <div className="flex gap-2">
                  {presetLists && presetLists.length > 0 && (
                    <Select
                      onValueChange={(value) => {
                        // Check if value is a list ID or an item
                        const selectedList = presetLists.find(list => list.id === value);
                        if (selectedList) {
                          // User selected a list header - don't do anything (it's a label)
                          return;
                        }
                        // User selected an item from a list
                        setNewItemTitle(value);
                      }}
                    >
                      <SelectTrigger className="w-48" data-testid="select-predefined-room">
                        <SelectValue placeholder="Quick add section..." />
                      </SelectTrigger>
                      <SelectContent position="popper">
                        {presetLists.map((list) => (
                          <div key={list.id}>
                            <div className="px-2 py-1.5 text-sm font-semibold text-muted-foreground">
                              {list.name}
                            </div>
                            {list.items.map((item) => (
                              <SelectItem key={`${list.id}-${item}`} value={item}>
                                {item}
                              </SelectItem>
                            ))}
                          </div>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                  <Input
                    value={newItemTitle}
                    onChange={(e) => setNewItemTitle(e.target.value)}
                    placeholder="Or type custom name..."
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && newItemTitle.trim()) {
                        e.preventDefault();
                        createItemMutation.mutate({
                          surveyId: createdSurveyId!,
                          title: newItemTitle.trim(),
                        });
                      }
                    }}
                    className="w-64"
                    data-testid="input-new-section"
                  />
                  <Button
                    onClick={() => {
                      if (newItemTitle.trim()) {
                        createItemMutation.mutate({
                          surveyId: createdSurveyId!,
                          title: newItemTitle.trim(),
                        });
                      }
                    }}
                    disabled={!newItemTitle.trim() || createItemMutation.isPending}
                    size="sm"
                    data-testid="button-create-section"
                  >
                    <Plus className="h-4 w-4 mr-1" />
                    Add
                  </Button>
                </div>
              </div>

              {/* Horizontal Scrollable Columns Layout */}
              <div className="overflow-x-auto -mx-6 px-6">
                <div className="flex gap-4 pb-4 min-w-max">
                  {reportItems.map((item) => {
                    const itemPhotos = analyzedPhotos.filter((p) => p.reportItemId === item.id);
                    const isUncategorized = item.title === "Uncategorized Photos";
                    
                    return (
                      <div
                        key={item.id}
                        className="flex-shrink-0 w-80 border rounded-lg overflow-hidden bg-card"
                        data-testid={`section-${item.id}`}
                      >
                        {/* Section Header */}
                        <div className="bg-muted px-4 py-3 flex items-center justify-between border-b">
                          <div className="flex items-center gap-2 min-w-0">
                            {/* Select All Checkbox */}
                            {itemPhotos.length > 0 && (
                              <input
                                type="checkbox"
                                checked={itemPhotos.every(p => selectedPhotoIds.has(p.id))}
                                onChange={(e) => {
                                  const photoIds = itemPhotos.map(p => p.id);
                                  setSelectedPhotoIds(prev => {
                                    const newSet = new Set(prev);
                                    if (e.target.checked) {
                                      photoIds.forEach(id => newSet.add(id));
                                    } else {
                                      photoIds.forEach(id => newSet.delete(id));
                                    }
                                    return newSet;
                                  });
                                }}
                                className="h-4 w-4 rounded"
                                data-testid={`checkbox-select-all-${item.id}`}
                              />
                            )}
                            <h4 className="font-medium truncate">{item.title}</h4>
                            <Badge variant="secondary" className="flex-shrink-0">
                              {itemPhotos.length}
                            </Badge>
                          </div>
                          {!isUncategorized && (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 flex-shrink-0"
                              onClick={() => {
                                if (confirm(`Delete "${item.title}"? Photos move to Uncategorized.`)) {
                                  deleteItemMutation.mutate(item.id);
                                }
                              }}
                              data-testid={`button-delete-section-${item.id}`}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          )}
                        </div>

                        {/* Drop Zone with vertical scroll */}
                        <div
                          className={`p-3 min-h-96 max-h-96 overflow-y-auto transition-colors ${
                            dragOverSection === item.id ? "bg-primary/10" : ""
                          }`}
                          onDragOver={(e) => {
                            e.preventDefault();
                            setDragOverSection(item.id);
                          }}
                          onDragLeave={() => {
                            setDragOverSection(null);
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            const photoId = e.dataTransfer.getData("photoId");
                            if (photoId) {
                              movePhotoMutation.mutate({
                                photoId,
                                targetItemId: item.id,
                              });
                            }
                            setDragOverSection(null);
                          }}
                          data-testid={`dropzone-${item.id}`}
                        >
                          {itemPhotos.length > 0 ? (
                            <div className="space-y-3">
                              {itemPhotos.map((photo) => (
                                <div
                                  key={photo.id}
                                  draggable
                                  onDragStart={(e) => {
                                    e.dataTransfer.setData("photoId", photo.id);
                                    setDraggingPhoto(photo.id);
                                  }}
                                  onDragEnd={() => {
                                    setDraggingPhoto(null);
                                  }}
                                  className={`relative group cursor-move border rounded-lg overflow-hidden transition-all ${
                                    draggingPhoto === photo.id ? "opacity-50" : ""
                                  } ${
                                    selectedPhotoIds.has(photo.id) ? "ring-2 ring-primary" : "hover:border-primary"
                                  }`}
                                  data-testid={`photo-${photo.id}`}
                                >
                                  {/* Checkbox */}
                                  <div className="absolute top-2 left-2 z-10">
                                    <input
                                      type="checkbox"
                                      checked={selectedPhotoIds.has(photo.id)}
                                      onChange={(e) => {
                                        e.stopPropagation();
                                        setSelectedPhotoIds(prev => {
                                          const newSet = new Set(prev);
                                          if (e.target.checked) {
                                            newSet.add(photo.id);
                                          } else {
                                            newSet.delete(photo.id);
                                          }
                                          return newSet;
                                        });
                                      }}
                                      onClick={(e) => e.stopPropagation()}
                                      className="h-5 w-5 rounded border-2 border-white shadow-lg cursor-pointer"
                                      data-testid={`checkbox-photo-${photo.id}`}
                                    />
                                  </div>
                                  
                                  {/* AI Auto-Categorization Badge */}
                                  {(photo as any).metadata && (photo as any).metadata.suggestedSection && (
                                    <div className="absolute top-2 right-2 z-10">
                                      <Badge 
                                        variant="default" 
                                        className="bg-green-600 hover:bg-green-700 text-white shadow-lg text-xs"
                                        title={`AI suggested: ${(photo as any).metadata.suggestedSection}${
                                          (photo as any).metadata.sectionConfidence 
                                            ? ` (${Math.round((photo as any).metadata.sectionConfidence * 100)}% confidence)` 
                                            : ''
                                        }`}
                                      >
                                        <CheckCircle2 className="h-3 w-3 mr-1" />
                                        AI
                                      </Badge>
                                    </div>
                                  )}
                                  
                                  <div className="aspect-video">
                                    <img
                                      src={photo.url}
                                      alt={photo.caption || "Survey photo"}
                                      className="w-full h-full object-cover"
                                    />
                                  </div>
                                  {photo.caption && (
                                    <div className="px-2 py-1 text-xs truncate bg-muted">
                                      {photo.caption}
                                    </div>
                                  )}
                                  <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center pointer-events-none">
                                    <GripVertical className="h-8 w-8 text-white" />
                                  </div>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <div className="h-full flex items-center justify-center text-center py-12 text-sm text-muted-foreground">
                              {dragOverSection === item.id
                                ? "Drop here"
                                : "Empty section\nDrag photos here"}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {currentStep === "contacts" && (
            <div className="space-y-4">
              <div>
                <Label className="text-base">Selecteer Ontvangers</Label>
                <p className="text-sm text-muted-foreground mt-1">
                  Kies welke contacten het rapport via email ontvangen
                </p>
              </div>

              {/* Quick Add from Photo */}
              <div className="border-2 border-dashed rounded-lg p-4 bg-muted/30">
                <div className="flex items-center gap-3">
                  <div className="flex-shrink-0">
                    <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
                      <Camera className="h-5 w-5 text-primary" />
                    </div>
                  </div>
                  <div className="flex-1">
                    <div className="font-medium text-sm">Snel Contact Toevoegen</div>
                    <p className="text-xs text-muted-foreground">
                      Upload foto van visitekaartje of bedrijfswagen
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => contactPhotoInputRef.current?.click()}
                    disabled={extractingContact}
                    data-testid="button-upload-contact-photo"
                  >
                    <UserPlus className="h-4 w-4 mr-2" />
                    {extractingContact ? "Verwerken..." : "Upload Foto"}
                  </Button>
                  <input
                    ref={contactPhotoInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleContactPhotoUpload}
                    className="hidden"
                  />
                </div>
                
                {/* Photo Preview during extraction */}
                {contactPhotoPreview && extractingContact && (
                  <div className="mt-3 flex items-center gap-3 p-2 bg-background rounded border">
                    <img
                      src={contactPhotoPreview}
                      alt="Contact photo"
                      className="h-16 w-16 object-cover rounded"
                    />
                    <div className="flex-1">
                      <div className="text-sm font-medium">AI analyseert foto...</div>
                      <div className="text-xs text-muted-foreground">
                        Extracting naam, email, telefoon & bedrijf
                      </div>
                    </div>
                    <div className="animate-spin h-5 w-5 border-2 border-primary border-t-transparent rounded-full" />
                  </div>
                )}
              </div>

              {/* Search Input */}
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Zoek contacten op naam of email..."
                  value={contactSearchQuery}
                  onChange={(e) => setContactSearchQuery(e.target.value)}
                  className="pl-9"
                  data-testid="input-contact-search"
                />
              </div>
              
              {/* Contact List */}
              {contacts && Array.isArray(contacts) && contacts.length > 0 ? (
                (() => {
                  const filteredContacts = contacts.filter((contact: any) => {
                    if (!contactSearchQuery) return true;
                    const query = contactSearchQuery.toLowerCase();
                    return (
                      contact.name?.toLowerCase().includes(query) ||
                      contact.email?.toLowerCase().includes(query) ||
                      contact.company?.toLowerCase().includes(query)
                    );
                  });
                  
                  return filteredContacts.length > 0 ? (
                    <>
                      <div className="space-y-2 border rounded-lg p-4 max-h-96 overflow-y-auto">
                        {filteredContacts.map((contact: any) => (
                          <label
                            key={contact.id}
                            className="flex items-center gap-3 p-3 hover-elevate rounded-md cursor-pointer transition-all border border-transparent hover:border-border"
                            data-testid={`contact-item-${contact.id}`}
                          >
                            <input
                              type="checkbox"
                              checked={selectedContacts.includes(contact.id)}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setSelectedContacts((prev) => [...prev, contact.id]);
                                } else {
                                  setSelectedContacts((prev) => prev.filter((id) => id !== contact.id));
                                }
                              }}
                              className="h-4 w-4"
                            />
                            <div className="flex-1 min-w-0">
                              <div className="font-medium truncate">{contact.name}</div>
                              <div className="text-sm text-muted-foreground truncate">{contact.email}</div>
                              {contact.company && (
                                <div className="text-xs text-muted-foreground truncate mt-0.5">
                                  {contact.company}
                                </div>
                              )}
                            </div>
                            {contact.phone && (
                              <div className="text-xs text-muted-foreground hidden md:block">
                                {contact.phone}
                              </div>
                            )}
                          </label>
                        ))}
                      </div>
                      {contactSearchQuery && (
                        <div className="text-xs text-muted-foreground">
                          {filteredContacts.length} van {contacts.length} contacten
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="text-center py-8 border rounded-lg">
                      <p className="text-sm text-muted-foreground">
                        Geen contacten gevonden voor "{contactSearchQuery}"
                      </p>
                    </div>
                  );
                })()
              ) : (
                <div className="text-center py-8 border rounded-lg">
                  <p className="text-sm text-muted-foreground">
                    Geen contacten gevonden. Voeg eerst contacten toe.
                  </p>
                </div>
              )}
              
              {selectedContacts.length > 0 && (
                <div className="flex items-center gap-2 text-sm bg-primary/10 text-primary px-3 py-2 rounded-md">
                  <CheckCircle2 className="h-4 w-4" />
                  <span className="font-medium">{selectedContacts.length} ontvanger(s) geselecteerd</span>
                </div>
              )}
            </div>
          )}

          {currentStep === "preview" && (
            <div className="space-y-4">
              <div className="text-center py-3">
                <h3 className="text-lg font-medium mb-1">PDF Rapport Voorbeeld</h3>
                <p className="text-sm text-muted-foreground">
                  Bekijk hoe het rapport eruit zal zien voordat je het verstuurt
                </p>
              </div>
              
              {/* Report Header Summary */}
              <div className="border rounded-lg p-3 space-y-2 bg-card">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-medium">Rapport Informatie</h4>
                  <Badge variant="secondary" className="text-xs">{selectedReportType?.displayName}</Badge>
                </div>
                <div className="grid grid-cols-4 gap-2 text-xs">
                  <div>
                    <span className="text-muted-foreground">Project</span>
                    <div className="font-medium truncate">{selectedProject?.name}</div>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Datum</span>
                    <div className="font-medium">{new Date().toLocaleDateString('nl-NL')}</div>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Foto's</span>
                    <div className="font-medium">{analyzedPhotos.length}</div>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Ontvangers</span>
                    <div className="font-medium">{selectedContacts.length}</div>
                  </div>
                </div>
              </div>

              {/* PDF Preview */}
              {pdfPreviewError ? (
                <div className="border-2 border-destructive rounded-lg p-8 text-center bg-destructive/10">
                  <AlertTriangle className="h-16 w-16 mx-auto mb-4 text-destructive" />
                  <p className="text-lg font-medium mb-2 text-destructive">PDF Preview Fout</p>
                  <p className="text-sm text-muted-foreground mb-6">
                    {pdfPreviewError}
                  </p>
                  <div className="flex gap-2 justify-center">
                    <Button
                      variant="outline"
                      onClick={() => {
                        setPdfPreviewError(null);
                        // Retry loading
                        if (previewTemplateId && createdSurveyId) {
                          window.location.reload();
                        }
                      }}
                      data-testid="button-retry-pdf"
                    >
                      Opnieuw proberen
                    </Button>
                    <Button
                      onClick={() => window.open(`/api/surveys-v2/${createdSurveyId}/preview-pdf?templateId=${previewTemplateId}`, '_blank')}
                      data-testid="button-open-pdf-error"
                    >
                      <svg className="h-4 w-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                      </svg>
                      Open in nieuw tabblad
                    </Button>
                  </div>
                </div>
              ) : isLoadingClient || isLoadingTemplates ? (
                <div className="border rounded-lg p-8 text-center bg-muted/30">
                  <div className="animate-spin h-12 w-12 mx-auto mb-4 border-4 border-primary border-t-transparent rounded-full" />
                  <p className="text-sm text-muted-foreground">
                    PDF Preview laden...
                  </p>
                </div>
              ) : previewTemplateId && createdSurveyId ? (
                <div className="border-2 border-primary rounded-lg overflow-hidden bg-card">
                  <div className="bg-primary text-primary-foreground px-4 py-3 border-b flex items-center justify-between">
                    <h4 className="font-medium">PDF Voorbeeld</h4>
                    <div className="flex items-center gap-2">
                      <Badge variant="secondary" className="bg-primary-foreground/20 text-primary-foreground">
                        Template: {reportTemplates?.find(t => t.id === previewTemplateId)?.name || 'Standaard'}
                      </Badge>
                      <Button
                        size="sm"
                        variant="secondary"
                        className="bg-primary-foreground/20 text-primary-foreground hover:bg-primary-foreground/30"
                        onClick={() => window.open(`/api/surveys-v2/${createdSurveyId}/preview-pdf?templateId=${previewTemplateId}`, '_blank')}
                        data-testid="button-open-pdf"
                      >
                        <svg className="h-4 w-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                        </svg>
                        Open in nieuw tabblad
                      </Button>
                    </div>
                  </div>
                  <div className="relative w-full bg-white dark:bg-zinc-900" style={{ height: "600px" }}>
                    <object
                      data={`/api/surveys-v2/${createdSurveyId}/preview-pdf?templateId=${previewTemplateId}#view=FitH`}
                      type="application/pdf"
                      className="w-full h-full"
                    >
                      <div className="flex flex-col items-center justify-center h-full p-8 text-center">
                        <AlertTriangle className="h-16 w-16 mb-4 text-muted-foreground" />
                        <p className="text-lg font-medium mb-2">PDF Preview niet beschikbaar in browser</p>
                        <p className="text-sm text-muted-foreground mb-6">
                          Je browser ondersteunt geen inline PDF weergave. Klik op de knop hierboven om het PDF rapport in een nieuw tabblad te openen.
                        </p>
                        <Button
                          onClick={() => window.open(`/api/surveys-v2/${createdSurveyId}/preview-pdf?templateId=${previewTemplateId}`, '_blank')}
                          data-testid="button-open-pdf-fallback"
                        >
                          <svg className="h-4 w-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                          </svg>
                          Open PDF in nieuw tabblad
                        </Button>
                      </div>
                    </object>
                  </div>
                </div>
              ) : (
                <div className="border rounded-lg p-8 text-center bg-muted/30">
                  <AlertTriangle className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
                  <p className="text-sm text-muted-foreground">
                    Geen PDF template beschikbaar voor preview.
                  </p>
                  <p className="text-xs text-muted-foreground mt-2">
                    Configureer een default PDF template voor deze client om een voorbeeld te zien.
                  </p>
                </div>
              )}
            </div>
          )}

          {currentStep === "generate" && (
            <div className="space-y-6">
              <div className="text-center py-6">
                <h3 className="text-lg font-medium mb-2">Report Ready!</h3>
                <p className="text-sm text-muted-foreground">
                  Your report with {analyzedPhotos.length} analyzed photos is ready to generate.
                </p>
              </div>
              
              <div className="border rounded-lg p-4 space-y-3 bg-muted/30">
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Project:</span>
                  <span className="font-medium">{selectedProject?.name}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Report Type:</span>
                  <span className="font-medium">{selectedReportType?.displayName}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Photos:</span>
                  <span className="font-medium">{analyzedPhotos.length}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Recipients:</span>
                  <span className="font-medium">{selectedContacts.length} contacts</span>
                </div>
              </div>
              
              <div className="flex flex-col gap-2">
                <Button 
                  size="lg" 
                  className="w-full"
                  onClick={() => {
                    toast({
                      title: "PDF Generation",
                      description: "PDF generation and email delivery will be implemented in the next step.",
                    });
                  }}
                  data-testid="button-generate-pdf"
                >
                  Generate PDF & Send Report
                </Button>
                <p className="text-xs text-center text-muted-foreground">
                  The PDF will be generated and sent to all selected contacts
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Navigation Footer */}
        <div className="flex items-center justify-between pt-4 border-t">
          <Button
            variant="outline"
            onClick={handleBack}
            disabled={!canGoBack || createSurveyMutation.isPending}
            data-testid="button-back"
          >
            <ChevronLeft className="h-4 w-4 mr-2" />
            Back
          </Button>

          <div className="flex gap-2">
            <Button variant="ghost" onClick={handleClose} disabled={createSurveyMutation.isPending || finishSurveyMutation.isPending} data-testid="button-cancel">
              Cancel
            </Button>
            {currentStep === "generate" ? (
              <Button 
                onClick={() => finishSurveyMutation.mutate()} 
                disabled={finishSurveyMutation.isPending}
                data-testid="button-finish"
              >
                {finishSurveyMutation.isPending ? "Saving Report..." : "Finish & Save Report"}
              </Button>
            ) : (
              <Button 
                onClick={handleNext} 
                disabled={!canGoNext || createSurveyMutation.isPending} 
                data-testid="button-next"
              >
                {createSurveyMutation.isPending ? "Creating Survey..." : "Next"}
                {!createSurveyMutation.isPending && <ChevronRight className="h-4 w-4 ml-2" />}
              </Button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
