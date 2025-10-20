import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { ChevronDown, ChevronRight, Upload, Save, Building2, ClipboardList, CheckCircle2, CheckCircle, XCircle, Circle, AlertCircle, CheckSquare, Star, Shield, Flag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  insertSurveySchema,
  insertSurveySubsectionResponseSchema,
  type Client,
  type SurveyTemplate,
  type TemplateSubject,
  type TemplateSubsection,
  type TemplateText,
  type InsertSurvey,
  type InsertSurveySubsectionResponse,
} from "@shared/schema";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { useTranslation } from "react-i18next";

type Project = {
  id: string;
  name: string;
  clientId: string;
  client?: Client;
};

interface SubsectionResponse {
  subsectionId: string;
  status: string;
  selectedTextIds: string[];
  photoPath: string | null;
  notes: string;
}

export default function ConductSurvey() {
  const { t } = useTranslation();
  const [, navigate] = useLocation();
  const [selectedProject, setSelectedProject] = useState<string>("");
  const [selectedTemplate, setSelectedTemplate] = useState<string>("");
  const [subsectionResponses, setSubsectionResponses] = useState<Record<string, SubsectionResponse>>({});
  const [uploadingPhotos, setUploadingPhotos] = useState<Set<string>>(new Set());
  const { toast } = useToast();

  const { data: projects } = useQuery<Project[]>({
    queryKey: ["/api/projects"],
  });

  const { data: templates } = useQuery<SurveyTemplate[]>({
    queryKey: ["/api/templates"],
  });

  const surveySchema = insertSurveySchema.extend({
    projectId: z.string().min(1, "Please select a project"),
    templateId: z.string().min(1, "Template is required"),
  });

  const form = useForm<InsertSurvey>({
    resolver: zodResolver(surveySchema),
    defaultValues: {
      projectId: "",
      templateId: "",
      status: "draft",
      conductedBy: "System User",
    },
  });

  // Get the selected project and its client's template
  const selectedProjectData = projects?.find(p => p.id === selectedProject);
  const clientTemplate = selectedProjectData?.client?.templateId;

  // Auto-set template when project is selected
  useEffect(() => {
    if (selectedProject && clientTemplate && selectedTemplate !== clientTemplate) {
      setSelectedTemplate(clientTemplate);
      form.setValue("templateId", clientTemplate);
    }
  }, [selectedProject, clientTemplate, selectedTemplate, form]);

  const { data: subjects, isLoading: loadingSubjects } = useQuery<TemplateSubject[]>({
    queryKey: ["/api/templates", selectedTemplate, "subjects"],
    enabled: !!selectedTemplate,
  });

  const createSurveyMutation = useMutation({
    mutationFn: async (data: InsertSurvey) => {
      // Create survey
      const surveyResponse = await apiRequest("POST", "/api/surveys", data);
      const survey = await surveyResponse.json();
      
      // Create subsection responses
      const responses = Object.values(subsectionResponses);
      if (responses.length > 0) {
        await Promise.all(
          responses.map(async (response) => {
            const res = await apiRequest("POST", `/api/surveys/${survey.id}/subsection-responses`, {
              subsectionId: response.subsectionId,
              status: response.status,
              selectedTextIds: response.selectedTextIds,
              photoUrls: response.photoPath ? [response.photoPath] : [],
              notes: response.notes,
            });
            return res.json();
          })
        );
        
        // Calculate and persist the score
        const completeResponse = await apiRequest("POST", `/api/surveys/${survey.id}/complete`, {});
        await completeResponse.json();
      }
      
      return survey;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/surveys"] });
      queryClient.invalidateQueries({ queryKey: ["/api/stats"] });
      toast({ title: "Survey saved successfully" });
      navigate("/surveys");
    },
    onError: () => {
      toast({ 
        title: "Failed to save survey", 
        variant: "destructive" 
      });
    },
  });

  const handlePhotoUpload = async (subsectionId: string, file: File) => {
    setUploadingPhotos(prev => new Set(prev).add(subsectionId));
    
    try {
      const formData = new FormData();
      formData.append("file", file);
      
      const response = await fetch("/api/upload", {
        method: "POST",
        body: formData,
      });
      
      if (!response.ok) throw new Error("Upload failed");
      
      const data = await response.json();
      
      setSubsectionResponses(prev => ({
        ...prev,
        [subsectionId]: {
          ...prev[subsectionId],
          subsectionId,
          status: prev[subsectionId]?.status || "neutral",
          selectedTextIds: prev[subsectionId]?.selectedTextIds || [],
          photoPath: data.path,
          notes: prev[subsectionId]?.notes || "",
        },
      }));
      
      toast({ title: "Photo uploaded successfully" });
    } catch (error) {
      toast({ 
        title: "Failed to upload photo", 
        variant: "destructive" 
      });
    } finally {
      setUploadingPhotos(prev => {
        const next = new Set(prev);
        next.delete(subsectionId);
        return next;
      });
    }
  };

  const toggleTextSelection = (subsectionId: string, textId: string) => {
    setSubsectionResponses(prev => {
      const current = prev[subsectionId] || {
        subsectionId,
        status: "neutral",
        selectedTextIds: [],
        photoPath: null,
        notes: "",
      };
      
      const selectedTextIds = current.selectedTextIds.includes(textId)
        ? current.selectedTextIds.filter(id => id !== textId)
        : [...current.selectedTextIds, textId];
      
      return {
        ...prev,
        [subsectionId]: {
          ...current,
          selectedTextIds,
        },
      };
    });
  };

  const updateStatus = (subsectionId: string, status: string) => {
    setSubsectionResponses(prev => ({
      ...prev,
      [subsectionId]: {
        ...prev[subsectionId],
        subsectionId,
        status,
        selectedTextIds: prev[subsectionId]?.selectedTextIds || [],
        photoPath: prev[subsectionId]?.photoPath || null,
        notes: prev[subsectionId]?.notes || "",
      },
    }));
  };

  const updateNotes = (subsectionId: string, notes: string) => {
    setSubsectionResponses(prev => ({
      ...prev,
      [subsectionId]: {
        ...prev[subsectionId],
        subsectionId,
        status: prev[subsectionId]?.status || "neutral",
        selectedTextIds: prev[subsectionId]?.selectedTextIds || [],
        photoPath: prev[subsectionId]?.photoPath || null,
        notes,
      },
    }));
  };

  const onSubmit = (data: InsertSurvey) => {
    createSurveyMutation.mutate(data);
  };

  const isReady = selectedProject && selectedTemplate;

  return (
    <div className="flex-1 overflow-auto">
      <div className="max-w-7xl mx-auto p-6 space-y-6">
        <div>
          <h1 className="text-4xl font-semibold" data-testid="text-page-title">
            {t("reports.conductReport")}
          </h1>
          <p className="text-muted-foreground mt-2">
            {t("reports.conductReportDesc")}
          </p>
        </div>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            <div className="grid gap-4">
              <FormField
                control={form.control}
                name="projectId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("projects.title")}</FormLabel>
                    <Select
                      value={field.value}
                      onValueChange={(value) => {
                        field.onChange(value);
                        setSelectedProject(value);
                        // Reset template when project changes
                        setSelectedTemplate("");
                      }}
                      data-testid="select-project"
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select a project" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {projects?.map((project) => (
                          <SelectItem key={project.id} value={project.id}>
                            <div className="flex items-center gap-2">
                              <Building2 className="h-4 w-4" />
                              {project.name} {project.client && `(${project.client.name})`}
                            </div>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {selectedProject && !clientTemplate && (
                <div className="space-y-4">
                  <div className="p-4 bg-amber-500/10 border border-amber-500/20 rounded-md">
                    <p className="text-sm text-amber-700 dark:text-amber-400">
                      <AlertCircle className="inline h-4 w-4 mr-1" />
                      This project's client does not have a default template. Please select a template manually.
                    </p>
                  </div>
                  
                  <FormField
                    control={form.control}
                    name="templateId"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Survey Template *</FormLabel>
                        <Select
                          value={field.value}
                          onValueChange={(value) => {
                            field.onChange(value);
                            setSelectedTemplate(value);
                          }}
                          data-testid="select-template"
                        >
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Select a template" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {templates?.map((template) => (
                              <SelectItem key={template.id} value={template.id}>
                                <div className="flex items-center gap-2">
                                  <ClipboardList className="h-4 w-4" />
                                  {template.name}
                                </div>
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              )}

              {selectedProject && clientTemplate && selectedProjectData && (
                <div className="p-4 bg-muted rounded-md">
                  <p className="text-sm text-muted-foreground">
                    <span className="font-medium">Client:</span> {selectedProjectData.client?.name}
                  </p>
                  <p className="text-sm text-muted-foreground mt-1">
                    <span className="font-medium">Survey Template:</span> Auto-selected from client
                  </p>
                </div>
              )}
            </div>

            {isReady && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-2xl font-semibold">Survey Questions</h2>
                  <Badge variant="secondary">
                    {Object.keys(subsectionResponses).length} subsections responded
                  </Badge>
                </div>

                {loadingSubjects ? (
                  <div className="space-y-4">
                    {[1, 2, 3].map((i) => (
                      <Skeleton key={i} className="h-32 w-full" />
                    ))}
                  </div>
                ) : subjects && subjects.length > 0 ? (
                  <div className="space-y-4">
                    {subjects.map((subject) => (
                      <SubjectCard
                        key={subject.id}
                        subject={subject}
                        subsectionResponses={subsectionResponses}
                        onToggleText={toggleTextSelection}
                        onUpdateStatus={updateStatus}
                        onUpdateNotes={updateNotes}
                        onPhotoUpload={handlePhotoUpload}
                        uploadingPhotos={uploadingPhotos}
                      />
                    ))}
                  </div>
                ) : (
                  <Card className="p-8 text-center">
                    <p className="text-muted-foreground">
                      This template has no subjects configured yet. Please build the template structure first.
                    </p>
                  </Card>
                )}
              </div>
            )}

            {isReady && subjects && subjects.length > 0 && (
              <div className="flex gap-2 justify-end">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => navigate("/surveys")}
                  data-testid="button-cancel"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={createSurveyMutation.isPending}
                  data-testid="button-submit"
                >
                  <Save className="h-4 w-4 mr-2" />
                  {createSurveyMutation.isPending ? "Saving..." : "Save Survey"}
                </Button>
              </div>
            )}
          </form>
        </Form>
      </div>
    </div>
  );
}

