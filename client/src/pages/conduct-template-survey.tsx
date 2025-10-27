import { useState, useEffect, useRef } from "react";
import { useRoute, useLocation } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { ArrowLeft, Save, Check, Upload, X, Camera, Image as ImageIcon } from "lucide-react";

interface Template {
  id: string;
  name: string;
  description: string | null;
}

interface TemplateText {
  id: string;
  subsectionId: string;
  text: string;
  weight: number | null;
}

interface TemplateSubsection {
  id: string;
  subjectId: string;
  name: string;
  texts: TemplateText[];
}

interface TemplateSubject {
  id: string;
  templateId: string;
  name: string;
  subsections: TemplateSubsection[];
}

interface SubsectionResponse {
  subsectionId: string;
  selectedTextIds: string[];
  notes: string;
  photoUrls: string[];
  customViolations: string[];
}

export default function ConductTemplateSurvey() {
  const [, params] = useRoute("/conduct-template-survey/:surveyId");
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const surveyId = params?.surveyId;

  const [responses, setResponses] = useState<Map<string, SubsectionResponse>>(new Map());
  const [newCustomViolation, setNewCustomViolation] = useState<Map<string, string>>(new Map());
  
  // Global photo state
  const [globalPhoto, setGlobalPhoto] = useState<{ url: string; file?: File } | null>(null);
  const globalPhotoInputRef = useRef<HTMLInputElement>(null);
  
  // Contacts state
  const [selectedContactIds, setSelectedContactIds] = useState<string[]>([]);
  const [contactsPresent, setContactsPresent] = useState<Array<{contactId: string; wasPresent: boolean}>>([]);

  // Fetch survey details
  const { data: survey, isLoading: surveyLoading } = useQuery<any>({
    queryKey: [`/api/surveys-v2/${surveyId}`],
    queryFn: async () => {
      const res = await fetch(`/api/surveys-v2/${surveyId}`);
      if (!res.ok) throw new Error("Failed to fetch survey");
      return res.json();
    },
    enabled: !!surveyId,
  });

  // Fetch template structure
  const { data: template, isLoading: templateLoading } = useQuery<{
    template: Template;
    subjects: TemplateSubject[];
  }>({
    queryKey: [`/api/templates/${survey?.templateId}/with-structure`],
    queryFn: async () => {
      const res = await fetch(`/api/templates/${survey?.templateId}/with-structure`);
      if (!res.ok) throw new Error("Failed to fetch template");
      return res.json();
    },
    enabled: !!survey?.templateId,
  });

  // Fetch existing responses
  const { data: existingResponses } = useQuery({
    queryKey: [`/api/surveys-v2/${surveyId}/template-responses`],
    queryFn: async () => {
      const res = await fetch(`/api/surveys-v2/${surveyId}/template-responses`);
      if (!res.ok) throw new Error("Failed to fetch responses");
      return res.json();
    },
    enabled: !!surveyId,
  });
  
  // Fetch project contacts
  const { data: contacts = [] } = useQuery<any[]>({
    queryKey: [`/api/projects/${survey?.projectId}/contacts`],
    enabled: !!survey?.projectId,
  });

  // Load existing responses into state
  useEffect(() => {
    if (existingResponses && Array.isArray(existingResponses)) {
      const responseMap = new Map<string, SubsectionResponse>();
      existingResponses.forEach((response: any) => {
        responseMap.set(response.subsectionId, {
          subsectionId: response.subsectionId,
          selectedTextIds: response.selectedTextIds || [],
          notes: response.notes || "",
          photoUrls: response.photoUrls || [],
          customViolations: response.customViolations || [],
        });
      });
      setResponses(responseMap);
    }
  }, [existingResponses]);
  
  // Load global photo and contacts from survey
  useEffect(() => {
    if (survey) {
      if (survey.globalPhotoUrl) {
        setGlobalPhoto({ url: survey.globalPhotoUrl });
      }
      if (survey.selectedContactIds && Array.isArray(survey.selectedContactIds)) {
        setSelectedContactIds(survey.selectedContactIds);
      }
      if (survey.contactsPresent && Array.isArray(survey.contactsPresent)) {
        setContactsPresent(survey.contactsPresent);
      }
    }
  }, [survey]);
  
  // Initialize contactsPresent when contacts are loaded
  useEffect(() => {
    if (contacts.length > 0) {
      // Merge existing presence data with new contacts
      const currentPresenceIds = contactsPresent.map(cp => cp.contactId);
      const newContacts = contacts.filter((c: any) => !currentPresenceIds.includes(c.id));
      
      if (newContacts.length > 0) {
        const newPresence = newContacts.map((contact: any) => ({
          contactId: contact.id,
          wasPresent: false,
        }));
        setContactsPresent(prev => [...prev, ...newPresence]);
      }
    }
  }, [contacts, contactsPresent]);

  // Photo upload handlers
  const handleGlobalPhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const url = URL.createObjectURL(file);
      setGlobalPhoto({ url, file });
    }
  };
  
  const handleGlobalPhotoRemove = () => {
    setGlobalPhoto(null);
    if (globalPhotoInputRef.current) {
      globalPhotoInputRef.current.value = '';
    }
  };
  
  const handleSubsectionPhotoUpload = async (subsectionId: string, file: File) => {
    try {
      const formData = new FormData();
      formData.append('photo', file);
      
      const res = await fetch(`/api/surveys-v2/${surveyId}/upload-photo`, {
        method: 'POST',
        body: formData,
        credentials: 'include',
      });
      
      if (!res.ok) throw new Error('Failed to upload photo');
      
      const { photoUrl } = await res.json();
      
      const response = getResponse(subsectionId);
      const newResponses = new Map(responses);
      newResponses.set(subsectionId, {
        ...response,
        photoUrls: [...response.photoUrls, photoUrl],
      });
      setResponses(newResponses);
      
      toast({
        title: "Photo Uploaded",
        description: "Photo added successfully",
      });
    } catch (error: any) {
      toast({
        title: "Upload Failed",
        description: error.message || "Failed to upload photo",
        variant: "destructive",
      });
    }
  };
  
  const removeSubsectionPhoto = (subsectionId: string, index: number) => {
    const response = getResponse(subsectionId);
    const newResponses = new Map(responses);
    newResponses.set(subsectionId, {
      ...response,
      photoUrls: response.photoUrls.filter((_, i) => i !== index),
    });
    setResponses(newResponses);
  };
  
  // Contact management handlers
  const toggleContactPresence = (contactId: string) => {
    setContactsPresent(prev =>
      prev.map(cp =>
        cp.contactId === contactId
          ? { ...cp, wasPresent: !cp.wasPresent }
          : cp
      )
    );
  };

  // Save responses mutation
  const saveResponsesMutation = useMutation({
    mutationFn: async () => {
      // Handle global photo upload/removal
      let globalPhotoUrl: string | null = null;
      
      if (globalPhoto?.file) {
        // Upload new photo
        const formData = new FormData();
        formData.append('photo', globalPhoto.file);
        
        const res = await fetch(`/api/surveys-v2/${surveyId}/upload-photo`, {
          method: 'POST',
          body: formData,
          credentials: 'include',
        });
        
        if (!res.ok) {
          const error = await res.json();
          throw new Error(error.error || 'Failed to upload global photo');
        }
        
        const { photoUrl } = await res.json();
        globalPhotoUrl = photoUrl;
        
        // Update local state to use server URL instead of blob
        setGlobalPhoto({ url: photoUrl });
      } else if (globalPhoto?.url) {
        // Keep existing uploaded photo URL (not a blob)
        globalPhotoUrl = globalPhoto.url;
      }
      // else: globalPhoto is null, so globalPhotoUrl will be null (photo removed)
      
      // Get list of contacts marked as present
      const presentContactIds = contactsPresent.filter(cp => cp.wasPresent).map(cp => cp.contactId);
      
      // Update survey with global photo and contacts
      await apiRequest("PATCH", `/api/surveys-v2/${surveyId}`, {
        globalPhotoUrl,
        selectedContactIds: presentContactIds,
        contactsPresent,
      });
      
      // Save template responses
      const responsesArray = Array.from(responses.values());
      return apiRequest("POST", `/api/surveys-v2/${surveyId}/template-responses`, responsesArray);
    },
    onSuccess: () => {
      toast({
        title: "Saved",
        description: "Template responses saved successfully",
      });
      queryClient.invalidateQueries({ queryKey: [`/api/surveys-v2/${surveyId}/template-responses`] });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to save responses",
        variant: "destructive",
      });
    },
  });

  // Complete survey mutation
  const completeSurveyMutation = useMutation({
    mutationFn: async () => {
      // Handle global photo upload/removal
      let globalPhotoUrl: string | null = null;
      
      if (globalPhoto?.file) {
        // Upload new photo
        const formData = new FormData();
        formData.append('photo', globalPhoto.file);
        
        const res = await fetch(`/api/surveys-v2/${surveyId}/upload-photo`, {
          method: 'POST',
          body: formData,
          credentials: 'include',
        });
        
        if (!res.ok) {
          const error = await res.json();
          throw new Error(error.error || 'Failed to upload global photo');
        }
        
        const { photoUrl } = await res.json();
        globalPhotoUrl = photoUrl;
        
        // Update local state to use server URL instead of blob
        setGlobalPhoto({ url: photoUrl });
      } else if (globalPhoto?.url) {
        // Keep existing uploaded photo URL (not a blob)
        globalPhotoUrl = globalPhoto.url;
      }
      // else: globalPhoto is null, so globalPhotoUrl will be null (photo removed)
      
      // Get list of contacts marked as present
      const presentContactIds = contactsPresent.filter(cp => cp.wasPresent).map(cp => cp.contactId);
      
      // Save template responses
      const responsesArray = Array.from(responses.values());
      await apiRequest("POST", `/api/surveys-v2/${surveyId}/template-responses`, responsesArray);

      // Mark survey as completed and update global photo + contacts
      return apiRequest("PATCH", `/api/surveys-v2/${surveyId}`, {
        status: "completed",
        globalPhotoUrl,
        selectedContactIds: presentContactIds,
        contactsPresent,
      });
    },
    onSuccess: () => {
      toast({
        title: "Complete",
        description: "Survey completed successfully",
      });
      queryClient.invalidateQueries({ queryKey: [`/api/surveys-v2/${surveyId}`] });
      navigate("/schedule");
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to complete survey",
        variant: "destructive",
      });
    },
  });

  // Helper function to get or create response for a subsection
  const getResponse = (subsectionId: string): SubsectionResponse => {
    if (!responses.has(subsectionId)) {
      const newResponse: SubsectionResponse = {
        subsectionId,
        selectedTextIds: [],
        notes: "",
        photoUrls: [],
        customViolations: [],
      };
      const newResponses = new Map(responses);
      newResponses.set(subsectionId, newResponse);
      setResponses(newResponses);
      return newResponse;
    }
    return responses.get(subsectionId)!;
  };

  // Toggle text selection
  const toggleTextSelection = (subsectionId: string, textId: string) => {
    const response = getResponse(subsectionId);
    const newSelectedTextIds = response.selectedTextIds.includes(textId)
      ? response.selectedTextIds.filter(id => id !== textId)
      : [...response.selectedTextIds, textId];

    const newResponses = new Map(responses);
    newResponses.set(subsectionId, {
      ...response,
      selectedTextIds: newSelectedTextIds,
    });
    setResponses(newResponses);
  };

  // Update notes
  const updateNotes = (subsectionId: string, notes: string) => {
    const response = getResponse(subsectionId);
    const newResponses = new Map(responses);
    newResponses.set(subsectionId, {
      ...response,
      notes,
    });
    setResponses(newResponses);
  };

  // Add custom violation
  const addCustomViolation = (subsectionId: string) => {
    const violationText = newCustomViolation.get(subsectionId) || "";
    if (!violationText.trim()) return;

    const response = getResponse(subsectionId);
    const newResponses = new Map(responses);
    newResponses.set(subsectionId, {
      ...response,
      customViolations: [...response.customViolations, violationText.trim()],
    });
    setResponses(newResponses);

    // Clear input
    const newViolations = new Map(newCustomViolation);
    newViolations.set(subsectionId, "");
    setNewCustomViolation(newViolations);
  };

  // Remove custom violation
  const removeCustomViolation = (subsectionId: string, index: number) => {
    const response = getResponse(subsectionId);
    const newResponses = new Map(responses);
    newResponses.set(subsectionId, {
      ...response,
      customViolations: response.customViolations.filter((_, i) => i !== index),
    });
    setResponses(newResponses);
  };

  if (surveyLoading || templateLoading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-center">
          <p className="text-lg">Loading survey...</p>
        </div>
      </div>
    );
  }

  if (!survey || !template) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-center">
          <p className="text-lg text-destructive">Survey or template not found</p>
          <Button
            onClick={() => navigate("/schedule")}
            className="mt-4"
            data-testid="button-back-to-schedule"
          >
            Back to Schedule
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto py-6 max-w-4xl">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-4">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => navigate("/schedule")}
            data-testid="button-back"
          >
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div>
            <h1 className="text-2xl font-bold" data-testid="text-survey-title">
              Conduct Template Survey
            </h1>
            <p className="text-sm text-muted-foreground" data-testid="text-template-name">
              {template.template.name}
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button
            onClick={() => saveResponsesMutation.mutate()}
            disabled={saveResponsesMutation.isPending}
            variant="outline"
            data-testid="button-save"
          >
            <Save className="h-4 w-4 mr-2" />
            Save Progress
          </Button>
          <Button
            onClick={() => completeSurveyMutation.mutate()}
            disabled={completeSurveyMutation.isPending}
            data-testid="button-complete"
          >
            <Check className="h-4 w-4 mr-2" />
            Complete Survey
          </Button>
        </div>
      </div>

      {/* Global Photo Section */}
      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ImageIcon className="h-5 w-5" />
            Global Overview Photo
          </CardTitle>
        </CardHeader>
        <CardContent>
          {globalPhoto ? (
            <div className="relative">
              <img
                src={globalPhoto.url}
                alt="Global overview"
                className="w-full max-h-96 object-contain rounded-lg border"
                data-testid="img-global-photo"
              />
              <Button
                variant="destructive"
                size="icon"
                className="absolute top-2 right-2"
                onClick={handleGlobalPhotoRemove}
                data-testid="button-remove-global-photo"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          ) : (
            <div>
              <input
                ref={globalPhotoInputRef}
                type="file"
                accept="image/*"
                onChange={handleGlobalPhotoSelect}
                className="hidden"
                data-testid="input-global-photo"
              />
              <Button
                variant="outline"
                onClick={() => globalPhotoInputRef.current?.click()}
                className="w-full"
                data-testid="button-upload-global-photo"
              >
                <Upload className="h-4 w-4 mr-2" />
                Upload Global Overview Photo
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Contacts Section */}
      {contacts.length > 0 && (
        <Card className="mb-6">
          <CardHeader>
            <CardTitle>Contacts Present During Survey</CardTitle>
            <p className="text-sm text-muted-foreground">
              Select which contacts were present during this safety tour
            </p>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {contacts.map((contact: any) => {
                const presenceData = contactsPresent.find(cp => cp.contactId === contact.id);
                const wasPresent = presenceData?.wasPresent || false;
                
                return (
                  <div
                    key={contact.id}
                    className="flex items-center gap-3 p-3 rounded-lg border hover-elevate"
                    data-testid={`contact-item-${contact.id}`}
                  >
                    <Checkbox
                      id={`contact-${contact.id}`}
                      checked={wasPresent}
                      onCheckedChange={() => toggleContactPresence(contact.id)}
                      data-testid={`checkbox-contact-${contact.id}`}
                    />
                    <Label
                      htmlFor={`contact-${contact.id}`}
                      className="flex-1 cursor-pointer"
                    >
                      <div>
                        <p className="font-medium">{contact.name}</p>
                        {contact.company && (
                          <p className="text-sm text-muted-foreground">{contact.company}</p>
                        )}
                        {contact.email && (
                          <p className="text-xs text-muted-foreground">{contact.email}</p>
                        )}
                      </div>
                    </Label>
                  </div>
                );
              })}
            </div>
            {contactsPresent.filter(cp => cp.wasPresent).length > 0 && (
              <div className="mt-4 p-3 bg-primary/10 rounded-lg">
                <p className="text-sm font-medium" data-testid="text-contacts-present-count">
                  {contactsPresent.filter(cp => cp.wasPresent).length} contact{contactsPresent.filter(cp => cp.wasPresent).length !== 1 ? 's' : ''} marked as present
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Template Structure */}
      <Accordion type="multiple" className="space-y-4">
        {template.subjects.map((subject) => (
          <AccordionItem
            key={subject.id}
            value={subject.id}
            className="border rounded-lg"
            data-testid={`accordion-subject-${subject.id}`}
          >
            <AccordionTrigger className="px-4 py-3 hover:no-underline">
              <div className="flex items-center justify-between w-full">
                <h2 className="text-lg font-semibold" data-testid={`text-subject-${subject.id}`}>
                  {subject.name}
                </h2>
                <span className="text-sm text-muted-foreground mr-4">
                  {subject.subsections.length} subsections
                </span>
              </div>
            </AccordionTrigger>
            <AccordionContent className="px-4 pb-4">
              <div className="space-y-6 mt-4">
                {subject.subsections.map((subsection) => {
                  const response = responses.get(subsection.id);
                  return (
                    <Card
                      key={subsection.id}
                      className="p-4"
                      data-testid={`card-subsection-${subsection.id}`}
                    >
                      <h3
                        className="text-md font-semibold mb-4"
                        data-testid={`text-subsection-${subsection.id}`}
                      >
                        {subsection.name}
                      </h3>

                      {/* Selectable Texts */}
                      {subsection.texts.length > 0 && (
                        <div className="space-y-2 mb-4">
                          <Label className="text-sm font-medium">
                            Select applicable items:
                          </Label>
                          {subsection.texts.map((text) => (
                            <div
                              key={text.id}
                              className="flex items-start gap-2"
                              data-testid={`checkbox-container-${text.id}`}
                            >
                              <Checkbox
                                id={text.id}
                                checked={response?.selectedTextIds.includes(text.id) || false}
                                onCheckedChange={() => toggleTextSelection(subsection.id, text.id)}
                                data-testid={`checkbox-text-${text.id}`}
                              />
                              <Label
                                htmlFor={text.id}
                                className="text-sm leading-relaxed cursor-pointer"
                              >
                                {text.text}
                              </Label>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Custom Violations */}
                      <div className="mb-4">
                        <Label className="text-sm font-medium mb-2">
                          Custom Violations:
                        </Label>
                        <div className="space-y-2 mb-2">
                          {response?.customViolations.map((violation, index) => (
                            <div
                              key={index}
                              className="flex items-center gap-2 p-2 bg-destructive/10 border border-destructive/20 rounded"
                              data-testid={`custom-violation-${subsection.id}-${index}`}
                            >
                              <p className="flex-1 text-sm">{violation}</p>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => removeCustomViolation(subsection.id, index)}
                                data-testid={`button-remove-violation-${subsection.id}-${index}`}
                              >
                                Remove
                              </Button>
                            </div>
                          ))}
                        </div>
                        <div className="flex gap-2">
                          <Input
                            placeholder="Add custom violation..."
                            value={newCustomViolation.get(subsection.id) || ""}
                            onChange={(e) => {
                              const newViolations = new Map(newCustomViolation);
                              newViolations.set(subsection.id, e.target.value);
                              setNewCustomViolation(newViolations);
                            }}
                            data-testid={`input-custom-violation-${subsection.id}`}
                          />
                          <Button
                            onClick={() => addCustomViolation(subsection.id)}
                            variant="outline"
                            data-testid={`button-add-violation-${subsection.id}`}
                          >
                            Add
                          </Button>
                        </div>
                      </div>

                      {/* Notes */}
                      <div className="mb-4">
                        <Label
                          htmlFor={`notes-${subsection.id}`}
                          className="text-sm font-medium mb-2"
                        >
                          Additional Notes:
                        </Label>
                        <Textarea
                          id={`notes-${subsection.id}`}
                          placeholder="Add any additional observations..."
                          value={response?.notes || ""}
                          onChange={(e) => updateNotes(subsection.id, e.target.value)}
                          rows={3}
                          data-testid={`textarea-notes-${subsection.id}`}
                        />
                      </div>

                      {/* Photo Upload */}
                      <div>
                        <Label className="text-sm font-medium mb-2">Photos:</Label>
                        
                        {/* Display uploaded photos */}
                        {response?.photoUrls && response.photoUrls.length > 0 && (
                          <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mb-3">
                            {response.photoUrls.map((url, index) => (
                              <div
                                key={index}
                                className="relative group"
                                data-testid={`photo-${subsection.id}-${index}`}
                              >
                                <img
                                  src={url}
                                  alt={`Photo ${index + 1}`}
                                  className="w-full h-32 object-cover rounded-lg border"
                                />
                                <Button
                                  variant="destructive"
                                  size="icon"
                                  className="absolute top-1 right-1 h-7 w-7 opacity-0 group-hover:opacity-100 transition-opacity"
                                  onClick={() => removeSubsectionPhoto(subsection.id, index)}
                                  data-testid={`button-remove-photo-${subsection.id}-${index}`}
                                >
                                  <X className="h-3 w-3" />
                                </Button>
                              </div>
                            ))}
                          </div>
                        )}
                        
                        {/* Upload button */}
                        <div>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) {
                                handleSubsectionPhotoUpload(subsection.id, file);
                                e.target.value = ''; // Reset input
                              }
                            }}
                            className="hidden"
                            id={`photo-upload-${subsection.id}`}
                            data-testid={`input-photo-${subsection.id}`}
                          />
                          <Button
                            variant="outline"
                            onClick={() => document.getElementById(`photo-upload-${subsection.id}`)?.click()}
                            className="w-full"
                            data-testid={`button-upload-photo-${subsection.id}`}
                          >
                            <Upload className="h-4 w-4 mr-2" />
                            Upload Photo
                          </Button>
                        </div>
                      </div>
                    </Card>
                  );
                })}
              </div>
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </div>
  );
}
