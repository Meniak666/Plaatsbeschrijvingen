import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Plus, ClipboardList, Edit, Trash2, GripVertical, Weight } from "lucide-react";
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
  FormDescription,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { 
  insertSurveyTemplateSchema, 
  insertTemplateCheckSchema,
  type SurveyTemplate, 
  type InsertSurveyTemplate,
  type TemplateCheck,
  type InsertTemplateCheck,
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
import { z } from "zod";

type TemplateWithChecks = SurveyTemplate & { checks?: TemplateCheck[] };

export default function SurveyTemplates() {
  const [open, setOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<SurveyTemplate | null>(null);
  const [deleteTemplate, setDeleteTemplate] = useState<SurveyTemplate | null>(null);
  const [builderOpen, setBuilderOpen] = useState(false);
  const [buildingTemplate, setBuildingTemplate] = useState<TemplateWithChecks | null>(null);
  const { toast } = useToast();

  const { data: templates, isLoading } = useQuery<TemplateWithChecks[]>({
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

  const handleBuild = (template: TemplateWithChecks) => {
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
              Create and manage customizable survey templates with weighted scoring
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
                            placeholder="Daily Safety Inspection"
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
                            placeholder="Describe the purpose of this survey template..."
                            {...field}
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
                      data-testid="button-save-template"
                    >
                      {createMutation.isPending || updateMutation.isPending
                        ? "Saving..."
                        : editingTemplate
                        ? "Update Template"
                        : "Create Template"}
                    </Button>
                  </DialogFooter>
                </form>
              </Form>
            </DialogContent>
          </Dialog>
        </div>

        {isLoading ? (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {[...Array(6)].map((_, i) => (
              <Card key={i}>
                <CardHeader>
                  <Skeleton className="h-6 w-3/4" />
                  <Skeleton className="h-4 w-full mt-2" />
                </CardHeader>
                <CardContent>
                  <Skeleton className="h-4 w-1/2" />
                </CardContent>
              </Card>
            ))}
          </div>
        ) : templates?.length === 0 ? (
          <Card className="p-12 text-center">
            <ClipboardList className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
            <h3 className="text-xl font-semibold mb-2">No templates yet</h3>
            <p className="text-muted-foreground mb-6">
              Create your first survey template with customizable checks
            </p>
            <Button onClick={handleNew}>
              <Plus className="h-4 w-4 mr-2" />
              New Template
            </Button>
          </Card>
        ) : (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {templates?.map((template) => (
              <Card key={template.id} className="hover-elevate" data-testid={`card-template-${template.id}`}>
                <CardHeader>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <CardTitle className="mb-2">{template.name}</CardTitle>
                      {template.description && (
                        <CardDescription className="line-clamp-2">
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
                <CardContent className="space-y-4">
                  <div className="flex items-center justify-between">
                    <Badge variant="secondary">
                      {template.checks?.length || 0} checks
                    </Badge>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleBuild(template)}
                      data-testid={`button-build-${template.id}`}
                    >
                      <Weight className="h-4 w-4 mr-2" />
                      Configure Checks
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        <TemplateBuilder
          open={builderOpen}
          onOpenChange={setBuilderOpen}
          template={buildingTemplate}
        />

        <AlertDialog
          open={!!deleteTemplate}
          onOpenChange={() => setDeleteTemplate(null)}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete Template</AlertDialogTitle>
              <AlertDialogDescription>
                Are you sure you want to delete {deleteTemplate?.name}? This action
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
      </div>
    </div>
  );
}

function TemplateBuilder({
  open,
  onOpenChange,
  template,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  template: TemplateWithChecks | null;
}) {
  const [checks, setChecks] = useState<Array<{ question: string; weight: string; order: number }>>([]);
  const { toast } = useToast();

  const { data: existingChecks } = useQuery<TemplateCheck[]>({
    queryKey: ["/api/templates", template?.id, "checks"],
    enabled: !!template?.id,
  });

  const saveChecksMutation = useMutation({
    mutationFn: (data: { templateId: string; checks: InsertTemplateCheck[] }) =>
      apiRequest("POST", `/api/templates/${data.templateId}/checks`, { checks: data.checks }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/templates"] });
      toast({ title: "Checks saved successfully" });
      onOpenChange(false);
    },
  });

  const handleAddCheck = () => {
    setChecks([...checks, { question: "", weight: "1", order: checks.length }]);
  };

  const handleRemoveCheck = (index: number) => {
    setChecks(checks.filter((_, i) => i !== index));
  };

  const handleSave = () => {
    if (!template) return;
    
    const validChecks = checks.filter(c => c.question.trim());
    if (validChecks.length === 0) {
      toast({ title: "Add at least one check", variant: "destructive" });
      return;
    }

    const checksData: InsertTemplateCheck[] = validChecks.map((check, index) => ({
      templateId: template.id,
      question: check.question,
      weight: check.weight,
      order: index,
    }));

    saveChecksMutation.mutate({ templateId: template.id, checks: checksData });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Configure Template Checks</DialogTitle>
          <DialogDescription>
            Add checks to {template?.name} and set their weights for scoring
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          {checks.map((check, index) => (
            <div key={index} className="flex gap-2 items-start">
              <GripVertical className="h-5 w-5 text-muted-foreground mt-2" />
              <div className="flex-1 space-y-2">
                <Input
                  placeholder="Safety check question..."
                  value={check.question}
                  onChange={(e) => {
                    const newChecks = [...checks];
                    newChecks[index].question = e.target.value;
                    setChecks(newChecks);
                  }}
                  data-testid={`input-check-question-${index}`}
                />
                <div className="flex items-center gap-2">
                  <Weight className="h-4 w-4 text-muted-foreground" />
                  <Input
                    type="number"
                    placeholder="1.0"
                    value={check.weight}
                    onChange={(e) => {
                      const newChecks = [...checks];
                      newChecks[index].weight = e.target.value;
                      setChecks(newChecks);
                    }}
                    className="w-24"
                    step="0.1"
                    min="0.1"
                    data-testid={`input-check-weight-${index}`}
                  />
                  <span className="text-sm text-muted-foreground">weight</span>
                </div>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => handleRemoveCheck(index)}
                data-testid={`button-remove-check-${index}`}
              >
                <Trash2 className="h-4 w-4 text-destructive" />
              </Button>
            </div>
          ))}
          <Button
            variant="outline"
            onClick={handleAddCheck}
            className="w-full"
            data-testid="button-add-check"
          >
            <Plus className="h-4 w-4 mr-2" />
            Add Check
          </Button>
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            data-testid="button-cancel-builder"
          >
            Cancel
          </Button>
          <Button
            onClick={handleSave}
            disabled={saveChecksMutation.isPending}
            data-testid="button-save-checks"
          >
            {saveChecksMutation.isPending ? "Saving..." : "Save Checks"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