// Subject Card Component
function SubjectCard({
  subject,
  subsectionResponses,
  onToggleText,
  onUpdateStatus,
  onUpdateNotes,
  onPhotoUpload,
  uploadingPhotos,
}: {
  subject: TemplateSubject;
  subsectionResponses: Record<string, SubsectionResponse>;
  onToggleText: (subsectionId: string, textId: string) => void;
  onUpdateStatus: (subsectionId: string, status: string) => void;
  onUpdateNotes: (subsectionId: string, notes: string) => void;
  onPhotoUpload: (subsectionId: string, file: File) => void;
  uploadingPhotos: Set<string>;
}) {
  const [expanded, setExpanded] = useState(true);

  const { data: subsections } = useQuery<TemplateSubsection[]>({
    queryKey: ["/api/subjects", subject.id, "subsections"],
    enabled: expanded,
  });

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
          </Button>
          <CardTitle className="text-xl">{subject.name}</CardTitle>
          {subsections && (
            <Badge variant="secondary">
              {subsections.filter(s => subsectionResponses[s.id]).length} / {subsections.length} complete
            </Badge>
          )}
        </div>
      </CardHeader>
      {expanded && (
        <CardContent className="space-y-3">
          {subsections && subsections.length > 0 ? (
            subsections.map((subsection) => (
              <SubsectionCard
                key={subsection.id}
                subsection={subsection}
                response={subsectionResponses[subsection.id]}
                onToggleText={onToggleText}
                onUpdateStatus={onUpdateStatus}
                onUpdateNotes={onUpdateNotes}
                onPhotoUpload={onPhotoUpload}
                isUploading={uploadingPhotos.has(subsection.id)}
              />
            ))
          ) : (
            <p className="text-sm text-muted-foreground text-center py-4">
              No subsections configured for this subject
            </p>
          )}
        </CardContent>
      )}
    </Card>
  );
}

