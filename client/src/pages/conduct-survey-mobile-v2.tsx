import { useState, useRef, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { Camera, ImagePlus, Loader2, WifiOff, Wifi, ThumbsUp, ThumbsDown, Plus, X, ChevronRight, ChevronLeft, Check, RefreshCw, Settings, Sparkles, CheckSquare, ArrowLeft, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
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
  markSurveyAsSyncFailedV2,
  resetSyncErrorV2,
  getUnsyncedSurveysV2,
  OfflineSurveyV2,
  OfflinePhotoV2,
  cacheTemplate,
  getCachedTemplate
} from "@/lib/offline-storage";
import { SyncStatusDialog } from "@/components/SyncStatusDialog";

type Project = {
  id: string;
  name: string;
  clientId: string;
  aiDomainId?: string | null;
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

// Add Contact Dialog Component
function AddContactDialog({ projectId, onContactAdded }: { projectId: string; onContactAdded: () => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [role, setRole] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(false);
  const [checkingDuplicates, setCheckingDuplicates] = useState(false);
  const [duplicates, setDuplicates] = useState<any[]>([]);
  const { toast } = useToast();

  // Check for duplicates as user types
  useEffect(() => {
    const hasName = name && name.trim().length >= 3;
    const hasEmail = email && email.trim().length > 0;
    const hasPhone = phone && phone.trim().length > 0;

    if (!hasName && !hasEmail && !hasPhone) {
      setDuplicates([]);
      return;
    }

    const timeoutId = setTimeout(async () => {
      setCheckingDuplicates(true);
      try {
        const response = await apiRequest("POST", "/api/contacts/check-duplicates", {
          name: hasName ? name.trim() : undefined,
          email: hasEmail ? email.trim() : undefined,
          phone: hasPhone ? phone.trim() : undefined,
        });
        const matches = await response.json();
        setDuplicates(matches);
      } catch (error) {
        console.error("Failed to check duplicates:", error);
        setDuplicates([]);
      } finally {
        setCheckingDuplicates(false);
      }
    }, 500);

    return () => clearTimeout(timeoutId);
  }, [name, email, phone]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!name.trim()) {
      toast({
        title: "Error",
        description: "Name is required",
        variant: "destructive",
      });
      return;
    }

    // Check for email duplicates
    if (duplicates.some(d => d.matchType === 'email')) {
      toast({
        title: "Duplicate email detected",
        description: "A contact with this email already exists",
        variant: "destructive",
      });
      return;
    }

    setLoading(true);
    try {
      await apiRequest('POST', `/api/contacts`, {
        name: name.trim(),
        role: role.trim() || null,
        email: email.trim() || null,
        phone: phone.trim() || null,
        projectId: projectId,
      });

      toast({
        title: "Success",
        description: "Contact added successfully",
      });

      // Reset form
      setName("");
      setRole("");
      setEmail("");
      setPhone("");
      setDuplicates([]);
      setOpen(false);
      
      // Notify parent to refresh contacts
      onContactAdded();
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to add contact",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="icon" variant="ghost" className="h-8 w-8" data-testid="button-add-contact">
          <Plus className="h-4 w-4" />
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Add Contact</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label htmlFor="name">Name *</Label>
            <Input
              id="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="John Doe"
              required
              data-testid="input-contact-name"
            />
          </div>
          <div>
            <Label htmlFor="role">Role</Label>
            <Input
              id="role"
              value={role}
              onChange={(e) => setRole(e.target.value)}
              placeholder="Safety Manager"
              data-testid="input-contact-role"
            />
          </div>
          <div>
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="john@example.com"
              data-testid="input-contact-email"
            />
          </div>
          <div>
            <Label htmlFor="phone">Phone</Label>
            <Input
              id="phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+32 123 456 789"
              data-testid="input-contact-phone"
            />
          </div>
          
          {/* Duplicate warning */}
          {(checkingDuplicates || duplicates.length > 0) && (
            <div className="border border-amber-500 bg-amber-50 dark:bg-amber-950/20 rounded-md p-3">
              <div className="flex items-center gap-2 mb-2">
                <AlertCircle className="h-4 w-4 text-amber-600" />
                <span className="font-medium text-sm">
                  {checkingDuplicates 
                    ? "Checking for duplicates..." 
                    : `${duplicates.length} Similar Contact${duplicates.length > 1 ? 's' : ''} Found`}
                </span>
              </div>
              {duplicates.length > 0 && (
                <div className="space-y-2">
                  {duplicates.map((match: any, idx: number) => (
                    <div key={idx} className="text-xs bg-white dark:bg-gray-900 rounded p-2 border">
                      <div className="font-medium">{match.contact.name}</div>
                      <div className="text-muted-foreground">{match.contact.email}</div>
                      <span className="inline-block mt-1 px-2 py-0.5 rounded bg-destructive/20 text-destructive text-xs">
                        {match.matchType === 'email' && 'Same Email'}
                        {match.matchType === 'phone' && 'Same Phone'}
                        {match.matchType === 'name' && `${match.similarity}% match`}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
          
          <div className="flex gap-2 justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
              disabled={loading}
              data-testid="button-cancel"
            >
              Cancel
            </Button>
            <Button type="submit" disabled={loading} data-testid="button-submit">
              {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Add Contact
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// Manual Template Mode Component
function ManualTemplateContent({
  templateData,
  templateLoading,
  selectedTextIds,
  setSelectedTextIds,
  expandedSubjects,
  setExpandedSubjects,
  expandedSubsections,
  setExpandedSubsections,
  selectedContactIds,
  setSelectedContactIds,
  contacts,
  projectId,
  surveyId,
}: {
  templateData: any;
  templateLoading: boolean;
  selectedTextIds: string[];
  setSelectedTextIds: (ids: string[]) => void;
  expandedSubjects: string[];
  setExpandedSubjects: (ids: string[]) => void;
  expandedSubsections: string[];
  setExpandedSubsections: (ids: string[]) => void;
  selectedContactIds: string[];
  setSelectedContactIds: (ids: string[]) => void;
  contacts: any[];
  projectId: string;
  surveyId: string;
}) {
  const { toast } = useToast();
  const [location, navigate] = useLocation();
  const [isSubmitting, setIsSubmitting] = useState(false);
  
  // Track photos by item ID (can be textId, subsectionId, or subjectId)
  const [itemPhotos, setItemPhotos] = useState<Map<string, PhotoData[]>>(new Map());
  
  // File input ref and target tracking for Manual Template Mode
  const manualTemplateFileInputRef = useRef<HTMLInputElement>(null);
  const [currentPhotoTarget, setCurrentPhotoTarget] = useState<string | null>(null);
  const [isCamera, setIsCamera] = useState(false);
  
  // Handle file input change
  const handleManualTemplateFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || !currentPhotoTarget) return;
    
    const itemId = currentPhotoTarget;
    const currentPhotos = itemPhotos.get(itemId) || [];
    
    if (currentPhotos.length >= 10) {
      toast({
        title: "Maximum photos reached",
        description: "You can only add up to 10 photos per item",
        variant: "destructive",
      });
      return;
    }
    
    const newPhotos: PhotoData[] = [];
    const limit = isCamera ? 1 : Math.min(files.length, 10 - currentPhotos.length);
    
    for (let i = 0; i < limit; i++) {
      const file = files[i];
      const photoId = `photo-${Date.now()}-${Math.random()}-${i}`;
      const url = URL.createObjectURL(file);
      newPhotos.push({ 
        id: photoId, 
        url, 
        blob: file,
        aiAnalyzing: false,
        aiViolations: [],
        selectedViolationIndices: [],
        autoSelectedIndices: [],
        customViolations: [],
      });
    }
    
    setItemPhotos(prev => {
      const updated = new Map(prev);
      updated.set(itemId, [...currentPhotos, ...newPhotos]);
      return updated;
    });
    
    // Reset the input
    if (manualTemplateFileInputRef.current) {
      manualTemplateFileInputRef.current.value = '';
    }
    setCurrentPhotoTarget(null);
  };
  
  // Handle file selection from gallery
  const handleFileSelect = (itemId: string) => {
    setCurrentPhotoTarget(itemId);
    setIsCamera(false);
    manualTemplateFileInputRef.current?.click();
  };
  
  // Handle camera capture
  const handleCameraCapture = (itemId: string) => {
    setCurrentPhotoTarget(itemId);
    setIsCamera(true);
    if (manualTemplateFileInputRef.current) {
      manualTemplateFileInputRef.current.setAttribute('capture', 'environment');
    }
    manualTemplateFileInputRef.current?.click();
  };
  
  // Delete photo
  const deletePhoto = (itemId: string, photoIndex: number) => {
    const photos = itemPhotos.get(itemId) || [];
    const photo = photos[photoIndex];
    if (photo) {
      URL.revokeObjectURL(photo.url);
    }
    
    setItemPhotos(prev => {
      const updated = new Map(prev);
      const remaining = photos.filter((_, i) => i !== photoIndex);
      if (remaining.length === 0) {
        updated.delete(itemId);
      } else {
        updated.set(itemId, remaining);
      }
      return updated;
    });
  };

  // Calculate score based on selected texts
  const calculateScore = () => {
    if (!templateData?.subjects || !templateData?.template?.clientScoringConfig) {
      return null;
    }

    const scoringConfig = templateData.template.clientScoringConfig;
    let totalScore = 0;
    let totalWeight = 0;

    // Iterate through all texts and calculate weighted score
    templateData.subjects.forEach((subject: any) => {
      subject.subsections?.forEach((subsection: any) => {
        subsection.texts?.forEach((text: any) => {
          if (selectedTextIds.includes(text.id)) {
            const weight = text.weight || 1;
            totalWeight += weight;
            totalScore += (text.score || 0) * weight;
          }
        });
      });
    });

    if (totalWeight === 0) return null;

    const avgScore = totalScore / totalWeight;

    // Determine rating based on score and config
    let rating = 'Excellent';
    if (avgScore < scoringConfig.bad) {
      rating = 'Bad';
    } else if (avgScore < scoringConfig.medium) {
      rating = 'Medium';
    } else if (avgScore < scoringConfig.good) {
      rating = 'Good';
    }

    return { avgScore: avgScore.toFixed(1), rating };
  };

  const scoreData = calculateScore();

  const handleTextToggle = (textId: string) => {
    if (selectedTextIds.includes(textId)) {
      setSelectedTextIds(selectedTextIds.filter(id => id !== textId));
    } else {
      setSelectedTextIds([...selectedTextIds, textId]);
    }
  };

  const handleSubjectToggle = (subjectId: string) => {
    if (expandedSubjects.includes(subjectId)) {
      setExpandedSubjects(expandedSubjects.filter(id => id !== subjectId));
    } else {
      setExpandedSubjects([...expandedSubjects, subjectId]);
    }
  };

  const handleSubsectionToggle = (subsectionId: string) => {
    if (expandedSubsections.includes(subsectionId)) {
      setExpandedSubsections(expandedSubsections.filter(id => id !== subsectionId));
    } else {
      setExpandedSubsections([...expandedSubsections, subsectionId]);
    }
  };

  const handleSubmit = async () => {
    console.log('[DEBUG] handleSubmit called');
    console.log('[DEBUG] selectedTextIds.length:', selectedTextIds.length);
    console.log('[DEBUG] itemPhotos.size:', itemPhotos.size);
    console.log('[DEBUG] itemPhotos keys:', Array.from(itemPhotos.keys()));
    
    if (selectedTextIds.length === 0 && itemPhotos.size === 0) {
      toast({
        title: "No content to submit",
        description: "Please select at least one item or add photos",
        variant: "destructive",
      });
      return;
    }

    if (!templateData?.template?.id) {
      toast({
        title: "Configuration Error",
        description: "Template data is malformed. Please refresh and try again.",
        variant: "destructive",
      });
      return;
    }

    setIsSubmitting(true);
    try {
      // Convert selectedContactIds to contactsPresent format
      const contactsPresentData = selectedContactIds.map(contactId => ({
        contactId,
        wasPresent: true
      }));
      
      // Step 1: Create or update the survey
      // Check if this is an assigned survey by looking at URL params
      const urlParams = new URLSearchParams(window.location.search);
      const hasAssignedSurveyId = urlParams.has('surveyId');
      
      let survey;
      if (hasAssignedSurveyId) {
        // Update existing assigned survey
        const surveyResponse = await apiRequest('PATCH', `/api/surveys-v2/${surveyId}`, {
          selectedContactIds,
          contactsPresent: contactsPresentData,
          status: 'completed',
          notes: '',
        });
        survey = await surveyResponse.json();
        console.log('[MANUAL-TEMPLATE] Updated assigned survey:', survey.id);
      } else {
        // Create new survey
        const surveyResponse = await apiRequest('POST', '/api/surveys-v2', {
          projectId,
          aiLanguage: 'nl',
          surveyMode: 'manual-template',
          templateId: templateData.template.id,
          selectedContactIds,
          contactsPresent: contactsPresentData,
          status: 'completed',
          notes: '',
        });
        survey = await surveyResponse.json();
        console.log('[MANUAL-TEMPLATE] Created survey:', survey.id);
      }

      // Step 2: Build a map of subsectionId -> {textIds, photoUrls}
      // This handles:
      // - Photos attached to texts (grouped by their subsection)
      // - Photos attached to subsections (directly)
      // - Photos attached to subjects (distributed to all subsections under that subject)
      
      interface SubsectionData {
        textIds: string[];
        photos: PhotoData[];
      }
      
      const subsectionDataMap = new Map<string, SubsectionData>();
      
      // Helper to ensure subsection entry exists
      const ensureSubsection = (subsectionId: string) => {
        if (!subsectionDataMap.has(subsectionId)) {
          subsectionDataMap.set(subsectionId, { textIds: [], photos: [] });
        }
        return subsectionDataMap.get(subsectionId)!;
      };
      
      // Process selected texts
      templateData.subjects.forEach((subject: any) => {
        subject.subsections?.forEach((subsection: any) => {
          subsection.texts?.forEach((text: any) => {
            if (selectedTextIds.includes(text.id)) {
              const data = ensureSubsection(subsection.id);
              data.textIds.push(text.id);
            }
            
            // Photos attached to this text
            const textPhotos = itemPhotos.get(text.id);
            if (textPhotos && textPhotos.length > 0) {
              const data = ensureSubsection(subsection.id);
              data.photos.push(...textPhotos);
            }
          });
          
          // Photos attached directly to this subsection
          const subsectionPhotos = itemPhotos.get(subsection.id);
          if (subsectionPhotos && subsectionPhotos.length > 0) {
            const data = ensureSubsection(subsection.id);
            data.photos.push(...subsectionPhotos);
          }
        });
        
        // Photos attached to subject - add to ALL subsections under this subject
        const subjectPhotos = itemPhotos.get(subject.id);
        if (subjectPhotos && subjectPhotos.length > 0) {
          subject.subsections?.forEach((subsection: any) => {
            const data = ensureSubsection(subsection.id);
            data.photos.push(...subjectPhotos);
          });
        }
      });

      // Step 3: Upload all photos and build responses with photoUrls
      console.log(`[MANUAL-TEMPLATE] Processing ${subsectionDataMap.size} subsections...`);
      
      const templateResponses = [];
      
      for (const [subsectionId, data] of Array.from(subsectionDataMap.entries())) {
        const photoUrls: string[] = [];
        
        // Upload photos for this subsection
        if (data.photos.length > 0) {
          console.log(`[MANUAL-TEMPLATE] Uploading ${data.photos.length} photos for subsection ${subsectionId}...`);
          
          for (const photo of data.photos) {
            const formData = new FormData();
            formData.append('photo', photo.blob);
            
            const response = await fetch(`/api/surveys-v2/${survey.id}/upload-photo`, {
              method: 'POST',
              body: formData,
            });
            
            if (!response.ok) {
              throw new Error(`Failed to upload photo ${photo.id}`);
            }
            
            const result = await response.json();
            photoUrls.push(result.photoUrl);
          }
        }
        
        // Create response with both textIds and photoUrls
        templateResponses.push({
          subsectionId,
          selectedTextIds: data.textIds,
          photoUrls,
          status: 'completed',
        });
      }

      if (templateResponses.length > 0) {
        await apiRequest('POST', `/api/surveys-v2/${survey.id}/template-responses`, templateResponses);
        console.log('[MANUAL-TEMPLATE] Created template responses with photos');
      }

      // Count total photos
      const totalPhotos = templateResponses.reduce((sum, response) => sum + (response.photoUrls?.length || 0), 0);

      toast({
        title: "Survey created",
        description: `Your manual template survey has been created successfully${totalPhotos > 0 ? ` with ${totalPhotos} photo(s)` : ''}`,
      });

      navigate('/');
    } catch (error) {
      console.error('Error creating survey:', error);
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to create survey. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (templateLoading) {
    return (
      <Card>
        <CardContent className="p-8 flex flex-col items-center justify-center gap-4">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="text-sm text-muted-foreground">Loading template...</p>
        </CardContent>
      </Card>
    );
  }

  if (!templateData?.subjects || templateData.subjects.length === 0) {
    return (
      <Card>
        <CardContent className="p-8 flex flex-col items-center justify-center gap-4">
          <p className="text-sm text-muted-foreground">No template data available</p>
        </CardContent>
      </Card>
    );
  }

  // Render photo section for any item
  const renderPhotoSection = (itemId: string, label: string) => {
    const photos = itemPhotos.get(itemId) || [];
    
    return (
      <div className="mt-3 pl-6 space-y-2">
        <div className="flex items-center gap-2">
          <p className="text-xs font-medium text-muted-foreground">{label} Photos ({photos.length}/10)</p>
        </div>
        
        {/* Photo Upload Buttons */}
        {photos.length < 10 && (
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => handleCameraCapture(itemId)}
              className="flex-1"
              data-testid={`button-camera-${itemId}`}
            >
              <Camera className="h-3 w-3 mr-1" />
              Camera
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => handleFileSelect(itemId)}
              className="flex-1"
              data-testid={`button-gallery-${itemId}`}
            >
              <ImagePlus className="h-3 w-3 mr-1" />
              Gallery
            </Button>
          </div>
        )}
        
        {/* Photo Grid */}
        {photos.length > 0 && (
          <div className="grid grid-cols-3 gap-2">
            {photos.map((photo, index) => (
              <div key={photo.id} className="relative aspect-[4/3]">
                <img
                  src={photo.url}
                  alt={`${label} ${index + 1}`}
                  className="w-full h-full object-cover rounded"
                  data-testid={`img-photo-${itemId}-${index}`}
                />
                <Button
                  size="icon"
                  variant="destructive"
                  className="absolute top-0.5 right-0.5 h-5 w-5"
                  onClick={() => deletePhoto(itemId, index)}
                  data-testid={`button-delete-photo-${itemId}-${index}`}
                >
                  <X className="h-3 w-3" />
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Score Display */}
      {scoreData && (
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Current Score</p>
                <p className="text-2xl font-bold">{scoreData.avgScore}</p>
              </div>
              <Badge 
                variant={
                  scoreData.rating === 'Excellent' ? 'default' :
                  scoreData.rating === 'Good' ? 'default' :
                  scoreData.rating === 'Medium' ? 'secondary' :
                  'destructive'
                }
                className="text-lg px-4 py-1"
              >
                {scoreData.rating}
              </Badge>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Template Selection with hierarchical photos */}
      <Card>
        <CardHeader>
          <CardTitle>Select Items ({selectedTextIds.length} selected)</CardTitle>
        </CardHeader>
        <CardContent>
          <Accordion type="multiple" value={expandedSubjects} onValueChange={setExpandedSubjects}>
            {templateData.subjects.map((subject: any) => {
              const hasSubsections = subject.subsections && subject.subsections.length > 0;
              
              return (
                <AccordionItem key={subject.id} value={subject.id}>
                  <AccordionTrigger className="text-left">
                    <span className="font-semibold">{subject.name}</span>
                  </AccordionTrigger>
                  <AccordionContent>
                    {hasSubsections ? (
                      <Accordion type="multiple" value={expandedSubsections} onValueChange={setExpandedSubsections}>
                        {subject.subsections.map((subsection: any) => {
                          const hasTexts = subsection.texts && subsection.texts.length > 0;
                          
                          return (
                            <AccordionItem key={subsection.id} value={subsection.id} className="border-l-2 ml-2 pl-2">
                              <AccordionTrigger className="text-left text-sm">
                                {subsection.name}
                              </AccordionTrigger>
                              <AccordionContent>
                                {hasTexts ? (
                                  <div className="space-y-4 ml-2">
                                    {subsection.texts.map((text: any) => (
                                      <div key={text.id}>
                                        <label 
                                          className={`flex items-start gap-3 p-2 rounded ${text.autoShow ? 'opacity-75' : 'hover-elevate cursor-pointer'}`}
                                          htmlFor={`checkbox-text-${text.id}`}
                                        >
                                          <Checkbox
                                            id={`checkbox-text-${text.id}`}
                                            checked={selectedTextIds.includes(text.id)}
                                            onCheckedChange={() => !text.autoShow && handleTextToggle(text.id)}
                                            disabled={text.autoShow}
                                            className="mt-1"
                                            data-testid={`checkbox-text-${text.id}`}
                                          />
                                          <div className="flex-1 min-w-0">
                                            <div className="flex items-center gap-2">
                                              <div 
                                                className={`w-3 h-3 rounded-full flex-shrink-0 ${
                                                  text.status === 'ok' ? 'bg-green-500' : 
                                                  text.status === 'not-ok' ? 'bg-red-500' : 
                                                  'bg-gray-400'
                                                }`}
                                                title={text.status === 'ok' ? 'OK' : text.status === 'not-ok' ? 'Not OK' : 'Neutral'}
                                              />
                                              <p className="text-sm leading-relaxed flex-1">{text.text}</p>
                                            </div>
                                            <div className="flex gap-1 mt-1">
                                              {text.autoShow && (
                                                <Badge variant="default" className="text-xs">
                                                  Auto-show
                                                </Badge>
                                              )}
                                              {text.score !== undefined && (
                                                <Badge variant="outline" className="text-xs">
                                                  Score: {text.score}
                                                </Badge>
                                              )}
                                            </div>
                                          </div>
                                        </label>
                                        {/* Photos under text */}
                                        {renderPhotoSection(text.id, text.text.substring(0, 20))}
                                      </div>
                                    ))}
                                  </div>
                                ) : (
                                  /* No texts - photos go under subsection */
                                  renderPhotoSection(subsection.id, subsection.name)
                                )}
                              </AccordionContent>
                            </AccordionItem>
                          );
                        })}
                      </Accordion>
                    ) : (
                      /* No subsections - photos go directly under subject */
                      renderPhotoSection(subject.id, subject.name)
                    )}
                  </AccordionContent>
                </AccordionItem>
              );
            })}
          </Accordion>
        </CardContent>
      </Card>

      {/* Contact Selection */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>Select Contacts ({selectedContactIds.length} selected)</CardTitle>
            <AddContactDialog 
              projectId={projectId}
              onContactAdded={() => {
                queryClient.invalidateQueries({ queryKey: [`/api/contacts?projectId=${projectId}&limit=100`] });
              }}
            />
          </div>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            {contacts.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-4">
                No contacts available for this project
              </p>
            ) : (
              contacts.map((contact) => (
                <label
                  key={contact.id}
                  className="flex items-center gap-3 p-2 rounded hover-elevate cursor-pointer"
                  htmlFor={`checkbox-contact-${contact.id}`}
                  data-testid={`contact-item-${contact.id}`}
                >
                  <Checkbox
                    id={`checkbox-contact-${contact.id}`}
                    checked={selectedContactIds.includes(contact.id)}
                    onCheckedChange={() => {
                      if (selectedContactIds.includes(contact.id)) {
                        setSelectedContactIds(selectedContactIds.filter(id => id !== contact.id));
                      } else {
                        setSelectedContactIds([...selectedContactIds, contact.id]);
                      }
                    }}
                  />
                  <div className="flex-1">
                    <p className="font-medium">{contact.name}</p>
                    <p className="text-xs text-muted-foreground">{contact.role}</p>
                  </div>
                </label>
              ))
            )}
          </div>
        </CardContent>
      </Card>

      {/* Submit Button */}
      <div className="sticky bottom-0 z-10 bg-background border-t pt-4 pb-4 px-4">
        <Button
          onClick={handleSubmit}
          disabled={isSubmitting || (selectedTextIds.length === 0 && itemPhotos.size === 0)}
          className="w-full"
          size="lg"
          data-testid="button-submit-survey"
        >
          {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          Create Survey
        </Button>
        {selectedTextIds.length === 0 && itemPhotos.size === 0 && !isSubmitting && (
          <p className="text-xs text-muted-foreground text-center mt-2">
            Select at least one item or add photos to continue
          </p>
        )}
      </div>

      {/* Hidden file input for photo uploads */}
      <input
        ref={manualTemplateFileInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={handleManualTemplateFileChange}
        data-testid="input-manual-template-file"
      />
    </div>
  );
}

// AI+Template Mapping Component
function AITemplateMapping({
  sitePhotos,
  templateData,
  aiLanguage,
  mappings,
  setMappings,
  onSubmit,
  isSubmitting,
}: {
  sitePhotos: PhotoData[];
  templateData: any;
  aiLanguage: 'nl' | 'fr' | 'both';
  mappings: Array<{ violationId: string; photoId: string; originalIdx: number; textId: string; violationText: string }>;
  setMappings: React.Dispatch<React.SetStateAction<Array<{ violationId: string; photoId: string; originalIdx: number; textId: string; violationText: string }>>>;
  onSubmit: (mappings: Array<{ violationId: string; photoId: string; originalIdx: number; textId: string; violationText: string }>) => void;
  isSubmitting: boolean;
}) {
  
  // Collect all violations from all photos
  const allViolations = sitePhotos.flatMap((photo) =>
    photo.aiViolations
      .map((violation, originalIdx) => {
        if (!photo.selectedViolationIndices.includes(originalIdx)) return null;
        return {
          id: `${photo.id}-${originalIdx}`,
          photoId: photo.id,
          originalIdx, // Track the original index for reconciliation
          category: typeof violation.category === 'string' ? violation.category : violation.category.nl,
          description: typeof violation.description === 'string' ? violation.description : violation.description.nl,
          severity: violation.severity,
          isPositive: violation.isPositive,
        };
      })
      .filter((v): v is NonNullable<typeof v> => v !== null)
  );
  
  // Flatten template structure into selectable options
  const templateOptions: Array<{ value: string; label: string; subjectName: string; subsectionName: string }> = [];
  
  if (templateData?.subjects) {
    templateData.subjects.forEach((subject: any) => {
      subject.subsections?.forEach((subsection: any) => {
        subsection.texts?.forEach((text: any) => {
          templateOptions.push({
            value: text.id,
            label: text.text,
            subjectName: subject.name,
            subsectionName: subsection.name,
          });
        });
      });
    });
  }
  
  const handleMapping = (violationId: string, photoId: string, originalIdx: number, textId: string, violationText: string) => {
    setMappings((prev) => {
      const existing = prev.find((m) => m.violationId === violationId);
      if (existing) {
        // Update existing mapping
        return prev.map((m) => (m.violationId === violationId ? { ...m, textId, violationText } : m));
      } else {
        // Add new mapping
        return [...prev, { violationId, photoId, originalIdx, textId, violationText }];
      }
    });
  };
  
  const handleRemoveMapping = (violationId: string) => {
    setMappings((prev) => prev.filter((m) => m.violationId !== violationId));
  };
  
  const handleSubmit = () => {
    onSubmit(mappings);
  };
  
  return (
    <div className="space-y-4 pb-24">
      <Card>
        <CardHeader>
          <CardTitle>Map AI Findings to Template</CardTitle>
          <p className="text-sm text-muted-foreground">
            Link each AI-detected finding to a template category. Unmapped findings will be saved as custom violations.
          </p>
        </CardHeader>
        <CardContent className="space-y-6">
          {allViolations.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-8">
              No AI findings detected. You can still submit the survey.
            </p>
          ) : (
            allViolations.map((violation) => {
              const mapping = mappings.find((m) => m.violationId === violation.id);
              
              return (
                <div key={violation.id} className="space-y-3 border-b pb-4 last:border-0">
                  {/* Violation Details */}
                  <div className="space-y-1">
                    <div className="flex items-start gap-2">
                      <Badge variant={violation.isPositive ? "default" : "destructive"} className="mt-0.5">
                        {violation.isPositive ? "Good Practice" : violation.severity}
                      </Badge>
                      <div className="flex-1">
                        <p className="font-medium text-sm">{violation.category}</p>
                        <p className="text-sm text-muted-foreground">{violation.description}</p>
                      </div>
                    </div>
                  </div>
                  
                  {/* Mapping Selection */}
                  {mapping ? (
                    <div className="bg-accent/20 rounded p-3 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex-1">
                          <p className="text-xs text-muted-foreground">Mapped to:</p>
                          <p className="text-sm font-medium">
                            {templateOptions.find((opt) => opt.value === mapping.textId)?.label}
                          </p>
                        </div>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleRemoveMapping(violation.id)}
                          data-testid={`button-remove-mapping-${violation.id}`}
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <Select
                      onValueChange={(textId) =>
                        handleMapping(violation.id, violation.photoId, violation.originalIdx, textId, violation.description)
                      }
                    >
                      <SelectTrigger className="w-full" data-testid={`select-template-${violation.id}`}>
                        <SelectValue placeholder="Select template category..." />
                      </SelectTrigger>
                      <SelectContent>
                        {templateOptions.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            <div className="flex flex-col items-start">
                              <span className="text-xs text-muted-foreground">
                                {option.subjectName} › {option.subsectionName}
                              </span>
                              <span className="text-sm">{option.label}</span>
                            </div>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </div>
              );
            })
          )}
        </CardContent>
      </Card>
      
      {/* Submit Button */}
      <div className="fixed bottom-0 left-0 right-0 bg-background border-t p-4">
        <Button
          onClick={handleSubmit}
          disabled={isSubmitting}
          className="w-full"
          size="lg"
          data-testid="button-submit-ai-template"
        >
          {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          Submit Survey ({mappings.length} mapped, {allViolations.length - mappings.length} unmapped)
        </Button>
      </div>
    </div>
  );
}

export default function ConductSurveyMobileV2() {
  const { toast } = useToast();
  const [location, navigate] = useLocation();
  
  // State
  const [selectedProject, setSelectedProject] = useState<string>("");
  const [surveyMode, setSurveyMode] = useState<'pure-ai' | 'ai-template' | 'manual-template' | null>(null);
  const [currentPage, setCurrentPage] = useState<number>(0); // 0 = overview, 1 = site photos, 2 = contacts, 3 = summary
  const [isOnline, setIsOnline] = useState(true); // Default to true, test connectivity below
  const [aiLanguage, setAiLanguage] = useState<'nl' | 'fr' | 'both'>('nl');
  const [selectedContactIds, setSelectedContactIds] = useState<string[]>([]);
  const [contactsPresent, setContactsPresent] = useState<{contactId: string; wasPresent: boolean}[]>([]);
  const [contactSearchQuery, setContactSearchQuery] = useState("");
  const [pendingOfflineSurveys, setPendingOfflineSurveys] = useState<number>(0);
  const [syncStatusDialogOpen, setSyncStatusDialogOpen] = useState(false);
  const [unsyncedSurveys, setUnsyncedSurveys] = useState<OfflineSurveyV2[]>([]);
  const [isManualSyncing, setIsManualSyncing] = useState(false);
  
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
  
  // Manual Template Mode: track selected texts and accordion state
  const [selectedTextIds, setSelectedTextIds] = useState<string[]>([]);
  const [expandedSubjects, setExpandedSubjects] = useState<string[]>([]);
  const [expandedSubsections, setExpandedSubsections] = useState<string[]>([]);
  
  // AI+Template Mode: track violation-to-template mappings
  const [aiTemplateMappings, setAiTemplateMappings] = useState<Array<{
    violationId: string;
    photoId: string;
    originalIdx: number;
    textId: string;
    violationText: string;
  }>>([]);
  
  // Learning system: track thumbs-up counts for auto-selection
  const [hazardLearning, setHazardLearning] = useState<Record<string, number>>(() => {
    const stored = localStorage.getItem('hazard_learning');
    return stored ? JSON.parse(stored) : {};
  });
  
  // Generate or retrieve survey ID from URL parameter
  const [surveyId] = useState(() => {
    const urlParams = new URLSearchParams(window.location.search);
    return urlParams.get('surveyId') || `survey-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  });
  
  // Check if this is an assigned survey (surveyId came from URL)
  const [isAssignedSurvey] = useState(() => {
    const urlParams = new URLSearchParams(window.location.search);
    return urlParams.has('surveyId');
  });
  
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
  
  // Fetch assigned survey data if surveyId is provided
  const { data: assignedSurveyData, isLoading: assignedSurveyLoading } = useQuery<any>({
    queryKey: [`/api/surveys-v2/${surveyId}`],
    enabled: isAssignedSurvey,
    queryFn: async () => {
      const res = await fetch(`/api/surveys-v2/${surveyId}`);
      if (!res.ok) throw new Error("Failed to fetch assigned survey");
      return res.json();
    },
  });

  // Fetch selected project details with client info
  const { data: projectDetails } = useQuery<any>({
    queryKey: ["/api/projects", selectedProject],
    enabled: !!selectedProject,
  });

  // Fetch template structure if project's client has a template
  const clientTemplateId = projectDetails?.client?.templateId;
  const { data: templateData, isLoading: templateLoading } = useQuery<any>({
    queryKey: [`/api/templates/${clientTemplateId}/with-structure`],
    enabled: !!clientTemplateId,
    queryFn: async () => {
      // Try to fetch from API first
      try {
        const response = await fetch(`/api/templates/${clientTemplateId}/with-structure`, {
          credentials: 'include',
        });
        
        if (response.ok) {
          const data = await response.json();
          // Cache the template for offline use
          await cacheTemplate(data);
          console.log('[OFFLINE] Template cached for offline use');
          return data;
        }
        
        throw new Error('Failed to fetch template');
      } catch (error) {
        console.log('[OFFLINE] Failed to fetch template, trying cache:', error);
        // If fetch fails, try to get from cache
        const cached = await getCachedTemplate(clientTemplateId);
        if (cached) {
          console.log('[OFFLINE] Using cached template');
          return {
            template: cached.template,
            subjects: cached.subjects,
          };
        }
        
        throw error;
      }
    },
  });

  const { data: contactsResponse } = useQuery<{ data: Contact[], total: number }>({
    queryKey: selectedProject 
      ? [`/api/contacts?projectId=${selectedProject}&limit=100`]
      : ["/api/contacts?limit=100"],
    enabled: !!selectedProject,
  });
  
  const contacts = contactsResponse?.data || [];
  
  // Load assigned survey data and auto-populate fields
  useEffect(() => {
    if (!isAssignedSurvey || !assignedSurveyData || assignedSurveyLoading) return;
    
    console.log('[ASSIGNED SURVEY] Loading assigned survey:', assignedSurveyData);
    
    // Auto-select project
    if (assignedSurveyData.projectId && !selectedProject) {
      setSelectedProject(assignedSurveyData.projectId);
      console.log('[ASSIGNED SURVEY] Auto-selected project:', assignedSurveyData.projectId);
    }
    
    // Auto-select survey mode if specified
    if (assignedSurveyData.surveyMode && !surveyMode) {
      setSurveyMode(assignedSurveyData.surveyMode);
      console.log('[ASSIGNED SURVEY] Auto-selected mode:', assignedSurveyData.surveyMode);
    }
  }, [isAssignedSurvey, assignedSurveyData, assignedSurveyLoading, selectedProject, surveyMode]);
  
  // Auto-select project from URL parameter (when navigating from user agenda without surveyId)
  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const projectIdParam = urlParams.get('projectId');
    
    if (projectIdParam && !selectedProject && !isAssignedSurvey) {
      setSelectedProject(projectIdParam);
      console.log('[URL PARAM] Auto-selected project from URL:', projectIdParam);
    }
  }, [selectedProject, isAssignedSurvey]);
  
  // Initialize/merge contactsPresent when project or contacts change (preserve restored drafts)
  useEffect(() => {
    if (!selectedProject) return;
    
    if (contacts.length > 0) {
      const contactIds = contacts.map(c => c.id);
      const currentPresenceIds = contactsPresent.map(cp => cp.contactId);
      
      // Check if IDs match exactly
      const idsMatch = contactIds.length === currentPresenceIds.length &&
                      contactIds.every(id => currentPresenceIds.includes(id)) &&
                      currentPresenceIds.every(id => contactIds.includes(id));
      
      if (!idsMatch) {
        // Merge: preserve existing presence flags and add new contacts as not present
        const merged = contacts.map(c => {
          const existing = contactsPresent.find(cp => cp.contactId === c.id);
          return existing || { contactId: c.id, wasPresent: false };
        });
        setContactsPresent(merged);
      }
    } else if (contacts.length === 0 && contactsPresent.length > 0) {
      // Clear contactsPresent if no contacts for this project
      setContactsPresent([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedProject, contacts.map(c => c.id).join(',')]);

  // Pre-select auto-show texts when template loads (Manual Template Mode only)
  useEffect(() => {
    if (!templateData || !templateData.subjects || surveyMode !== 'manual-template') return;
    
    const autoShowTextIds: string[] = [];
    templateData.subjects.forEach((subject: any) => {
      subject.subsections?.forEach((subsection: any) => {
        subsection.texts?.forEach((text: any) => {
          if (text.autoShow) {
            autoShowTextIds.push(text.id);
          }
        });
      });
    });
    
    if (autoShowTextIds.length > 0) {
      // Merge with existing selected texts (avoid duplicates)
      setSelectedTextIds((prev) => {
        const uniqueIds = new Set(prev);
        autoShowTextIds.forEach(id => uniqueIds.add(id));
        const combined = Array.from(uniqueIds);
        console.log('[AUTO-SHOW] Pre-selected auto-show texts:', autoShowTextIds.length);
        return combined;
      });
    }
  }, [templateData, surveyMode]);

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
        if (draft.contactsPresent) {
          setContactsPresent(draft.contactsPresent);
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
        
        // Restore AI+Template mode data
        if (draft.surveyMode) {
          setSurveyMode(draft.surveyMode);
        }
        if (draft.templateMappings) {
          setAiTemplateMappings(draft.templateMappings);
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
          contactsPresent,
          timestamp: Date.now(),
          synced: true, // Mark as synced - this is just a work-in-progress draft, not a failed submission
          // AI+Template mode data
          surveyMode: surveyMode || undefined,
          templateId: templateData?.template?.id,
          templateMappings: aiTemplateMappings.length > 0 ? aiTemplateMappings : undefined,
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
  }, [surveyId, selectedProject, aiLanguage, currentPage, overview, sitePhotos, selectedContactIds, contactsPresent, surveyMode, aiTemplateMappings, templateData?.template?.id]);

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
    // Reset any previous error state before retry
    await resetSyncErrorV2(surveyId);
    
    // Load draft
    const draft = await getSurveyDraftV2(surveyId);
    if (!draft) {
      console.warn('[SYNC] Draft not found:', surveyId);
      await markSurveyAsSyncFailedV2(surveyId, 'Draft not found');
      return { success: false, error: 'Draft not found' };
    }
    
    // Load photos
    const photos = await getPhotosForSurveyV2(surveyId);
    const globalPhoto = photos.find(p => p.id === draft.overview.globalPhotoId);
    const contractorPhoto = photos.find(p => p.id === draft.overview.contractorPhotoId);
    const sitePhotos = photos.filter(p => draft.sitePhotoIds.includes(p.id));
    
    if (!globalPhoto || !contractorPhoto) {
      console.warn('[SYNC] Missing overview photos for:', surveyId);
      await markSurveyAsSyncFailedV2(surveyId, 'Missing overview photos');
      return { success: false, error: 'Missing overview photos' };
    }
    
    try {
      // Convert data URLs to blobs
      const dataURLToBlob = async (dataUrl: string): Promise<Blob> => {
        const response = await fetch(dataUrl);
        return await response.blob();
      };
      
      // Upload global photo
      const globalBlob = await dataURLToBlob(globalPhoto.dataUrl);
      const globalFormData = new FormData();
      globalFormData.append('file', globalBlob, `global-${Date.now()}.jpg`);
      const globalResponse = await apiRequest('POST', '/api/upload', globalFormData);
      const globalResult = await globalResponse.json();
      const globalPhotoUrl = globalResult.url;
      
      // Upload contractor photo
      const contractorBlob = await dataURLToBlob(contractorPhoto.dataUrl);
      const contractorFormData = new FormData();
      contractorFormData.append('file', contractorBlob, `contractor-${Date.now()}.jpg`);
      const contractorResponse = await apiRequest('POST', '/api/upload', contractorFormData);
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
        
        // Mark the error in the database
        await markSurveyAsSyncFailedV2(surveyId, errorMessage);
        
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
      await markSurveyAsSyncFailedV2(surveyId, error.message);
      return { success: false, error: error.message };
    }
  }

  // Background sync for offline surveys (silent - no toast notifications)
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
        
        // Attempt to sync each survey silently (no user notifications for background sync)
        let successCount = 0;
        
        for (const survey of unsyncedSurveys) {
          const result = await retrySingleSurvey(survey.id);
          if (result.success) {
            successCount++;
          }
        }
        
        // Update count after sync attempts
        const remainingUnsyncedSurveys = await getUnsyncedSurveysV2();
        setPendingOfflineSurveys(remainingUnsyncedSurveys.length);
        
        // Log results silently - no toast notifications for background sync
        if (successCount > 0) {
          console.log(`[SYNC] Background sync completed: ${successCount} survey(s) synced, ${remainingUnsyncedSurveys.length} remaining`);
        }
      } catch (error) {
        console.error('[SYNC] Background sync error:', error);
      }
    }
    
    // Run sync when coming online
    if (isOnline) {
      syncOfflineSurveys();
    }
  }, [isOnline, projects]);
  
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
        const result = await response.json();
        contractorPhotoUrl = result.url;
        console.log('[UPLOAD] Contractor photo URL:', contractorPhotoUrl);
      }
      
      // Guard: Require at least global photo
      if (!globalPhotoUrl) {
        throw new Error("Failed to upload global photo");
      }
      
      // Upload site photos
      for (let i = 0; i < sitePhotos.length; i++) {
        const photo = sitePhotos[i];
        const blob = await ensureBlob(photo);
        const formData = new FormData();
        formData.append('file', blob, `site-${i + 1}-${Date.now()}.jpg`);
        const response = await apiRequest('POST', '/api/upload', formData);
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
      
      // Convert selectedContactIds to contactsPresent format
      const contactsPresentData = selectedContactIds.map(contactId => ({
        contactId,
        wasPresent: true
      }));
      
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
        contactsPresent: contactsPresentData,
        selectedContactIds, // Also send for backward compatibility
        notes: surveyNotes,
      });
      
      // Check response status
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        const errorMessage = errorData.error || errorData.message || `Server responded with ${response.status}`;
        const hint = errorData.hint || '';
        const error: any = new Error(hint ? `${errorMessage}. ${hint}` : errorMessage);
        error.status = response.status;
        error.isValidation = response.status >= 400 && response.status < 500;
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
      
      // Extract error message and type
      const errorMessage = error instanceof Error ? error.message : "Unknown error";
      const isValidationError = error.isValidation === true;
      
      // For validation errors, don't save for retry - they need manual fixing
      if (isValidationError) {
        // Mark as failed so it appears in the sync status dialog
        await markSurveyAsSyncFailedV2(surveyId, errorMessage);
        
        toast({
          title: "Configuration Error",
          description: errorMessage + " Please fix this issue before submitting surveys.",
          variant: "destructive",
          duration: 8000, // Longer duration for important errors
        });
      } else {
        // Network/server errors: save offline for later sync
        const currentDraft = await getSurveyDraftV2(surveyId);
        if (currentDraft) {
          currentDraft.synced = false;
          await saveSurveyDraftV2(currentDraft);
        }
        
        toast({
          title: "Submission Failed",
          description: "Survey saved offline. Will sync when online.",
          variant: "destructive",
        });
      }
      
      // Update pending count
      const { getUnsyncedSurveysV2 } = await import('@/lib/offline-storage');
      const unsyncedSurveys = await getUnsyncedSurveysV2();
      setPendingOfflineSurveys(unsyncedSurveys.length);
    }
  }

  // AI+Template Submission Handler
  async function handleSubmitAITemplate(mappings: Array<{ violationId: string; photoId: string; originalIdx: number; textId: string; violationText: string }>) {
    if (!selectedProject || !templateData?.template?.id) return;
    
    try {
      toast({
        title: "Submitting Survey",
        description: "Uploading photos and creating survey...",
      });
      
      // Upload photos (same as Pure AI)
      let globalPhotoUrl: string | undefined;
      let contractorPhotoUrl: string | undefined;
      const sitePhotoUrls: string[] = [];
      
      const ensureBlob = async (photo: PhotoData): Promise<Blob> => {
        if (photo.blob && photo.blob instanceof Blob) {
          return photo.blob;
        }
        if (photo.url) {
          return await (await fetch(photo.url)).blob();
        }
        throw new Error("Photo has no blob or dataUrl");
      };
      
      // Upload overview photos
      if (overview.globalPhoto) {
        const blob = await ensureBlob(overview.globalPhoto);
        const formData = new FormData();
        formData.append('file', blob, `global-${Date.now()}.jpg`);
        const response = await apiRequest('POST', '/api/upload', formData);
        const result = await response.json();
        globalPhotoUrl = result.url;
      }
      
      if (overview.contractorPhoto) {
        const blob = await ensureBlob(overview.contractorPhoto);
        const formData = new FormData();
        formData.append('file', blob, `contractor-${Date.now()}.jpg`);
        const response = await apiRequest('POST', '/api/upload', formData);
        const result = await response.json();
        contractorPhotoUrl = result.url;
      }
      
      if (!globalPhotoUrl) {
        throw new Error("Failed to upload global photo");
      }
      
      // Upload site photos
      for (let i = 0; i < sitePhotos.length; i++) {
        const photo = sitePhotos[i];
        const blob = await ensureBlob(photo);
        const formData = new FormData();
        formData.append('file', blob, `site-${i + 1}-${Date.now()}.jpg`);
        const response = await apiRequest('POST', '/api/upload', formData);
        const result = await response.json();
        sitePhotoUrls.push(result.url);
      }
      
      // Prepare site photos data with AI predictions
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
      
      // Convert selectedContactIds to contactsPresent format
      const contactsPresentData = selectedContactIds.map(contactId => ({
        contactId,
        wasPresent: true
      }));
      
      // Create survey with AI+Template mode
      const surveyResponse = await apiRequest('POST', '/api/surveys-v2', {
        projectId: selectedProject,
        clientId: project?.clientId,
        aiLanguage,
        surveyMode: 'ai-template',
        templateId: templateData.template.id,
        selectedContactIds,
        contactsPresent: contactsPresentData,
        globalPhotoUrl,
        contractorPhotoUrl,
        sitePhotos: sitePhotosData,
        streetAddress: overview.streetAddress,
        noActivity: overview.noActivity,
        status: 'completed',
        notes: '',
      });
      
      const createdSurvey = await surveyResponse.json();
      
      // Save template mappings if any
      if (mappings.length > 0) {
        // Group mappings by subsection
        const subsectionMap = new Map<string, string[]>();
        
        // Find which subsection each textId belongs to
        templateData.subjects.forEach((subject: any) => {
          subject.subsections?.forEach((subsection: any) => {
            subsection.texts?.forEach((text: any) => {
              const mapping = mappings.find((m) => m.textId === text.id);
              if (mapping) {
                const existing = subsectionMap.get(subsection.id) || [];
                if (!existing.includes(text.id)) {
                  subsectionMap.set(subsection.id, [...existing, text.id]);
                }
              }
            });
          });
        });
        
        // Save each subsection's template responses
        for (const [subsectionId, selectedTextIds] of Array.from(subsectionMap.entries())) {
          await apiRequest('POST', `/api/surveys-v2/${createdSurvey.id}/template-responses`, {
            subsectionId,
            selectedTextIds,
          });
        }
      }
      
      // Clean up
      await markSurveyAsSyncedV2(surveyId);
      await deleteSurveyDraftV2(surveyId);
      localStorage.setItem('hazard_learning', JSON.stringify(hazardLearning));
      
      toast({
        title: "Survey Submitted!",
        description: `Successfully uploaded ${2 + sitePhotoUrls.length} photos with ${mappings.length} template mappings`,
      });
      
      setTimeout(() => {
        window.location.href = '/schedule';
      }, 1500);
    } catch (error: any) {
      console.error("AI+Template submission error:", error);
      
      toast({
        title: "Submission Failed",
        description: error.message || "Failed to submit survey",
        variant: "destructive",
      });
    }
  }

  // AI Analysis Functions
  async function analyzeOverviewPhotos(
    globalPhoto: PhotoData | null, 
    contractorPhoto: PhotoData | null,
    streetAddress: string | null,
    aiDomainId?: string | null
  ) {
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
        contractorImageBase64: base64Contractor,
        language: aiLanguage === 'both' ? 'nl' : aiLanguage,
        streetAddress: streetAddress || undefined,
        aiDomainId: aiDomainId || undefined,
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

  async function analyzeSitePhoto(photo: PhotoData, photoIndex: number, aiDomainId?: string | null) {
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
      
      // Analyze with AI
      const response = await apiRequest("POST", "/api/ai/analyze-photo", {
        imageBase64: base64,
        subsectionName: `Site Photo ${photoIndex + 1}`,
        language: lang,
        aiDomainId: aiDomainId || undefined,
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
            setOverview(prev => ({ ...prev, globalPhoto: photoData, streetAddress }));
          } else {
            console.log('[CAMERA] Setting contractor photo');
            setOverview(prev => ({ ...prev, contractorPhoto: photoData, streetAddress }));
          }
        } else if (cameraTarget === 'site') {
          if (sitePhotos.length < 10) {
            const newPhoto = photoData;
            setSitePhotos(prev => [...prev, newPhoto]);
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
          setOverview(prev => ({ ...prev, globalPhoto: photoData, streetAddress }));
        } else {
          setOverview(prev => ({ ...prev, contractorPhoto: photoData, streetAddress }));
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
        setSitePhotos(prev => [...prev, ...newPhotos]);
        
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

  // Load unsynced surveys for status dialog
  const loadUnsyncedSurveys = async () => {
    try {
      const surveys = await getUnsyncedSurveysV2();
      setUnsyncedSurveys(surveys);
      setPendingOfflineSurveys(surveys.length);
    } catch (error) {
      console.error('[SYNC STATUS] Failed to load unsynced surveys:', error);
    }
  };

  // Manual sync function
  const handleManualSync = async () => {
    if (!isOnline) {
      toast({
        title: "Offline",
        description: "Cannot sync while offline. Please connect to the internet.",
        variant: "destructive",
      });
      return;
    }

    setIsManualSyncing(true);
    try {
      const surveys = await getUnsyncedSurveysV2();
      
      if (surveys.length === 0) {
        toast({
          title: "Nothing to Sync",
          description: "All surveys are already synced.",
        });
        return;
      }

      let successCount = 0;
      let failedCount = 0;

      for (const survey of surveys) {
        const result = await retrySingleSurvey(survey.id);
        if (result.success) {
          successCount++;
        } else {
          failedCount++;
        }
      }

      await loadUnsyncedSurveys();

      if (successCount > 0) {
        toast({
          title: "Sync Complete",
          description: `${successCount} survey(s) synced successfully.${failedCount > 0 ? ` ${failedCount} failed.` : ''}`,
        });
      } else {
        toast({
          title: "Sync Failed",
          description: `All ${failedCount} survey(s) failed to sync. Check details for more information.`,
          variant: "destructive",
        });
      }
    } catch (error: any) {
      toast({
        title: "Sync Error",
        description: error.message || "Failed to sync surveys",
        variant: "destructive",
      });
    } finally {
      setIsManualSyncing(false);
    }
  };

  // Handle delete survey from dialog
  const handleDeleteSurvey = async (surveyId: string) => {
    try {
      await deleteSurveyDraftV2(surveyId);
      await loadUnsyncedSurveys();
    } catch (error: any) {
      throw new Error(error.message || "Failed to delete survey");
    }
  };

  // Handle retry single survey from dialog
  const handleRetrySurvey = async (surveyId: string) => {
    if (!isOnline) {
      throw new Error("Cannot sync while offline");
    }
    
    const result = await retrySingleSurvey(surveyId);
    if (!result.success) {
      throw new Error(result.error);
    }
  };

  // Render project selection (or loading state for assigned surveys)
  if (!selectedProject) {
    // Show loading state if we're loading an assigned survey
    if (isAssignedSurvey && assignedSurveyLoading) {
      return (
        <div className="min-h-screen bg-background p-4 flex items-center justify-center">
          <Card className="w-full max-w-md">
            <CardContent className="pt-6">
              <div className="flex flex-col items-center gap-4">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
                <p className="text-muted-foreground">Loading assigned survey...</p>
              </div>
            </CardContent>
          </Card>
        </div>
      );
    }
    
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

  // Render mode selection (if project selected and mode not selected)
  if (selectedProject && !surveyMode) {
    // Always show mode selection - let user choose between Pure AI, AI+Template, or Manual Template
    return (
      <div className="min-h-screen bg-background p-4">
        <Card>
          <CardHeader>
            <CardTitle>Select Survey Mode</CardTitle>
            <p className="text-sm text-muted-foreground mt-2">
              Choose how you'd like to conduct this survey
            </p>
          </CardHeader>
          <CardContent className="space-y-3">
            <Button
              variant="outline"
              className="w-full h-auto py-4 px-4 flex flex-col items-start gap-2 hover-elevate"
              onClick={() => setSurveyMode('pure-ai')}
              data-testid="button-mode-pure-ai"
            >
              <div className="flex items-center gap-2">
                <Camera className="h-5 w-5 text-primary" />
                <span className="font-semibold">Pure AI Mode</span>
              </div>
              <p className="text-xs text-muted-foreground text-left">
                Take photos and let AI detect violations automatically. Camera-first workflow.
              </p>
            </Button>

            <Button
              variant="outline"
              className="w-full h-auto py-4 px-4 flex flex-col items-start gap-2 hover-elevate"
              onClick={() => {
                if (!clientTemplateId) {
                  toast({
                    title: "Template Required",
                    description: "AI + Template Mode requires a survey template. Please assign a template to this client or use Pure AI Mode instead.",
                    variant: "destructive",
                  });
                  return;
                }
                setSurveyMode('ai-template');
              }}
              data-testid="button-mode-ai-template"
              disabled={!clientTemplateId}
            >
              <div className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-primary" />
                <span className="font-semibold">AI + Template Mode</span>
                {!clientTemplateId && <span className="text-xs text-muted-foreground">(No template)</span>}
              </div>
              <p className="text-xs text-muted-foreground text-left">
                Use AI analysis, then map findings to template categories for structured reporting.
              </p>
            </Button>

            <Button
              variant="outline"
              className="w-full h-auto py-4 px-4 flex flex-col items-start gap-2 hover-elevate"
              onClick={() => {
                if (!clientTemplateId) {
                  toast({
                    title: "Template Required",
                    description: "Manual Template Mode requires a survey template. Please assign a template to this client or use Pure AI Mode instead.",
                    variant: "destructive",
                  });
                  return;
                }
                setSurveyMode('manual-template');
              }}
              data-testid="button-mode-manual-template"
              disabled={!clientTemplateId}
            >
              <div className="flex items-center gap-2">
                <CheckSquare className="h-5 w-5 text-primary" />
                <span className="font-semibold">Manual Template Mode</span>
                {!clientTemplateId && <span className="text-xs text-muted-foreground">(No template)</span>}
              </div>
              <p className="text-xs text-muted-foreground text-left">
                Skip photos. Manually select from predefined template categories and texts.
              </p>
            </Button>

            <Button
              variant="ghost"
              className="w-full mt-4"
              onClick={() => setSelectedProject("")}
              data-testid="button-back-to-projects"
            >
              <ArrowLeft className="h-4 w-4 mr-2" />
              Back to Projects
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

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
                <>
                  <Badge variant="destructive" className="h-5 px-1.5 text-xs" data-testid="badge-offline-surveys">
                    {pendingOfflineSurveys}
                  </Badge>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-8 w-8"
                    onClick={handleManualSync}
                    disabled={!isOnline || isManualSyncing}
                    data-testid="button-manual-sync"
                  >
                    <RefreshCw className={`h-4 w-4 ${isManualSyncing ? 'animate-spin' : ''}`} />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-8 w-8"
                    onClick={async () => {
                      await loadUnsyncedSurveys();
                      setSyncStatusDialogOpen(true);
                    }}
                    data-testid="button-sync-status"
                  >
                    <Settings className="h-4 w-4" />
                  </Button>
                </>
              )}
            </div>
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
        {surveyMode === 'manual-template' ? (
          /* MANUAL TEMPLATE MODE */
          <ManualTemplateContent
            templateData={templateData}
            templateLoading={templateLoading}
            selectedTextIds={selectedTextIds}
            setSelectedTextIds={setSelectedTextIds}
            expandedSubjects={expandedSubjects}
            setExpandedSubjects={setExpandedSubjects}
            expandedSubsections={expandedSubsections}
            setExpandedSubsections={setExpandedSubsections}
            selectedContactIds={selectedContactIds}
            setSelectedContactIds={setSelectedContactIds}
            contacts={contacts}
            projectId={selectedProject}
            surveyId={surveyId}
          />
        ) : currentPage === 0 ? (
          /* PAGE 1: OVERVIEW (Pure AI & AI+Template modes) */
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
                <div className="flex items-center justify-between mb-2">
                  <p className="text-sm font-medium">Contractor Name Board (Optional)</p>
                  {!overview.contractorPhoto && overview.globalPhoto && (
                    <Button 
                      variant="ghost" 
                      size="sm"
                      onClick={() => setCurrentPage(1)}
                      data-testid="button-skip-contractor"
                    >
                      Skip
                      <ChevronRight className="h-4 w-4 ml-1" />
                    </Button>
                  )}
                </div>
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
                      <Button 
                        variant="outline" 
                        size="sm" 
                        onClick={() => setOverview(prev => ({ ...prev, contractorPhoto: null }))}
                        data-testid="button-remove-contractor"
                      >
                        <X className="h-4 w-4" />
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
              
              {/* Manual Analyze Button */}
              {overview.globalPhoto && !overview.analyzing && !overview.aiIntroText && (
                <Button 
                  onClick={() => analyzeOverviewPhotos(overview.globalPhoto, overview.contractorPhoto, overview.streetAddress, selectedProjectData?.aiDomainId)}
                  className="w-full"
                  data-testid="button-analyze-overview"
                >
                  <Loader2 className="h-4 w-4 mr-2" />
                  Analyze Overview
                </Button>
              )}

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
              {/* Analyze All Photos Button */}
              {sitePhotos.length > 0 && sitePhotos.some(p => !p.aiAnalyzing && p.aiViolations.length === 0) && (
                <Button 
                  onClick={() => {
                    sitePhotos.forEach((photo, index) => {
                      if (!photo.aiAnalyzing && photo.aiViolations.length === 0) {
                        analyzeSitePhoto(photo, index, selectedProjectData?.aiDomainId);
                      }
                    });
                  }}
                  className="w-full"
                  data-testid="button-analyze-all-photos"
                >
                  <Loader2 className="h-4 w-4 mr-2" />
                  Analyze All Photos
                </Button>
              )}
              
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
                                      className="h-8 w-8"
                                      onClick={() => toggleFindingType(photoIndex, violationIndex)}
                                      data-testid={`button-flip-${photoIndex}-${violationIndex}`}
                                      title="I'm not OK with this"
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
              <div className="flex items-center justify-between">
                <CardTitle>Mark Contacts Present</CardTitle>
                <AddContactDialog 
                  projectId={selectedProject}
                  onContactAdded={() => {
                    queryClient.invalidateQueries({ queryKey: [`/api/contacts?projectId=${selectedProject}&limit=100`] });
                  }}
                />
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm text-muted-foreground">
                Check the boxes for contacts who were present during this survey.
              </p>
              
              {/* Contacts List */}
              {contacts.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  <p className="text-sm mb-3">No contacts available for this project yet.</p>
                  <p className="text-xs">Tap the + button above to add contacts.</p>
                </div>
              ) : (
                <div className="space-y-2 max-h-[400px] overflow-y-auto">
                  {contacts.map((contact) => {
                    const contactPresence = contactsPresent.find(cp => cp.contactId === contact.id);
                    const isPresent = contactPresence?.wasPresent || false;
                    return (
                      <div
                        key={contact.id}
                        onClick={() => {
                          setContactsPresent(prev => {
                            const existing = prev.find(cp => cp.contactId === contact.id);
                            if (existing) {
                              return prev.map(cp => 
                                cp.contactId === contact.id 
                                  ? { ...cp, wasPresent: !cp.wasPresent }
                                  : cp
                              );
                            } else {
                              return [...prev, { contactId: contact.id, wasPresent: true }];
                            }
                          });
                        }}
                        className="p-3 border rounded-lg cursor-pointer hover-elevate active-elevate-2"
                        data-testid={`contact-${contact.id}`}
                      >
                        <div className="flex items-start gap-3">
                          <Checkbox
                            checked={isPresent}
                            className="mt-1"
                            data-testid={`checkbox-contact-present-${contact.id}`}
                          />
                          <div className="flex-1">
                            <p className="font-medium">{contact.name}</p>
                            <p className="text-sm text-muted-foreground">{contact.role}</p>
                            {contact.email && (
                              <p className="text-xs text-muted-foreground mt-1">{contact.email}</p>
                            )}
                            {contact.phone && (
                              <p className="text-xs text-muted-foreground">{contact.phone}</p>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Present Count */}
              {contactsPresent.filter(cp => cp.wasPresent).length > 0 && (
                <div className="p-3 rounded-lg bg-primary/10 border border-primary/20">
                  <p className="text-sm font-medium">
                    {contactsPresent.filter(cp => cp.wasPresent).length} contact{contactsPresent.filter(cp => cp.wasPresent).length !== 1 ? 's' : ''} marked as present
                  </p>
                </div>
              )}
            </CardContent>
          </Card>
        ) : surveyMode === 'ai-template' ? (
          /* PAGE 4: AI+TEMPLATE MAPPING */
          <AITemplateMapping
            sitePhotos={sitePhotos}
            templateData={templateData}
            aiLanguage={aiLanguage}
            mappings={aiTemplateMappings}
            setMappings={setAiTemplateMappings}
            onSubmit={handleSubmitAITemplate}
            isSubmitting={false}
          />
        ) : (
          /* PAGE 4: SUMMARY (Pure AI Mode) */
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
              {surveyMode === 'ai-template' ? 'Map to Template' : 'Review Summary'}
              <ChevronRight className="h-4 w-4 ml-2" />
            </Button>
          )}
          {currentPage === 3 && surveyMode !== 'ai-template' && (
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

      {/* Sync Status Dialog */}
      <SyncStatusDialog
        open={syncStatusDialogOpen}
        onOpenChange={setSyncStatusDialogOpen}
        unsyncedSurveys={unsyncedSurveys}
        onRefresh={loadUnsyncedSurveys}
        onRetrySync={handleRetrySurvey}
        onDeleteSurvey={handleDeleteSurvey}
        projects={projects}
      />
    </div>
  );
}
