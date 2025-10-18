import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Plus, ClipboardList, Edit, Trash2, ChevronRight, ChevronDown, Weight, FileText, CheckCircle, XCircle, Circle, AlertCircle, CheckSquare, Star, Shield, Flag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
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
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  insertSurveyTemplateSchema,
  insertTemplateSubjectSchema,
  insertTemplateSubsectionSchema,
  insertTemplateTextSchema,
  type SurveyTemplate,
  type InsertSurveyTemplate,
  type TemplateSubject,
  type InsertTemplateSubject,
  type TemplateSubsection,
  type InsertTemplateSubsection,
  type TemplateText,
  type InsertTemplateText,
} from "@shared/schema";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Skeleton } from "@/components/ui/skeleton";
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
import { Badge } from "@/components/ui/badge";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";

export default function SurveyTemplates() {
  const [open, setOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<SurveyTemplate | null>(null);
  const [deleteTemplate, setDeleteTemplate] = useState<SurveyTemplate | null>(null);
  const [builderOpen, setBuilderOpen] = useState(false);
  const [buildingTemplate, setBuildingTemplate] = useState<SurveyTemplate | null>(null);
  const { toast } = useToast();

  const { data: templates, isLoading } = useQuery<SurveyTemplate[]>({
    queryKey: ["/api/templates"],
  });

  const form = useForm<InsertSurveyTemplate>({
    resolver: zodResolver(insertSurveyTemplateSchema),
    defaultValues: {
      name: "",
      description: "",
    },
  });

  const createMutation = useMutation({
    mutationFn: (data: InsertSurveyTemplate) => apiRequest("POST", "/api/templates", data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/templates"] });
      queryClient.invalidateQueries({ queryKey: ["/api/stats"] });
      toast({ title: "Template created successfully" });
      setOpen(false);
      setEditingTemplate(null);
      form.reset();
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: InsertSurveyTemplate }) =>
      apiRequest("PATCH", `/api/templates/${id}`, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/templates"] });
      toast({ title: "Template updated successfully" });
      setOpen(false);
      setEditingTemplate(null);
      form.reset();
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiRequest("DELETE", `/api/templates/${id}`, {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/templates"] });
      queryClient.invalidateQueries({ queryKey: ["/api/stats"] });
      toast({ title: "Template deleted successfully" });
      setDeleteTemplate(null);
    },
  });

  const onSubmit = (data: InsertSurveyTemplate) => {
    if (editingTemplate) {
      updateMutation.mutate({ id: editingTemplate.id, data });
    } else {
      createMutation.mutate(data);
    }
  };

  const handleEdit = (template: SurveyTemplate) => {
    setEditingTemplate(template);
    form.reset({
      name: template.name,
      description: template.description || "",
    });
    setOpen(true);
  };

  const handleNew = () => {
    setEditingTemplate(null);
    form.reset();
    setOpen(true);
  };

  const handleBuildTemplate = (template: SurveyTemplate) => {
    setBuildingTemplate(template);
    setBuilderOpen(true);
  };

  return (
    <div className="flex-1 overflow-auto">
      <div className="max-w-7xl mx-auto p-6 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-4xl font-semibold" data-testid="text-page-title">
              Survey Templates
            </h1>
            <p className="text-muted-foreground mt-2">
              Create hierarchical survey templates with subjects, subsections, and selectable texts
            </p>
          </div>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button onClick={handleNew} data-testid="button-new-template">
                <Plus className="h-4 w-4 mr-2" />
                New Template
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>
                  {editingTemplate ? "Edit Template" : "Create Template"}
                </DialogTitle>
                <DialogDescription>
                  {editingTemplate
                    ? "Update the template details"
                    : "Create a new survey template"}
                </DialogDescription>
              </DialogHeader>
              <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                  <FormField
                    control={form.control}
                    name="name"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Template Name</FormLabel>
                        <FormControl>
                          <Input
                            placeholder="Safety Inspection Checklist"
                            {...field}
                            data-testid="input-template-name"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="description"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Description</FormLabel>
                        <FormControl>
                          <Textarea
                            placeholder="Comprehensive safety inspection for construction sites"
                            {...field}
                            value={field.value || ""}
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
                      onClick={() => {
                        setOpen(false);
                        setEditingTemplate(null);
                        form.reset();
                      }}
                      data-testid="button-cancel"
                    >
                      Cancel
                    </Button>
                    <Button
                      type="submit"
                      disabled={createMutation.isPending || updateMutation.isPending}
                      data-testid="button-submit"
                    >
                      {editingTemplate ? "Update" : "Create"}
                    </Button>
                  </DialogFooter>
                </form>
              </Form>
            </DialogContent>
          </Dialog>
        </div>

        {isLoading ? (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <Card key={i}>
                <CardHeader>
                  <Skeleton className="h-6 w-3/4" />
                  <Skeleton className="h-4 w-full mt-2" />
                </CardHeader>
                <CardContent>
                  <Skeleton className="h-10 w-full" />
                </CardContent>
              </Card>
            ))}
          </div>
        ) : templates && templates.length === 0 ? (
          <Card className="p-12 text-center">
            <ClipboardList className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
            <h3 className="text-lg font-semibold mb-2">No templates yet</h3>
            <p className="text-muted-foreground mb-4">
              Create your first survey template to get started
            </p>
            <Button onClick={handleNew}>
              <Plus className="h-4 w-4 mr-2" />
              Create Template
            </Button>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {templates?.map((template) => (
              <Card key={template.id} className="hover-elevate">
                <CardHeader>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <CardTitle className="text-lg truncate" data-testid={`text-template-name-${template.id}`}>
                        <ClipboardList className="h-5 w-5 inline mr-2 text-primary" />
                        {template.name}
                      </CardTitle>
                      {template.description && (
                        <CardDescription className="mt-2">
                          {template.description}
                        </CardDescription>
                      )}
                    </div>
                    <div className="flex gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleEdit(template)}
                        className="h-8 w-8"
                        data-testid={`button-edit-${template.id}`}
                      >
                        <Edit className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setDeleteTemplate(template)}
                        className="h-8 w-8"
                        data-testid={`button-delete-${template.id}`}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  </div>
                </CardHeader>
                <CardContent>
                  <Button
                    onClick={() => handleBuildTemplate(template)}
                    className="w-full"
                    variant="outline"
                    data-testid={`button-build-${template.id}`}
                  >
                    <FileText className="h-4 w-4 mr-2" />
                    Build Structure
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        <AlertDialog
          open={!!deleteTemplate}
          onOpenChange={() => setDeleteTemplate(null)}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete Template</AlertDialogTitle>
              <AlertDialogDescription>
                Are you sure you want to delete {deleteTemplate?.name}? This will also
                delete all associated subjects, subsections, and texts. This action
                cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel data-testid="button-cancel-delete">
                Cancel
              </AlertDialogCancel>
              <AlertDialogAction
                onClick={() => deleteTemplate && deleteMutation.mutate(deleteTemplate.id)}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                data-testid="button-confirm-delete"
              >
                Delete
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        <TemplateBuilder
          open={builderOpen}
          onOpenChange={setBuilderOpen}
          template={buildingTemplate}
        />
      </div>
    </div>
  );
}

// Hierarchical Template Builder Component
function TemplateBuilder({
  open,
  onOpenChange,
  template,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  template: SurveyTemplate | null;
}) {
  const [subjectDialogOpen, setSubjectDialogOpen] = useState(false);
  const [editingSubject, setEditingSubject] = useState<TemplateSubject | null>(null);
  const { toast } = useToast();

  const { data: subjects, isLoading } = useQuery<TemplateSubject[]>({
    queryKey: ["/api/templates", template?.id, "subjects"],
    enabled: !!template?.id,
  });

  const subjectForm = useForm<InsertTemplateSubject>({
    resolver: zodResolver(insertTemplateSubjectSchema),
    defaultValues: {
      templateId: template?.id || "",
      name: "",
      order: 0,
    },
  });

  const createSubjectMutation = useMutation({
    mutationFn: (data: InsertTemplateSubject) =>
      apiRequest("POST", "/api/subjects", data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/templates", template?.id, "subjects"] });
      toast({ title: "Subject created successfully" });
      setSubjectDialogOpen(false);
      setEditingSubject(null);
      subjectForm.reset();
    },
  });

  const updateSubjectMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<InsertTemplateSubject> }) =>
      apiRequest("PATCH", `/api/subjects/${id}`, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/templates", template?.id, "subjects"] });
      toast({ title: "Subject updated successfully" });
      setSubjectDialogOpen(false);
      setEditingSubject(null);
      subjectForm.reset();
    },
  });

  const deleteSubjectMutation = useMutation({
    mutationFn: (id: string) => apiRequest("DELETE", `/api/subjects/${id}`, {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/templates", template?.id, "subjects"] });
      toast({ title: "Subject deleted successfully" });
    },
  });

  const onSubmitSubject = (data: InsertTemplateSubject) => {
    const order = subjects?.length || 0;
    if (editingSubject) {
      updateSubjectMutation.mutate({ id: editingSubject.id, data: { ...data, order: editingSubject.order } });
    } else {
      createSubjectMutation.mutate({ ...data, templateId: template!.id, order });
    }
  };

  const handleNewSubject = () => {
    setEditingSubject(null);
    subjectForm.reset({ templateId: template?.id || "", name: "", order: 0 });
    setSubjectDialogOpen(true);
  };

  if (!template) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-6xl max-h-[90vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle>Build Template Structure: {template.name}</DialogTitle>
          <DialogDescription>
            Create subjects → subsections → selectable texts with weights
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-auto pr-2">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold">Subjects</h3>
              <Button onClick={handleNewSubject} size="sm" data-testid="button-add-subject">
                <Plus className="h-4 w-4 mr-2" />
                Add Subject
              </Button>
            </div>

            {isLoading ? (
              <div className="space-y-2">
                {[1, 2].map((i) => (
                  <Skeleton key={i} className="h-16 w-full" />
                ))}
              </div>
            ) : subjects && subjects.length === 0 ? (
              <Card className="p-8 text-center border-dashed">
                <p className="text-muted-foreground">
                  No subjects yet. Click "Add Subject" to create one.
                </p>
              </Card>
            ) : (
              <Accordion type="multiple" className="space-y-2">
                {subjects?.map((subject) => (
                  <SubjectItem
                    key={subject.id}
                    subject={subject}
                    templateId={template.id}
                    onEdit={() => {
                      setEditingSubject(subject);
                      subjectForm.reset({
                        templateId: subject.templateId,
                        name: subject.name,
                        order: subject.order,
                      });
                      setSubjectDialogOpen(true);
                    }}
                    onDelete={() => deleteSubjectMutation.mutate(subject.id)}
                  />
                ))}
              </Accordion>
            )}
          </div>
        </div>

        <Dialog open={subjectDialogOpen} onOpenChange={setSubjectDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {editingSubject ? "Edit Subject" : "Add Subject"}
              </DialogTitle>
            </DialogHeader>
            <Form {...subjectForm}>
              <form onSubmit={subjectForm.handleSubmit(onSubmitSubject)} className="space-y-4">
                <FormField
                  control={subjectForm.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Subject Name</FormLabel>
                      <FormControl>
                        <Input placeholder="Safety Equipment" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <DialogFooter>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setSubjectDialogOpen(false)}
                  >
                    Cancel
                  </Button>
                  <Button type="submit">
                    {editingSubject ? "Update" : "Create"}
                  </Button>
                </DialogFooter>
              </form>
            </Form>
          </DialogContent>
        </Dialog>
      </DialogContent>
    </Dialog>
  );
}

// Subject Item with nested Subsections
function SubjectItem({
  subject,
  templateId,
  onEdit,
  onDelete,
}: {
  subject: TemplateSubject;
  templateId: string;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const [subsectionDialogOpen, setSubsectionDialogOpen] = useState(false);
  const [editingSubsection, setEditingSubsection] = useState<TemplateSubsection | null>(null);
  const [deleteSubsection, setDeleteSubsection] = useState<TemplateSubsection | null>(null);
  const { toast } = useToast();

  const { data: subsections } = useQuery<TemplateSubsection[]>({
    queryKey: ["/api/subjects", subject.id, "subsections"],
  });

  const subsectionForm = useForm<InsertTemplateSubsection>({
    resolver: zodResolver(insertTemplateSubsectionSchema),
    defaultValues: {
      subjectId: subject.id,
      name: "",
      status: "neutral",
      statusIcon: "Circle",
      weightPercentage: 0,
      order: 0,
    },
  });

  const createSubsectionMutation = useMutation({
    mutationFn: (data: InsertTemplateSubsection) =>
      apiRequest("POST", "/api/subsections", data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/subjects", subject.id, "subsections"] });
      toast({ title: "Subsection created successfully" });
      setSubsectionDialogOpen(false);
      setEditingSubsection(null);
      subsectionForm.reset();
    },
  });

  const updateSubsectionMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<InsertTemplateSubsection> }) =>
      apiRequest("PATCH", `/api/subsections/${id}`, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/subjects", subject.id, "subsections"] });
      toast({ title: "Subsection updated successfully" });
      setSubsectionDialogOpen(false);
      setEditingSubsection(null);
      subsectionForm.reset();
    },
  });

  const deleteSubsectionMutation = useMutation({
    mutationFn: (id: string) => apiRequest("DELETE", `/api/subsections/${id}`, {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/subjects", subject.id, "subsections"] });
      toast({ title: "Subsection deleted successfully" });
    },
  });

  const onSubmitSubsection = (data: InsertTemplateSubsection) => {
    const order = subsections?.length || 0;
    if (editingSubsection) {
      updateSubsectionMutation.mutate({ id: editingSubsection.id, data: { ...data, order: editingSubsection.order } });
    } else {
      createSubsectionMutation.mutate({ ...data, subjectId: subject.id, order });
    }
  };

  const handleNewSubsection = () => {
    setEditingSubsection(null);
    subsectionForm.reset({ 
      subjectId: subject.id, 
      name: "", 
      status: "neutral",
      statusIcon: "Circle",
      weightPercentage: 0,
      order: 0 
    });
    setSubsectionDialogOpen(true);
  };

  return (
    <>
      <AccordionItem value={subject.id} className="border rounded-md">
        <div className="flex items-center gap-2 pr-4">
          <AccordionTrigger className="flex-1 px-4 hover:no-underline">
            <div className="flex items-center gap-3">
              <Badge variant="secondary">{subsections?.length || 0} subsections</Badge>
              <span className="font-semibold">{subject.name}</span>
            </div>
          </AccordionTrigger>
          <div className="flex gap-1">
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={onEdit}>
              <Edit className="h-4 w-4" />
            </Button>
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={onDelete}>
              <Trash2 className="h-4 w-4 text-destructive" />
            </Button>
          </div>
        </div>
        <AccordionContent className="px-4 pb-4">
          <div className="space-y-3 mt-2">
            <div className="flex justify-end">
              <Button size="sm" variant="outline" onClick={handleNewSubsection}>
                <Plus className="h-4 w-4 mr-2" />
                Add Subsection
              </Button>
            </div>
            {subsections && subsections.length > 0 ? (
              <div className="space-y-2">
                {subsections.map((subsection) => (
                  <SubsectionItem
                    key={subsection.id}
                    subsection={subsection}
                    onEdit={() => {
                      setEditingSubsection(subsection);
                      subsectionForm.reset({
                        subjectId: subsection.subjectId,
                        name: subsection.name,
                        status: subsection.status,
                        statusIcon: subsection.statusIcon,
                        weightPercentage: subsection.weightPercentage,
                        order: subsection.order,
                      });
                      setSubsectionDialogOpen(true);
                    }}
                    onDelete={() => setDeleteSubsection(subsection)}
                  />
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground text-center py-4">
                No subsections yet. Click "Add Subsection" to create one.
              </p>
            )}
          </div>
        </AccordionContent>
      </AccordionItem>

      <Dialog open={subsectionDialogOpen} onOpenChange={setSubsectionDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editingSubsection ? "Edit Subsection" : "Add Subsection"}
            </DialogTitle>
          </DialogHeader>
          <Form {...subsectionForm}>
            <form onSubmit={subsectionForm.handleSubmit(onSubmitSubsection)} className="space-y-4">
              <FormField
                control={subsectionForm.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Subsection Name</FormLabel>
                    <FormControl>
                      <Input placeholder="Hard Hats" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              
              <FormField
                control={subsectionForm.control}
                name="status"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Status Type</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value ?? undefined}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select status" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent modal={false}>
                        <SelectItem value="ok">OK (Adds to score)</SelectItem>
                        <SelectItem value="notok">Not OK (Subtracts from score)</SelectItem>
                        <SelectItem value="neutral">Neutral (No impact)</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={subsectionForm.control}
                name="statusIcon"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Status Icon</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value ?? undefined}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select icon" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent modal={false}>
                        <SelectItem value="CheckCircle">
                          <div className="flex items-center gap-2">
                            <CheckCircle className="h-4 w-4" />
                            <span>Check Circle</span>
                          </div>
                        </SelectItem>
                        <SelectItem value="XCircle">
                          <div className="flex items-center gap-2">
                            <XCircle className="h-4 w-4" />
                            <span>X Circle</span>
                          </div>
                        </SelectItem>
                        <SelectItem value="Circle">
                          <div className="flex items-center gap-2">
                            <Circle className="h-4 w-4" />
                            <span>Circle</span>
                          </div>
                        </SelectItem>
                        <SelectItem value="AlertCircle">
                          <div className="flex items-center gap-2">
                            <AlertCircle className="h-4 w-4" />
                            <span>Alert Circle</span>
                          </div>
                        </SelectItem>
                        <SelectItem value="CheckSquare">
                          <div className="flex items-center gap-2">
                            <CheckSquare className="h-4 w-4" />
                            <span>Check Square</span>
                          </div>
                        </SelectItem>
                        <SelectItem value="Star">
                          <div className="flex items-center gap-2">
                            <Star className="h-4 w-4" />
                            <span>Star</span>
                          </div>
                        </SelectItem>
                        <SelectItem value="Shield">
                          <div className="flex items-center gap-2">
                            <Shield className="h-4 w-4" />
                            <span>Shield</span>
                          </div>
                        </SelectItem>
                        <SelectItem value="Flag">
                          <div className="flex items-center gap-2">
                            <Flag className="h-4 w-4" />
                            <span>Flag</span>
                          </div>
                        </SelectItem>
                      </SelectContent>
                    </Select>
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
                    <Select 
                      onValueChange={(value) => field.onChange(parseInt(value))} 
                      value={field.value?.toString()}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select percentage" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent modal={false}>
                        {[0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 100].map((percent) => (
                          <SelectItem key={percent} value={percent.toString()}>
                            {percent}%
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <p className="text-xs text-muted-foreground mt-1">
                      The percentage of the overall score this subsection represents
                    </p>
                    <FormMessage />
                  </FormItem>
                )}
              />
              
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setSubsectionDialogOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit">
                  {editingSubsection ? "Update" : "Create"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteSubsection} onOpenChange={() => setDeleteSubsection(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Subsection</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete "{deleteSubsection?.name}"? This action cannot be undone and will also delete all associated texts.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (deleteSubsection) {
                  deleteSubsectionMutation.mutate(deleteSubsection.id);
                  setDeleteSubsection(null);
                }
              }}
              className="bg-destructive hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

// Subsection Item with nested Texts
function SubsectionItem({
  subsection,
  onEdit,
  onDelete,
}: {
  subsection: TemplateSubsection;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [textDialogOpen, setTextDialogOpen] = useState(false);
  const [editingText, setEditingText] = useState<TemplateText | null>(null);
  const { toast } = useToast();

  const { data: texts } = useQuery<TemplateText[]>({
    queryKey: ["/api/subsections", subsection.id, "texts"],
    enabled: expanded,
  });

  const textForm = useForm<InsertTemplateText>({
    resolver: zodResolver(insertTemplateTextSchema),
    defaultValues: {
      subsectionId: subsection.id,
      text: "",
      weight: "1",
      order: 0,
    },
  });

  const createTextMutation = useMutation({
    mutationFn: (data: InsertTemplateText) =>
      apiRequest("POST", "/api/texts", data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/subsections", subsection.id, "texts"] });
      toast({ title: "Text created successfully" });
      setTextDialogOpen(false);
      setEditingText(null);
      textForm.reset();
    },
  });

  const updateTextMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<InsertTemplateText> }) =>
      apiRequest("PATCH", `/api/texts/${id}`, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/subsections", subsection.id, "texts"] });
      toast({ title: "Text updated successfully" });
      setTextDialogOpen(false);
      setEditingText(null);
      textForm.reset();
    },
  });

  const deleteTextMutation = useMutation({
    mutationFn: (id: string) => apiRequest("DELETE", `/api/texts/${id}`, {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/subsections", subsection.id, "texts"] });
      toast({ title: "Text deleted successfully" });
    },
  });

  const onSubmitText = (data: InsertTemplateText) => {
    const order = texts?.length || 0;
    if (editingText) {
      updateTextMutation.mutate({ id: editingText.id, data: { ...data, order: editingText.order } });
    } else {
      createTextMutation.mutate({ ...data, subsectionId: subsection.id, order });
    }
  };

  const handleNewText = () => {
    setEditingText(null);
    textForm.reset({ subsectionId: subsection.id, text: "", weight: "1", order: 0 });
    setTextDialogOpen(true);
  };

  return (
    <>
      <Card className="bg-muted/30">
        <div className="flex items-center justify-between p-3">
          <div className="flex items-center gap-3 flex-1">
            <Button
              variant="ghost"
              size="icon"
              className="h-6 w-6"
              onClick={() => setExpanded(!expanded)}
            >
              {expanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
            </Button>
            <span className="font-medium">{subsection.name}</span>
            <Badge variant="outline" className="text-xs">
              {texts?.length || 0} texts
            </Badge>
          </div>
          <div className="flex gap-1">
            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={onEdit}>
              <Edit className="h-3 w-3" />
            </Button>
            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={onDelete}>
              <Trash2 className="h-3 w-3 text-destructive" />
            </Button>
          </div>
        </div>
        {expanded && (
          <div className="px-3 pb-3 space-y-2">
            <div className="flex justify-end">
              <Button size="sm" variant="outline" onClick={handleNewText}>
                <Plus className="h-3 w-3 mr-2" />
                Add Text
              </Button>
            </div>
            {texts && texts.length > 0 ? (
              <div className="space-y-1">
                {texts.map((text) => (
                  <div
                    key={text.id}
                    className="flex items-center justify-between p-2 rounded bg-background border gap-2"
                  >
                    <div className="flex items-center gap-2 flex-1 min-w-0">
                      <Weight className="h-3 w-3 text-muted-foreground flex-shrink-0" />
                      <span className="text-sm truncate">{text.text}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="secondary" className="text-xs">
                        Weight: {text.weight}
                      </Badge>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6"
                        onClick={() => {
                          setEditingText(text);
                          textForm.reset({
                            subsectionId: text.subsectionId,
                            text: text.text,
                            weight: text.weight,
                            order: text.order,
                          });
                          setTextDialogOpen(true);
                        }}
                      >
                        <Edit className="h-3 w-3" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6"
                        onClick={() => deleteTextMutation.mutate(text.id)}
                      >
                        <Trash2 className="h-3 w-3 text-destructive" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground text-center py-2">
                No texts yet. Click "Add Text" to create one.
              </p>
            )}
          </div>
        )}
      </Card>

      <Dialog open={textDialogOpen} onOpenChange={setTextDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editingText ? "Edit Text" : "Add Text"}
            </DialogTitle>
          </DialogHeader>
          <Form {...textForm}>
            <form onSubmit={textForm.handleSubmit(onSubmitText)} className="space-y-4">
              <FormField
                control={textForm.control}
                name="text"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Text</FormLabel>
                    <FormControl>
                      <Textarea
                        placeholder="All workers wearing properly fitted hard hats"
                        {...field}
                        rows={3}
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
                    <FormLabel>Weight (for scoring)</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        step="0.1"
                        placeholder="1"
                        {...field}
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
                  onClick={() => setTextDialogOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit">
                  {editingText ? "Update" : "Create"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </>
  );
}
