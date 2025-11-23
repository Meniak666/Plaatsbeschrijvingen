import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { Plus, FilePlus2, Edit, Trash2, Layers } from "lucide-react";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { 
  insertReportTemplateSchema, 
  type ReportTemplate, 
  type InsertReportTemplate,
  type CustomFieldTemplate,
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
import { useTranslation } from "react-i18next";

// Default variables available for location survey PDF templates
const DEFAULT_LOCATION_SURVEY_VARIABLES = [
  "client.name",
  "client.address",
  "client.email",
  "client.phone",
  "project.name",
  "project.number",
  "project.address",
  "project.description",
  "project.startDate",
  "project.endDate",
  "survey.name",
  "survey.date",
  "survey.conductedBy",
  "survey.notes",
  "expert.name",
  "expert.email",
  "expert.signature",
];

// Helper function to expand composite fields into their sub-paths
function expandCustomFieldVariables(fieldNames: any[]): string[] {
  if (!fieldNames) return [];
  
  // Handle JSON string format (from database)
  let parsedFieldNames = fieldNames;
  if (typeof fieldNames === 'string') {
    try {
      parsedFieldNames = JSON.parse(fieldNames);
    } catch {
      return [];
    }
  }
  
  if (!Array.isArray(parsedFieldNames)) return [];
  
  return parsedFieldNames.flatMap((f: any) => {
    if (typeof f === 'string') {
      return [`project.${f}`];
    } else if (f && typeof f === 'object' && f.name) {
      if (f.type === 'composite' && Array.isArray(f.subFields) && f.subFields.length > 0) {
        // For composite fields, return sub-field paths
        return f.subFields.map((subField: string) => `project.${f.name}.${subField}`);
      } else {
        // For simple fields, return main field path
        return [`project.${f.name}`];
      }
    }
    return [];
  });
}

export default function ReportTemplates() {
  const [, navigate] = useLocation();
  const [open, setOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<ReportTemplate | null>(null);
  const [deleteTemplate, setDeleteTemplate] = useState<ReportTemplate | null>(null);
  
  const { toast } = useToast();
  const { t } = useTranslation();

  const { data: templates, isLoading } = useQuery<ReportTemplate[]>({
    queryKey: ["/api/report-templates"],
  });

  const { data: customFieldTemplates } = useQuery<CustomFieldTemplate[]>({
    queryKey: ["/api/custom-field-templates"],
  });

  const form = useForm<InsertReportTemplate>({
    resolver: zodResolver(insertReportTemplateSchema),
    defaultValues: {
      name: "",
      description: "",
      defaultLocale: "en",
      allowedVariables: DEFAULT_LOCATION_SURVEY_VARIABLES.join(', ') as any,
    },
  });

  // Update allowed variables when custom field templates are loaded
  useEffect(() => {
    if (!open) return;
    
    const customFieldVars = customFieldTemplates && customFieldTemplates.length > 0
      ? customFieldTemplates.flatMap(template => expandCustomFieldVariables(template.fieldNames))
      : [];
    const allVars = [...DEFAULT_LOCATION_SURVEY_VARIABLES, ...customFieldVars];
    
    // Always update: for new templates show full list, for editing preserve existing but add missing
    if (!editingTemplate) {
      form.setValue("allowedVariables", allVars.join(', ') as any);
    } else {
      // For editing, merge existing with newly expanded custom fields
      const existingVars = form.getValues("allowedVariables");
      const existingArray = typeof existingVars === 'string'
        ? existingVars.split(',').map((v: string) => v.trim()).filter(Boolean)
        : [];
      // Add any new custom field variables that weren't already there
      const mergedVars = Array.from(new Set([...existingArray, ...customFieldVars]));
      form.setValue("allowedVariables", mergedVars.join(', ') as any);
    }
  }, [customFieldTemplates, open, editingTemplate, form]);

  const createMutation = useMutation({
    mutationFn: async (data: InsertReportTemplate): Promise<ReportTemplate> => {
      const response = await apiRequest("POST", "/api/report-templates", data);
      return response.json();
    },
    onSuccess: (newTemplate: ReportTemplate) => {
      queryClient.invalidateQueries({ queryKey: ["/api/report-templates"] });
      toast({ 
        title: t("reportTemplates.createdTitle"),
        description: t("reportTemplates.createdDescription")
      });
      setOpen(false);
      setEditingTemplate(null);
      form.reset();
      // Navigate to builder for new template
      navigate(`/report-templates/${newTemplate.id}/builder`);
    },
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: Partial<InsertReportTemplate> }): Promise<ReportTemplate> => {
      const response = await apiRequest("PATCH", `/api/report-templates/${id}`, data);
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/report-templates"] });
      toast({ 
        title: t("reportTemplates.updatedTitle"),
        description: t("reportTemplates.updatedDescription")
      });
      setOpen(false);
      setEditingTemplate(null);
      form.reset();
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string): Promise<void> => {
      await apiRequest("DELETE", `/api/report-templates/${id}`, {});
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/report-templates"] });
      toast({ 
        title: t("reportTemplates.deletedTitle"),
        description: t("reportTemplates.deletedDescription")
      });
      setDeleteTemplate(null);
    },
  });

  const onSubmit = (data: InsertReportTemplate) => {
    // Parse comma-separated variables into array
    const allowedVariables = typeof data.allowedVariables === 'string' 
      ? data.allowedVariables.split(',').map(v => v.trim()).filter(Boolean)
      : data.allowedVariables || [];

    const submitData = { ...data, allowedVariables };

    if (editingTemplate) {
      updateMutation.mutate({ id: editingTemplate.id, data: submitData });
    } else {
      createMutation.mutate(submitData);
    }
  };

  const handleEdit = (template: ReportTemplate) => {
    setEditingTemplate(template);
    const allowedVarsString = Array.isArray(template.allowedVariables) 
      ? template.allowedVariables.join(', ') 
      : '';
    form.reset({
      name: template.name,
      description: template.description || "",
      defaultLocale: template.defaultLocale || "en",
      allowedVariables: allowedVarsString as any,
    });
    setOpen(true);
  };

  const handleNew = () => {
    setEditingTemplate(null);
    const customFieldVars = customFieldTemplates && customFieldTemplates.length > 0
      ? customFieldTemplates.flatMap(template => expandCustomFieldVariables(template.fieldNames))
      : [];
    const allVars = [...DEFAULT_LOCATION_SURVEY_VARIABLES, ...customFieldVars];
    form.reset({
      name: "",
      description: "",
      defaultLocale: "en",
      allowedVariables: allVars.join(', ') as any,
    });
    setOpen(true);
  };

  const handleOpenBuilder = (templateId: string) => {
    navigate(`/report-templates/${templateId}/builder`);
  };

  return (
    <div className="flex-1 overflow-auto">
      <div className="max-w-7xl mx-auto p-6 space-y-6">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div>
            <h1 className="text-3xl font-bold tracking-tight" data-testid="text-page-title">
              {t("reportTemplates.title")}
            </h1>
            <p className="text-muted-foreground mt-1">
              {t("reportTemplates.subtitle")}
            </p>
          </div>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button onClick={handleNew} data-testid="button-add-template">
                <Plus className="h-4 w-4 mr-2" />
                {t("reportTemplates.addTemplate")}
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl">
              <DialogHeader>
                <DialogTitle>
                  {editingTemplate ? t("reportTemplates.editTemplate") : t("reportTemplates.createTemplate")}
                </DialogTitle>
                <DialogDescription>
                  {t("reportTemplates.subtitle")}
                </DialogDescription>
              </DialogHeader>
              <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                  <FormField
                    control={form.control}
                    name="name"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t("reportTemplates.name")}</FormLabel>
                        <FormControl>
                          <Input 
                            {...field} 
                            placeholder={t("reportTemplates.nameDesc")}
                            data-testid="input-name"
                          />
                        </FormControl>
                        <FormDescription>
                          {t("reportTemplates.nameDesc")}
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="description"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t("reportTemplates.description")}</FormLabel>
                        <FormControl>
                          <Textarea
                            {...field}
                            value={field.value || ""}
                            placeholder={t("reportTemplates.descriptionDesc")}
                            data-testid="input-description"
                            rows={3}
                          />
                        </FormControl>
                        <FormDescription>
                          {t("reportTemplates.descriptionDesc")}
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="defaultLocale"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t("reportTemplates.language")}</FormLabel>
                        <Select 
                          onValueChange={field.onChange} 
                          value={field.value || "en"}
                          data-testid="select-language"
                        >
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder={t("reportTemplates.languageDesc")} />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="en">English</SelectItem>
                            <SelectItem value="fr">Français</SelectItem>
                            <SelectItem value="nl">Nederlands</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormDescription>
                          {t("reportTemplates.languageDesc")}
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="allowedVariables"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t("reportTemplates.allowedVariables")}</FormLabel>
                        <FormControl>
                          <Textarea 
                            value={typeof field.value === 'string' ? field.value : (Array.isArray(field.value) ? field.value.join(', ') : "")}
                            onChange={(e) => field.onChange(e.target.value)}
                            placeholder="client.name, project.address, survey.date, etc."
                            data-testid="input-variables"
                            rows={3}
                          />
                        </FormControl>
                        <FormDescription className="space-y-1">
                          <p>Comma-separated list of variables available in text blocks.</p>
                          <p className="text-xs">
                            <strong>Note:</strong> Add custom project fields (e.g., siteId) to your variables list as <code className="bg-muted px-1 rounded">project.fieldName</code> to use them in PDFs.
                          </p>
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <DialogFooter>
                    <Button type="button" variant="outline" onClick={() => setOpen(false)} data-testid="button-cancel">
                      {t("common.cancel")}
                    </Button>
                    <Button 
                      type="submit" 
                      disabled={createMutation.isPending || updateMutation.isPending}
                      data-testid="button-submit"
                    >
                      {editingTemplate ? t("common.update") : t("common.create")}
                    </Button>
                  </DialogFooter>
                </form>
              </Form>
            </DialogContent>
          </Dialog>
        </div>

        {isLoading ? (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {[...Array(3)].map((_, i) => (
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
        ) : templates && templates.length > 0 ? (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {templates.map((template) => (
              <Card key={template.id} className="hover-elevate" data-testid={`card-template-${template.id}`}>
                <CardHeader className="gap-1 space-y-0 pb-2">
                  <div className="flex items-start justify-between gap-2">
                    <CardTitle className="text-base font-medium flex items-center gap-2">
                      <FilePlus2 className="h-4 w-4 text-primary" />
                      {template.name}
                    </CardTitle>
                    <div className="flex gap-1">
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => handleEdit(template)}
                        data-testid={`button-edit-${template.id}`}
                      >
                        <Edit className="h-4 w-4" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => setDeleteTemplate(template)}
                        data-testid={`button-delete-${template.id}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                  {template.description && (
                    <CardDescription className="text-sm line-clamp-2">
                      {template.description}
                    </CardDescription>
                  )}
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex items-center gap-2 text-sm">
                    <Badge variant="outline">
                      {(template.defaultLocale || 'en').toUpperCase()}
                    </Badge>
                    {(() => {
                      const vars = Array.isArray(template.allowedVariables)
                        ? template.allowedVariables
                        : typeof template.allowedVariables === 'string'
                        ? template.allowedVariables.split(',').map((v: string) => v.trim()).filter(Boolean)
                        : [];
                      const customFieldVars = customFieldTemplates
                        ? customFieldTemplates.flatMap(t => expandCustomFieldVariables(t.fieldNames))
                        : [];
                      const allVars = Array.from(new Set([...vars, ...customFieldVars]));
                      return allVars.length > 0 && (
                        <span className="text-muted-foreground text-xs">
                          {allVars.length} {allVars.length === 1 ? 'variable' : 'variables'}
                        </span>
                      );
                    })()}
                  </div>
                  <Button 
                    className="w-full" 
                    onClick={() => handleOpenBuilder(template.id)}
                    data-testid={`button-builder-${template.id}`}
                  >
                    <Layers className="h-4 w-4 mr-2" />
                    {t("reportTemplates.viewBuilder")}
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-12">
              <FilePlus2 className="h-12 w-12 text-muted-foreground mb-4" />
              <h3 className="text-lg font-semibold mb-2">{t("reportTemplates.noTemplates")}</h3>
              <p className="text-muted-foreground text-center mb-4">
                {t("reportTemplates.noTemplatesDesc")}
              </p>
              <Button onClick={handleNew} data-testid="button-create-first">
                <Plus className="h-4 w-4 mr-2" />
                {t("reportTemplates.addTemplate")}
              </Button>
            </CardContent>
          </Card>
        )}

        {/* Delete Confirmation Dialog */}
        <AlertDialog open={!!deleteTemplate} onOpenChange={() => setDeleteTemplate(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{t("reportTemplates.deleteConfirmTitle")}</AlertDialogTitle>
              <AlertDialogDescription>
                {t("reportTemplates.deleteConfirmDescription")}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel data-testid="button-cancel-delete">
                {t("common.cancel")}
              </AlertDialogCancel>
              <AlertDialogAction
                onClick={() => deleteTemplate && deleteMutation.mutate(deleteTemplate.id)}
                data-testid="button-confirm-delete"
              >
                {t("common.delete")}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </div>
  );
}
