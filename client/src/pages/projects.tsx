import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Plus, Edit, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { RichTextEditor } from "@/components/rich-text-editor";
import { insertProjectSchema, type InsertProject, type User, type CustomFieldTemplate } from "@shared/schema";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Skeleton } from "@/components/ui/skeleton";

type Project = {
  id: string;
  name: string;
  assignedExpertId: string | null;
  customFieldTemplateId: string | null;
  customFields: Record<string, any> | null;
  createdAt: Date;
  assignedExpert?: User;
};

export default function Projects() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [deleteProject, setDeleteProject] = useState<Project | null>(null);
  const { toast } = useToast();

  const { data: projectsResponse, isLoading } = useQuery<{ data: Project[], total: number, page: number, limit: number, totalPages: number }>({
    queryKey: ["/api/projects"],
  });

  const projects = projectsResponse?.data;

  const { data: users } = useQuery<User[]>({
    queryKey: ["/api/users"],
  });

  const { data: customFieldTemplates } = useQuery<CustomFieldTemplate[]>({
    queryKey: ["/api/custom-field-templates"],
  });

  const form = useForm<InsertProject>({
    resolver: zodResolver(insertProjectSchema),
    defaultValues: {
      name: "",
      assignedExpertId: undefined,
      customFields: {},
    },
  });

  const createMutation = useMutation({
    mutationFn: (data: InsertProject) => apiRequest("POST", "/api/projects", data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/projects"] });
      queryClient.invalidateQueries({ queryKey: ["/api/stats"] });
      toast({ title: t("projects.projectCreated") });
      setOpen(false);
      setEditingProject(null);
      form.reset();
    },
    onError: (error: any) => {
      toast({ 
        title: t("errors.failedToSave"), 
        description: error.message || t("errors.general"),
        variant: "destructive"
      });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<InsertProject> }) =>
      apiRequest("PATCH", `/api/projects/${id}`, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/projects"] });
      toast({ title: t("projects.projectUpdated") });
      setOpen(false);
      setEditingProject(null);
      form.reset();
    },
    onError: (error: any) => {
      toast({ 
        title: t("errors.failedToSave"), 
        description: error.message || t("errors.general"),
        variant: "destructive"
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiRequest("DELETE", `/api/projects/${id}`, {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/projects"] });
      queryClient.invalidateQueries({ queryKey: ["/api/stats"] });
      toast({ title: t("projects.projectDeleted") });
      setDeleteProject(null);
    },
    onError: (error: any) => {
      toast({ 
        title: t("errors.failedToDelete"), 
        description: error.message || t("errors.general"),
        variant: "destructive"
      });
    },
  });

  const onSubmit = (data: InsertProject) => {
    if (editingProject) {
      updateMutation.mutate({ id: editingProject.id, data });
    } else {
      createMutation.mutate(data);
    }
  };

  const handleEdit = (project: Project) => {
    setEditingProject(project);
    form.reset({
      name: project.name,
      assignedExpertId: project.assignedExpertId || undefined,
      customFieldTemplateId: project.customFieldTemplateId || undefined,
      customFields: project.customFields || {},
    });
    // Repopulate fields from template if it exists
    if (project.customFieldTemplateId) {
      setTimeout(() => handleTemplateChange(project.customFieldTemplateId!), 0);
    }
    setOpen(true);
  };

  const handleNew = () => {
    setEditingProject(null);
    form.reset({
      name: "",
      assignedExpertId: undefined,
      customFieldTemplateId: undefined,
      customFields: {},
    });
    setOpen(true);
  };

  const handleTemplateChange = (templateId: string) => {
    const selected = customFieldTemplates?.find(t => t.id === templateId);
    if (!selected) return;
    
    // Ensure fieldNames is properly parsed (might be stored as JSON string)
    const fieldNames = typeof selected.fieldNames === 'string' 
      ? JSON.parse(selected.fieldNames) 
      : selected.fieldNames;
    
    if (Array.isArray(fieldNames)) {
      const newFields: Record<string, any> = {};
      fieldNames.forEach((field: any) => {
        // Handle both old string format and new object format
        if (typeof field === 'string') {
          newFields[field] = "";
        } else if (field && field.name && typeof field === 'object') {
          if (field.type === 'composite' && Array.isArray(field.subFields) && field.subFields.length > 0) {
            // Create nested object for composite fields
            const subObj: Record<string, any> = {};
            field.subFields.forEach((subField: string) => {
              if (typeof subField === 'string' && subField.trim()) {
                subObj[subField.trim()] = "";
              }
            });
            newFields[field.name] = subObj;
          } else {
            newFields[field.name] = "";
          }
        }
      });
      form.setValue("customFieldTemplateId", templateId);
      form.setValue("customFields", newFields);
    }
  };

  return (
    <div className="flex-1 overflow-auto">
      <div className="max-w-7xl mx-auto p-6 space-y-6">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">{t("projects.title")}</h1>
            <p className="text-muted-foreground mt-1">
              {t("projects.description")}
            </p>
          </div>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button onClick={handleNew} data-testid="button-add-project">
                <Plus className="h-4 w-4 mr-2" />
                {t("projects.addProject")}
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl">
              <DialogHeader>
                <DialogTitle data-testid="text-dialog-title">
                  {editingProject ? t("projects.editProject") : t("projects.newProject")}
                </DialogTitle>
                <DialogDescription>
                  {editingProject
                    ? t("projects.updateDesc")
                    : t("projects.createDesc")}
                </DialogDescription>
              </DialogHeader>
              <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                  <FormField
                    control={form.control}
                    name="name"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t("projects.projectName")} *</FormLabel>
                        <FormControl>
                          <Input placeholder="My Project" {...field} data-testid="input-project-name" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="assignedExpertId"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Assigned Expert</FormLabel>
                        <Select 
                          onValueChange={(value) => field.onChange(value === "none" ? undefined : value)} 
                          value={field.value || "none"}
                        >
                          <FormControl>
                            <SelectTrigger data-testid="select-project-expert">
                              <SelectValue placeholder="Select expert (optional)" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="none" data-testid="option-expert-none">
                              None
                            </SelectItem>
                            {users?.map((user) => (
                              <SelectItem key={user.id} value={user.id} data-testid={`option-expert-${user.id}`}>
                                {user.name} ({user.email})
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <p className="text-sm text-muted-foreground mt-1">
                          Assign an expert whose signature will be used in PDF reports {'{{expert.signature}}'}
                        </p>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="customFieldTemplateId"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Variables Templates</FormLabel>
                        <Select 
                          onValueChange={(value) => {
                            if (value === "none") {
                              field.onChange(undefined);
                            } else {
                              handleTemplateChange(value);
                            }
                          }}
                          value={field.value || "none"}
                        >
                          <FormControl>
                            <SelectTrigger data-testid="select-project-template">
                              <SelectValue placeholder="Select a template (optional)" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="none" data-testid="option-template-none">
                              None
                            </SelectItem>
                            {customFieldTemplates?.map((template) => (
                              <SelectItem key={template.id} value={template.id} data-testid={`option-template-${template.id}`}>
                                {template.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <p className="text-sm text-muted-foreground mt-1">
                          Select a variables template to automatically populate field names
                        </p>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="customFields"
                    render={({ field }) => {
                      const fieldsObj = field.value && typeof field.value === 'object' && !Array.isArray(field.value) 
                        ? (field.value as Record<string, any>) 
                        : {};
                      const fieldKeys = Object.keys(fieldsObj);
                      
                      return (
                        <FormItem>
                          <FormLabel>Variables</FormLabel>
                          <FormControl>
                            <div className="space-y-3 border rounded-md p-4 bg-muted/30 max-h-96 overflow-y-auto">
                              {fieldKeys.length > 0 ? (
                                fieldKeys.map((key) => {
                                  const fieldValue = fieldsObj[key];
                                  const isComposite = fieldValue && typeof fieldValue === 'object' && !Array.isArray(fieldValue);
                                  
                                  if (isComposite) {
                                    // Composite field - render sub-fields
                                    return (
                                      <div key={key} className="border rounded-md p-3 bg-background space-y-2">
                                        <label className="text-sm font-semibold">{key}</label>
                                        <div className="pl-2 space-y-2">
                                          {Object.keys(fieldValue).map((subKey) => (
                                            <div key={`${key}.${subKey}`} className="flex gap-2 items-start">
                                              <label className="w-24 text-xs font-medium flex-shrink-0 pt-2">{subKey}</label>
                                              <RichTextEditor
                                                value={fieldValue[subKey] || ""}
                                                onChange={(value) => {
                                                  const newFields = { ...fieldsObj };
                                                  newFields[key] = { ...fieldValue, [subKey]: value };
                                                  field.onChange(newFields);
                                                }}
                                                placeholder="Enter value"
                                              />
                                            </div>
                                          ))}
                                        </div>
                                      </div>
                                    );
                                  } else {
                                    // Simple field
                                    return (
                                      <div key={key} className="flex gap-2 items-start">
                                        <label className="w-32 text-sm font-medium flex-shrink-0 pt-2">{key}</label>
                                        <RichTextEditor
                                          value={fieldValue || ""}
                                          onChange={(value) => {
                                            const newFields = { ...fieldsObj };
                                            newFields[key] = value;
                                            field.onChange(newFields);
                                          }}
                                          placeholder="Enter value (use **text** for bold)"
                                        />
                                      </div>
                                    );
                                  }
                                })
                              ) : (
                                <p className="text-xs text-muted-foreground">No fields yet. Select a template or add fields manually.</p>
                              )}
                            </div>
                          </FormControl>
                          <p className="text-xs text-muted-foreground mt-1">
                            Define custom variables to be used in PDF report templates. Use {'{{field.subfield}}'} for composite fields.
                          </p>
                          <FormMessage />
                        </FormItem>
                      );
                    }}
                  />

                  <DialogFooter>
                    <Button type="submit" disabled={createMutation.isPending || updateMutation.isPending} data-testid="button-save-project">
                      {createMutation.isPending || updateMutation.isPending ? "Saving..." : "Save Project"}
                    </Button>
                  </DialogFooter>
                </form>
              </Form>
            </DialogContent>
          </Dialog>
        </div>

        {isLoading ? (
          <div className="space-y-2">
            <Skeleton className="h-24" />
            <Skeleton className="h-24" />
            <Skeleton className="h-24" />
          </div>
        ) : projects?.length === 0 ? (
          <Card>
            <CardContent className="pt-6">
              <p className="text-muted-foreground text-center">{t("projects.noProjects")}</p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4">
            {projects?.map((project) => (
              <Card key={project.id} data-testid={`card-project-${project.id}`}>
                <CardContent className="pt-6">
                  <div className="flex items-center justify-between">
                    <div className="flex-1">
                      <h3 className="font-semibold text-lg" data-testid={`text-project-name-${project.id}`}>
                        {project.name}
                      </h3>
                      {project.assignedExpert && (
                        <p className="text-sm text-muted-foreground mt-1" data-testid={`text-expert-${project.id}`}>
                          Expert: {project.assignedExpert.name}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="icon"
                        onClick={() => handleEdit(project)}
                        data-testid={`button-edit-project-${project.id}`}
                      >
                        <Edit className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="outline"
                        size="icon"
                        onClick={() => setDeleteProject(project)}
                        data-testid={`button-delete-project-${project.id}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>

      <AlertDialog open={!!deleteProject} onOpenChange={() => setDeleteProject(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Project</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete "{deleteProject?.name}"? This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deleteProject && deleteMutation.mutate(deleteProject.id)}
              disabled={deleteMutation.isPending}
              data-testid="button-confirm-delete-project"
            >
              {deleteMutation.isPending ? "Deleting..." : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