// Icon mapping for status icons
const iconMap: Record<string, any> = {
  CheckCircle,
  XCircle,
  Circle,
  AlertCircle,
  CheckSquare,
  Star,
  Shield,
  Flag,
};

// Subsection Card Component
function SubsectionCard({
  subsection,
  response,
  onToggleText,
  onUpdateStatus,
  onUpdateNotes,
  onPhotoUpload,
  isUploading,
}: {
  subsection: TemplateSubsection;
  response?: SubsectionResponse;
  onToggleText: (subsectionId: string, textId: string) => void;
  onUpdateStatus: (subsectionId: string, status: string) => void;
  onUpdateNotes: (subsectionId: string, notes: string) => void;
  onPhotoUpload: (subsectionId: string, file: File) => void;
  isUploading: boolean;
}) {
  const [expanded, setExpanded] = useState(false);

  const { data: texts } = useQuery<TemplateText[]>({
    queryKey: ["/api/subsections", subsection.id, "texts"],
    enabled: expanded,
  });

  const hasResponse = response && (response.selectedTextIds.length > 0 || response.photoPath || response.notes);

  return (
    <Card className="bg-muted/30">
      <div className="p-4 space-y-3">
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
          </Button>
          <h4 className="font-semibold flex-1">{subsection.name}</h4>
          {hasResponse && <CheckCircle2 className="h-4 w-4 text-chart-2" />}
        </div>

        {expanded && (
          <div className="pl-9 space-y-3">
            {/* Status Selection */}
            <div className="space-y-2">
              <p className="text-sm font-medium">Status (Weight: {subsection.weightPercentage}%):</p>
              <div className="grid grid-cols-3 gap-2">
                <Button
                  type="button"
                  variant={response?.status === "ok" ? "default" : "outline"}
                  size="sm"
                  onClick={() => onUpdateStatus(subsection.id, "ok")}
                  className="w-full"
                  data-testid={`button-status-ok-${subsection.id}`}
                >
                  <CheckCircle className="h-3 w-3 mr-2" />
                  OK
                </Button>
                <Button
                  type="button"
                  variant={response?.status === "notok" ? "destructive" : "outline"}
                  size="sm"
                  onClick={() => onUpdateStatus(subsection.id, "notok")}
                  className="w-full"
                  data-testid={`button-status-notok-${subsection.id}`}
                >
                  <XCircle className="h-3 w-3 mr-2" />
                  Not OK
                </Button>
                <Button
                  type="button"
                  variant={response?.status === "neutral" || !response?.status ? "secondary" : "outline"}
                  size="sm"
                  onClick={() => onUpdateStatus(subsection.id, "neutral")}
                  className="w-full"
                  data-testid={`button-status-neutral-${subsection.id}`}
                >
                  <Circle className="h-3 w-3 mr-2" />
                  Neutral
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                {subsection.status === "ok" && "OK adds this percentage to the score"}
                {subsection.status === "notok" && "Not OK subtracts this percentage from the score"}
                {subsection.status === "neutral" && "Neutral has no impact on the score"}
              </p>
            </div>

            {/* Selectable Texts */}
            {texts && texts.length > 0 && (
              <div className="space-y-2">
                <p className="text-sm font-medium">Select applicable items:</p>
                <div className="space-y-2">
                  {texts.map((text) => (
                    <div key={text.id} className="flex items-start gap-3 p-2 rounded bg-background">
                      <Checkbox
                        checked={response?.selectedTextIds.includes(text.id) || false}
                        onCheckedChange={() => onToggleText(subsection.id, text.id)}
                        data-testid={`checkbox-text-${text.id}`}
                      />
                      <div className="flex-1">
                        <p className="text-sm">{text.text}</p>
                        <Badge variant="outline" className="text-xs mt-1">
                          Weight: {text.weight}
                        </Badge>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Photo Upload */}
            <div className="space-y-2">
              <p className="text-sm font-medium">Photo (optional):</p>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isUploading}
                  onClick={() => {
                    const input = document.createElement("input");
                    input.type = "file";
                    input.accept = "image/*";
                    input.onchange = (e) => {
                      const file = (e.target as HTMLInputElement).files?.[0];
                      if (file) onPhotoUpload(subsection.id, file);
                    };
                    input.click();
                  }}
                  data-testid={`button-upload-photo-${subsection.id}`}
                >
                  <Upload className="h-3 w-3 mr-2" />
                  {isUploading ? "Uploading..." : "Upload Photo"}
                </Button>
                {response?.photoPath && (
                  <Badge variant="secondary" className="text-xs">
                    Photo uploaded
                  </Badge>
                )}
              </div>
              {response?.photoPath && (
                <img 
                  src={response.photoPath} 
                  alt="Subsection photo" 
                  className="max-w-xs rounded border"
                />
              )}
            </div>

            {/* Notes */}
            <div className="space-y-2">
              <p className="text-sm font-medium">Notes (optional):</p>
              <Textarea
                placeholder="Add any additional notes..."
                value={response?.notes || ""}
                onChange={(e) => onUpdateNotes(subsection.id, e.target.value)}
                rows={2}
                data-testid={`input-notes-${subsection.id}`}
              />
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}
