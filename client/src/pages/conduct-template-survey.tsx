import { useState, useEffect } from "react";
import { useRoute, useLocation } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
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
import { ArrowLeft, Save, Check, Upload } from "lucide-react";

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

  // Save responses mutation
  const saveResponsesMutation = useMutation({
    mutationFn: async () => {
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
      // First save responses
      const responsesArray = Array.from(responses.values());
      await apiRequest("POST", `/api/surveys-v2/${surveyId}/template-responses`, responsesArray);

      // Then mark survey as completed
      return apiRequest("PATCH", `/api/surveys-v2/${surveyId}`, { status: "completed" });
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

                      {/* Photo Upload Placeholder */}
                      <div>
                        <Label className="text-sm font-medium mb-2">Photos:</Label>
                        <div className="border-2 border-dashed rounded-lg p-4 text-center text-sm text-muted-foreground">
                          <Upload className="h-8 w-8 mx-auto mb-2 opacity-50" />
                          <p>Photo upload coming soon</p>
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
