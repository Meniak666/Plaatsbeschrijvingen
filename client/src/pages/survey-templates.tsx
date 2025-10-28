import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Plus, Edit, Trash2, ChevronDown, ChevronRight, FileText } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { 
  insertSurveyTemplateSchema, 
  insertTemplateSubjectSchema,
  insertTemplateSubsectionSchema,
  insertTemplateTextSchema,
  type InsertSurveyTemplate,
  type InsertTemplateSubject,
  type InsertTemplateSubsection,
  type InsertTemplateText,
  type SurveyTemplate,
  type TemplateSubject,
  type TemplateSubsection,
  type TemplateText
} from "@shared/schema";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Badge } from "@/components/ui/badge";

type TemplateWithHierarchy = SurveyTemplate & {
  subjects?: (TemplateSubject & {
    subsections?: (TemplateSubsection & {
      texts?: TemplateText[];
    })[];
  })[];
};

export default function SurveyTemplates() {
  const { t } = useTranslation();
  const [selectedTemplate, setSelectedTemplate] = useState<string | null>(null);
  const [templateDialog, setTemplateDialog] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<SurveyTemplate | null>(null);
  const [deleteTemplate, setDeleteTemplate] = useState<SurveyTemplate | null>(null);
  
  // For subject/subsection/text dialogs
  const [subjectDialog, setSubjectDialog] = useState(false);
  const [editingSubject, setEditingSubject] = useState<TemplateSubject | null>(null);
  const [subsectionDialog, setSubsectionDialog] = useState(false);
  const [editingSubsection, setEditingSubsection] = useState<TemplateSubsection | null>(null);
  const [editingSubsectionParent, setEditingSubsectionParent] = useState<string | null>(null);
  const [textDialog, setTextDialog] = useState(false);
  const [editingText, setEditingText] = useState<TemplateText | null>(null);
  const [editingTextParent, setEditingTextParent] = useState<string | null>(null);
  
  const { toast } = useToast();

  const { data: templates, isLoading } = useQuery<TemplateWithHierarchy[]>({
    queryKey: ["/api/templates"],
  });

  const { data: subjects } = useQuery<TemplateSubject[]>({
    queryKey: selectedTemplate ? [`/api/templates/${selectedTemplate}/subjects`] : ["/api/templates/none/subjects"],
    enabled: !!selectedTemplate,
  });

  const templateForm = useForm<InsertSurveyTemplate>({
    resolver: zodResolver(insertSurveyTemplateSchema),
    defaultValues: {
      name: "",
      description: "",
    },
  });

  const subjectForm = useForm<InsertTemplateSubject>({
    resolver: zodResolver(insertTemplateSubjectSchema),
    defaultValues: {
      name: "",
      templateId: "",
      order: 0,
    },
  });

  const subsectionForm = useForm<InsertTemplateSubsection>({
    resolver: zodResolver(insertTemplateSubsectionSchema),
    defaultValues: {
      name: "",
      subjectId: "",
      order: 0,
      weightPercentage: 0,
      status: "neutral",
      statusIcon: "Circle",
    },
  });

  const textForm = useForm<InsertTemplateText>({
    resolver: zodResolver(insertTemplateTextSchema),
    defaultValues: {
      text: "",
      subsectionId: "",
      order: 0,
      weight: "1",
      status: "neutral",
      autoShow: false,
    },
  });

  // Template mutations
  const createTemplateMutation = useMutation({
    mutationFn: (data: InsertSurveyTemplate) => apiRequest("POST", "/api/templates", data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/templates"] });
      toast({ title: "Template created successfully" });
      setTemplateDialog(false);
      templateForm.reset();
    },
    onError: () => {
      toast({ title: "Failed to create template", variant: "destructive" });
    },
  });

  const updateTemplateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: InsertSurveyTemplate }) =>
      apiRequest("PATCH", `/api/templates/${id}`, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/templates"] });
      toast({ title: "Template updated successfully" });
      setTemplateDialog(false);
      setEditingTemplate(null);
      templateForm.reset();
    },
    onError: () => {
      toast({ title: "Failed to update template", variant: "destructive" });
    },
  });

  const deleteTemplateMutation = useMutation({
    mutationFn: (id: string) => apiRequest("DELETE", `/api/templates/${id}`, {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/templates"] });
      toast({ title: "Template deleted successfully" });
      setDeleteTemplate(null);
      if (selectedTemplate === deleteTemplate?.id) {
        setSelectedTemplate(null);
      }
    },
    onError: () => {
      toast({ title: "Failed to delete template", variant: "destructive" });
    },
  });

  // Subject mutations
  const createSubjectMutation = useMutation({
    mutationFn: (data: InsertTemplateSubject) => apiRequest("POST", "/api/subjects", data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/templates/${selectedTemplate}/subjects`] });
      toast({ title: "Subject created successfully" });
      setSubjectDialog(false);
      subjectForm.reset();
    },
    onError: () => {
      toast({ title: "Failed to create subject", variant: "destructive" });
    },
  });

  const updateSubjectMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<InsertTemplateSubject> }) =>
      apiRequest("PATCH", `/api/subjects/${id}`, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/templates/${selectedTemplate}/subjects`] });
      toast({ title: "Subject updated successfully" });
      setSubjectDialog(false);
      setEditingSubject(null);
      subjectForm.reset();
    },
    onError: () => {
      toast({ title: "Failed to update subject", variant: "destructive" });
    },
  });

  const deleteSubjectMutation = useMutation({
    mutationFn: (id: string) => apiRequest("DELETE", `/api/subjects/${id}`, {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/templates/${selectedTemplate}/subjects`] });
      toast({ title: "Subject deleted successfully" });
    },
    onError: () => {
      toast({ title: "Failed to delete subject", variant: "destructive" });
    },
  });

  // Subsection mutations
  const createSubsectionMutation = useMutation({
    mutationFn: (data: InsertTemplateSubsection) => apiRequest("POST", "/api/subsections", data),
    onSuccess: (_, variables) => {
      // Invalidate the subsections list for the parent subject
      queryClient.invalidateQueries({ queryKey: [`/api/subjects/${variables.subjectId}/subsections`] });
      // Also invalidate the subjects list to update the count badge
      queryClient.invalidateQueries({ queryKey: [`/api/templates/${selectedTemplate}/subjects`] });
      toast({ title: "Subsection created successfully" });
      setSubsectionDialog(false);
      subsectionForm.reset();
    },
    onError: () => {
      toast({ title: "Failed to create subsection", variant: "destructive" });
    },
  });

  const deleteSubsectionMutation = useMutation({
    mutationFn: ({ id, subjectId }: { id: string; subjectId: string }) => 
      apiRequest("DELETE", `/api/subsections/${id}`, {}),
    onSuccess: (_, variables) => {
      // Invalidate the specific subsection list for this subject
      queryClient.invalidateQueries({ queryKey: [`/api/subjects/${variables.subjectId}/subsections`] });
      // Also invalidate subjects list to update the count badge
      queryClient.invalidateQueries({ queryKey: [`/api/templates/${selectedTemplate}/subjects`] });
      toast({ title: "Subsection deleted successfully" });
    },
    onError: () => {
      toast({ title: "Failed to delete subsection", variant: "destructive" });
    },
  });

  // Text mutations
  const createTextMutation = useMutation({
    mutationFn: (data: InsertTemplateText) => apiRequest("POST", "/api/texts", data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/templates/${selectedTemplate}/subjects`] });
      queryClient.invalidateQueries({ queryKey: ["/api/subjects"] });
      queryClient.invalidateQueries({ queryKey: ["/api/subsections"] });
      toast({ title: "Text created successfully" });
      setTextDialog(false);
      textForm.reset();
    },
    onError: () => {
      toast({ title: "Failed to create text", variant: "destructive" });
    },
  });

  const deleteTextMutation = useMutation({
    mutationFn: ({ id, subsectionId }: { id: string; subsectionId: string }) => 
      apiRequest("DELETE", `/api/texts/${id}`, {}),
    onSuccess: (_, variables) => {
      // Invalidate the specific text list for this subsection
      queryClient.invalidateQueries({ queryKey: [`/api/subsections/${variables.subsectionId}/texts`] });
      toast({ title: "Text deleted successfully" });
    },
    onError: () => {
      toast({ title: "Failed to delete text", variant: "destructive" });
    },
  });

  const handleNewTemplate = () => {
    setEditingTemplate(null);
    templateForm.reset({ name: "", description: "" });
    setTemplateDialog(true);
  };

  const handleEditTemplate = (template: SurveyTemplate) => {
    setEditingTemplate(template);
    templateForm.reset({
      name: template.name,
      description: template.description || "",
    });
    setTemplateDialog(true);
  };

  const handleNewSubject = () => {
    if (!selectedTemplate) return;
    setEditingSubject(null);
    const nextOrder = (subjects?.length || 0) + 1;
    subjectForm.reset({
      name: "",
      templateId: selectedTemplate,
      order: nextOrder,
    });
    setSubjectDialog(true);
  };

  const handleNewSubsection = (subjectId: string, currentCount: number) => {
    setEditingSubsection(null);
    setEditingSubsectionParent(subjectId);
    subsectionForm.reset({
      name: "",
      subjectId: subjectId,
      order: currentCount + 1,
      weightPercentage: 0,
      status: "neutral",
      statusIcon: "Circle",
    });
    setSubsectionDialog(true);
  };

  const handleNewText = (subsectionId: string, currentCount: number) => {
    setEditingText(null);
    setEditingTextParent(subsectionId);
    textForm.reset({
      text: "",
      subsectionId: subsectionId,
      order: currentCount + 1,
      weight: "1",
      status: "neutral",
      autoShow: false,
    });
    setTextDialog(true);
  };

  const onTemplateSubmit = (data: InsertSurveyTemplate) => {
    if (editingTemplate) {
      updateTemplateMutation.mutate({ id: editingTemplate.id, data });
    } else {
      createTemplateMutation.mutate(data);
    }
  };

  const onSubjectSubmit = (data: InsertTemplateSubject) => {
    if (editingSubject) {
      updateSubjectMutation.mutate({ id: editingSubject.id, data });
    } else {
      createSubjectMutation.mutate(data);
    }
  };

  const onSubsectionSubmit = (data: InsertTemplateSubsection) => {
    createSubsectionMutation.mutate(data);
  };

  const onTextSubmit = (data: InsertTemplateText) => {
    createTextMutation.mutate(data);
  };

  // Fetch subsections for a subject
  const SubjectAccordion = ({ subject }: { subject: TemplateSubject }) => {
    const { data: subsections } = useQuery<TemplateSubsection[]>({
      queryKey: [`/api/subjects/${subject.id}/subsections`],
      enabled: !!subject.id,
    });

    return (
      <AccordionItem value={subject.id} className="border rounded-lg px-4">
        <AccordionTrigger className="hover:no-underline">
          <div className="flex items-center justify-between w-full pr-4">
            <div className="flex items-center gap-3">
              <ChevronRight className="h-4 w-4" />
              <span className="font-medium">{subject.name}</span>
              <Badge variant="outline" className="text-xs">
                {subsections?.length || 0} subsections
              </Badge>
            </div>
            <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
              <div
                role="button"
                tabIndex={0}
                className="inline-flex items-center justify-center min-h-8 px-2 rounded-md hover-elevate active-elevate-2 cursor-pointer"
                onClick={() => handleNewSubsection(subject.id, subsections?.length || 0)}
                onKeyDown={(e) => e.key === 'Enter' && handleNewSubsection(subject.id, subsections?.length || 0)}
                data-testid={`button-add-subsection-${subject.id}`}
              >
                <Plus className="h-4 w-4" />
              </div>
              <div
                role="button"
                tabIndex={0}
                className="inline-flex items-center justify-center min-h-8 px-2 rounded-md hover-elevate active-elevate-2 cursor-pointer"
                onClick={() => deleteSubjectMutation.mutate(subject.id)}
                onKeyDown={(e) => e.key === 'Enter' && deleteSubjectMutation.mutate(subject.id)}
                data-testid={`button-delete-subject-${subject.id}`}
              >
                <Trash2 className="h-4 w-4" />
              </div>
            </div>
          </div>
        </AccordionTrigger>
        <AccordionContent>
          <div className="pl-6 space-y-2 mt-2">
            {subsections && subsections.length > 0 ? (
              subsections.map((subsection) => (
                <SubsectionAccordion key={subsection.id} subsection={subsection} subjectId={subject.id} />
              ))
            ) : (
              <p className="text-sm text-muted-foreground py-4">No subsections yet. Add one to get started.</p>
            )}
          </div>
        </AccordionContent>
      </AccordionItem>
    );
  };

  // Fetch texts for a subsection
  const SubsectionAccordion = ({ subsection, subjectId }: { subsection: TemplateSubsection; subjectId: string }) => {
    const { data: texts } = useQuery<TemplateText[]>({
      queryKey: [`/api/subsections/${subsection.id}/texts`],
      enabled: !!subsection.id,
    });

    return (
      <Accordion type="single" collapsible className="w-full">
        <AccordionItem value={subsection.id} className="border rounded-lg px-3">
          <AccordionTrigger className="hover:no-underline py-3">
            <div className="flex items-center justify-between w-full pr-4">
              <div className="flex items-center gap-2">
                <ChevronDown className="h-3 w-3" />
                <span className="text-sm font-medium">{subsection.name}</span>
                <Badge variant="secondary" className="text-xs">
                  {texts?.length || 0} texts
                </Badge>
                {subsection.weightPercentage > 0 && (
                  <Badge variant="outline" className="text-xs">
                    {subsection.weightPercentage}%
                  </Badge>
                )}
              </div>
              <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                <div
                  role="button"
                  tabIndex={0}
                  className="inline-flex items-center justify-center min-h-8 px-2 rounded-md hover-elevate active-elevate-2 cursor-pointer"
                  onClick={() => handleNewText(subsection.id, texts?.length || 0)}
                  onKeyDown={(e) => e.key === 'Enter' && handleNewText(subsection.id, texts?.length || 0)}
                  data-testid={`button-add-text-${subsection.id}`}
                >
                  <Plus className="h-3 w-3" />
                </div>
                <div
                  role="button"
                  tabIndex={0}
                  className="inline-flex items-center justify-center min-h-8 px-2 rounded-md hover-elevate active-elevate-2 cursor-pointer"
                  onClick={() => deleteSubsectionMutation.mutate({ id: subsection.id, subjectId })}
                  onKeyDown={(e) => e.key === 'Enter' && deleteSubsectionMutation.mutate({ id: subsection.id, subjectId })}
                  data-testid={`button-delete-subsection-${subsection.id}`}
                >
                  <Trash2 className="h-3 w-3" />
                </div>
              </div>
            </div>
          </AccordionTrigger>
          <AccordionContent>
            <div className="pl-6 space-y-1 mt-2">
              {texts && texts.length > 0 ? (
                texts.map((text) => (
                  <div key={text.id} className="flex items-center justify-between p-2 hover-elevate rounded border">
                    <div className="flex items-center gap-2 flex-1">
                      <div 
                        className={`w-3 h-3 rounded-full flex-shrink-0 ${
                          text.status === 'ok' ? 'bg-green-500' : 
                          text.status === 'not-ok' ? 'bg-red-500' : 
                          'bg-gray-400'
                        }`}
                        title={text.status === 'ok' ? 'OK' : text.status === 'not-ok' ? 'Not OK' : 'Neutral'}
                      />
                      <span className="text-sm">{text.text}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      {text.autoShow && (
                        <Badge variant="default" className="text-xs">
                          Auto-show
                        </Badge>
                      )}
                      <Badge variant="outline" className="text-xs">
                        weight: {text.weight}
                      </Badge>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => deleteTextMutation.mutate({ id: text.id, subsectionId: subsection.id })}
                        data-testid={`button-delete-text-${text.id}`}
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-xs text-muted-foreground py-2">No selectable texts yet.</p>
              )}
            </div>
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    );
  };

  return (
    <div className="flex-1 overflow-auto">
      <div className="max-w-7xl mx-auto p-6 space-y-6">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Survey Templates</h1>
            <p className="text-muted-foreground mt-1">
              Manage hierarchical survey templates with subjects, subsections, and selectable texts
            </p>
          </div>
          <Button onClick={handleNewTemplate} data-testid="button-add-template">
            <Plus className="h-4 w-4 mr-2" />
            New Template
          </Button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Templates List */}
          <Card className="lg:col-span-1">
            <CardHeader>
              <CardTitle>Templates</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {isLoading ? (
                <p className="text-sm text-muted-foreground">Loading templates...</p>
              ) : templates && templates.length > 0 ? (
                templates.map((template) => (
                  <div
                    key={template.id}
                    className={`p-3 rounded-lg border cursor-pointer hover-elevate ${
                      selectedTemplate === template.id ? "border-primary bg-accent" : ""
                    }`}
                    onClick={() => setSelectedTemplate(template.id)}
                    data-testid={`template-item-${template.id}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1">
                        <p className="font-medium">{template.name}</p>
                        {template.description && (
                          <p className="text-sm text-muted-foreground mt-1 line-clamp-2">
                            {template.description}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleEditTemplate(template);
                          }}
                          data-testid={`button-edit-template-${template.id}`}
                        >
                          <Edit className="h-4 w-4" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDeleteTemplate(template);
                          }}
                          data-testid={`button-delete-template-${template.id}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-sm text-muted-foreground">No templates yet. Create one to get started.</p>
              )}
            </CardContent>
          </Card>

          {/* Template Hierarchy */}
          <Card className="lg:col-span-2">
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle>Template Structure</CardTitle>
                {selectedTemplate && (
                  <Button onClick={handleNewSubject} size="sm" data-testid="button-add-subject">
                    <Plus className="h-4 w-4 mr-2" />
                    Add Subject
                  </Button>
                )}
              </div>
            </CardHeader>
            <CardContent>
              {!selectedTemplate ? (
                <div className="flex flex-col items-center justify-center py-12 text-center">
                  <FileText className="h-12 w-12 text-muted-foreground mb-4" />
                  <p className="text-muted-foreground">Select a template to view and edit its structure</p>
                </div>
              ) : subjects && subjects.length > 0 ? (
                <Accordion type="single" collapsible className="w-full space-y-2">
                  {subjects.map((subject) => (
                    <SubjectAccordion key={subject.id} subject={subject} />
                  ))}
                </Accordion>
              ) : (
                <p className="text-sm text-muted-foreground py-8 text-center">
                  No subjects yet. Add a subject to start building your template structure.
                </p>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Template Dialog */}
        <Dialog open={templateDialog} onOpenChange={setTemplateDialog}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{editingTemplate ? "Edit Template" : "New Template"}</DialogTitle>
              <DialogDescription>
                {editingTemplate ? "Update template details" : "Create a new survey template"}
              </DialogDescription>
            </DialogHeader>
            <Form {...templateForm}>
              <form onSubmit={templateForm.handleSubmit(onTemplateSubmit)} className="space-y-4">
                <FormField
                  control={templateForm.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Name *</FormLabel>
                      <FormControl>
                        <Input placeholder="Safety Inspection Template" {...field} data-testid="input-template-name" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={templateForm.control}
                  name="description"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Description</FormLabel>
                      <FormControl>
                        <Textarea
                          placeholder="Template description..."
                          {...field}
                          value={field.value ?? ""}
                          data-testid="input-template-description"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <DialogFooter>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setTemplateDialog(false)}
                    data-testid="button-cancel-template"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    disabled={createTemplateMutation.isPending || updateTemplateMutation.isPending}
                    data-testid="button-save-template"
                  >
                    {editingTemplate ? "Update" : "Create"}
                  </Button>
                </DialogFooter>
              </form>
            </Form>
          </DialogContent>
        </Dialog>

        {/* Subject Dialog */}
        <Dialog open={subjectDialog} onOpenChange={setSubjectDialog}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{editingSubject ? "Edit Subject" : "New Subject"}</DialogTitle>
              <DialogDescription>
                {editingSubject ? "Update subject details" : "Add a new subject to this template"}
              </DialogDescription>
            </DialogHeader>
            <Form {...subjectForm}>
              <form onSubmit={subjectForm.handleSubmit(onSubjectSubmit)} className="space-y-4">
                <FormField
                  control={subjectForm.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Subject Name *</FormLabel>
                      <FormControl>
                        <Input placeholder="Personal Protective Equipment" {...field} data-testid="input-subject-name" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <DialogFooter>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setSubjectDialog(false)}
                    data-testid="button-cancel-subject"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    disabled={createSubjectMutation.isPending || updateSubjectMutation.isPending}
                    data-testid="button-save-subject"
                  >
                    {editingSubject ? "Update" : "Create"}
                  </Button>
                </DialogFooter>
              </form>
            </Form>
          </DialogContent>
        </Dialog>

        {/* Subsection Dialog */}
        <Dialog open={subsectionDialog} onOpenChange={setSubsectionDialog}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>New Subsection</DialogTitle>
              <DialogDescription>Add a new subsection under this subject</DialogDescription>
            </DialogHeader>
            <Form {...subsectionForm}>
              <form onSubmit={subsectionForm.handleSubmit(onSubsectionSubmit)} className="space-y-4">
                <FormField
                  control={subsectionForm.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Subsection Name *</FormLabel>
                      <FormControl>
                        <Input placeholder="Hard Hat Usage" {...field} data-testid="input-subsection-name" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={subsectionForm.control}
                  name="weightPercentage"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Weight Percentage</FormLabel>
                      <FormControl>
                        <Input
                          type="number"
                          min="0"
                          max="100"
                          placeholder="10"
                          {...field}
                          value={field.value ?? ""}
                          onChange={(e) => field.onChange(e.target.value ? parseInt(e.target.value) : 0)}
                          data-testid="input-subsection-weight"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <DialogFooter>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setSubsectionDialog(false)}
                    data-testid="button-cancel-subsection"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    disabled={createSubsectionMutation.isPending}
                    data-testid="button-save-subsection"
                  >
                    Create
                  </Button>
                </DialogFooter>
              </form>
            </Form>
          </DialogContent>
        </Dialog>

        {/* Text Dialog */}
        <Dialog open={textDialog} onOpenChange={setTextDialog}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>New Selectable Text</DialogTitle>
              <DialogDescription>Add a selectable text option for this subsection</DialogDescription>
            </DialogHeader>
            <Form {...textForm}>
              <form onSubmit={textForm.handleSubmit(onTextSubmit)} className="space-y-4">
                <FormField
                  control={textForm.control}
                  name="text"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Text *</FormLabel>
                      <FormControl>
                        <Textarea
                          placeholder="Workers not wearing hard hats in designated areas"
                          {...field}
                          data-testid="input-text-content"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={textForm.control}
                  name="weight"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Weight</FormLabel>
                      <FormControl>
                        <Input
                          type="number"
                          step="0.1"
                          min="0"
                          placeholder="1.0"
                          {...field}
                          data-testid="input-text-weight"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={textForm.control}
                  name="status"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Status</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger data-testid="select-text-status">
                            <SelectValue placeholder="Select status" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="ok" data-testid="option-status-ok">
                            <div className="flex items-center gap-2">
                              <div className="w-3 h-3 rounded-full bg-green-500"></div>
                              <span>OK</span>
                            </div>
                          </SelectItem>
                          <SelectItem value="not-ok" data-testid="option-status-not-ok">
                            <div className="flex items-center gap-2">
                              <div className="w-3 h-3 rounded-full bg-red-500"></div>
                              <span>Not OK</span>
                            </div>
                          </SelectItem>
                          <SelectItem value="neutral" data-testid="option-status-neutral">
                            <div className="flex items-center gap-2">
                              <div className="w-3 h-3 rounded-full bg-gray-400"></div>
                              <span>Neutral</span>
                            </div>
                          </SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={textForm.control}
                  name="autoShow"
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-start space-x-3 space-y-0 rounded-md border p-4">
                      <FormControl>
                        <Checkbox
                          checked={field.value}
                          onCheckedChange={field.onChange}
                          data-testid="checkbox-auto-show"
                        />
                      </FormControl>
                      <div className="space-y-1 leading-none">
                        <FormLabel>
                          Auto-show in surveys
                        </FormLabel>
                        <p className="text-sm text-muted-foreground">
                          This text will automatically appear in every survey using this template
                        </p>
                      </div>
                    </FormItem>
                  )}
                />
                <DialogFooter>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setTextDialog(false)}
                    data-testid="button-cancel-text"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    disabled={createTextMutation.isPending}
                    data-testid="button-save-text"
                  >
                    Create
                  </Button>
                </DialogFooter>
              </form>
            </Form>
          </DialogContent>
        </Dialog>

        {/* Delete Template Dialog */}
        <AlertDialog open={!!deleteTemplate} onOpenChange={() => setDeleteTemplate(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete Template</AlertDialogTitle>
              <AlertDialogDescription>
                Are you sure you want to delete "{deleteTemplate?.name}"? This will also delete all subjects,
                subsections, and texts within this template. This action cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel data-testid="button-cancel-delete-template">Cancel</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => deleteTemplate && deleteTemplateMutation.mutate(deleteTemplate.id)}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                data-testid="button-confirm-delete-template"
              >
                Delete
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </div>
  );
}
