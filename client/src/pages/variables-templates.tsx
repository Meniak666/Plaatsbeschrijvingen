import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/hooks/use-toast";
import { Plus, Trash2, Edit, X } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import type { CustomFieldTemplate, InsertCustomFieldTemplate } from "@shared/schema";

const templateFormSchema = z.object({
  name: z.string().min(1, "Name is required"),
  fields: z.array(z.object({
    name: z.string().min(1, "Field name required"),
    type: z.enum(["simple", "composite"]),
    subFields: z.array(z.string()).optional(),
  })).min(1, "At least one field is required"),
});

type FormData = z.infer<typeof templateFormSchema>;

export default function VariablesTemplatesPage() {
  const { toast } = useToast();
  const [selectedTemplate, setSelectedTemplate] = useState<CustomFieldTemplate | null>(null);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);

  const { data: templates = [], isLoading } = useQuery<CustomFieldTemplate[]>({
    queryKey: ["/api/custom-field-templates"],
  });

  const createTemplateMutation = useMutation({
    mutationFn: async (data: InsertCustomFieldTemplate) => {
      return await apiRequest("POST", "/api/custom-field-templates", data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/custom-field-templates"] });
      // Also invalidate report templates to refresh available variables
      queryClient.invalidateQueries({ queryKey: ["/api/report-templates"] });
      setCreateDialogOpen(false);
      createForm.reset();
      toast({ title: "Template created successfully" });
    },
    onError: (error: any) => {
      toast({ 
        title: "Failed to create template", 
        description: error.message,
        variant: "destructive"
      });
    },
  });

  const updateTemplateMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: Partial<InsertCustomFieldTemplate> }) => {
      return await apiRequest("PATCH", `/api/custom-field-templates/${id}`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/custom-field-templates"] });
      // Also invalidate report templates to refresh available variables
      queryClient.invalidateQueries({ queryKey: ["/api/report-templates"] });
      setEditDialogOpen(false);
      setSelectedTemplate(null);
      toast({ title: "Template updated successfully" });
    },
    onError: (error: any) => {
      toast({ 
        title: "Failed to update template", 
        description: error.message,
        variant: "destructive"
      });
    },
  });

  const deleteTemplateMutation = useMutation({
    mutationFn: async (id: string) => {
      return await apiRequest("DELETE", `/api/custom-field-templates/${id}`, {});
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/custom-field-templates"] });
      // Also invalidate report templates to refresh available variables
      queryClient.invalidateQueries({ queryKey: ["/api/report-templates"] });
      setSelectedTemplate(null);
      toast({ title: "Template deleted successfully" });
    },
    onError: (error: any) => {
      toast({ 
        title: "Failed to delete template", 
        description: error.message,
        variant: "destructive"
      });
    },
  });

  const createForm = useForm<FormData>({
    resolver: zodResolver(templateFormSchema),
    defaultValues: { name: "", fields: [{ name: "", type: "simple", subFields: [] }] },
  });

  const editForm = useForm<FormData>({
    resolver: zodResolver(templateFormSchema),
    defaultValues: { name: "", fields: [{ name: "", type: "simple", subFields: [] }] },
  });

  const onCreateTemplate = (data: FormData) => {
    const userId = localStorage.getItem('userId') || 'unknown-user';
    createTemplateMutation.mutate({
      name: data.name,
      fieldNames: data.fields as any,
      userId: userId,
    });
  };

  const onUpdateTemplate = (data: FormData) => {
    if (selectedTemplate) {
      updateTemplateMutation.mutate({
        id: selectedTemplate.id,
        data: {
          name: data.name,
          fieldNames: data.fields as any,
          userId: selectedTemplate.userId,
        },
      });
    }
  };

  if (isLoading) {
    return <div className="flex items-center justify-center h-full" data-testid="text-loading">Loading templates...</div>;
  }

  const getFieldCount = (template: CustomFieldTemplate) => {
    if (Array.isArray(template.fieldNames)) {
      return template.fieldNames.length;
    }
    return 0;
  };

  const renderFieldDisplay = (field: any) => {
    if (typeof field === 'string') {
      return field;
    }
    if (field && field.name) {
      if (field.type === 'composite' && field.subFields && Array.isArray(field.subFields)) {
        return `${field.name} (${field.subFields.join(', ')})`;
      }
      return field.name;
    }
    return 'Unknown field';
  };

  return (
    <div className="flex h-full">
      <div className="w-80 border-r p-6 overflow-auto">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-semibold" data-testid="text-templates-title">Variables Templates</h2>
          <Button 
            size="sm" 
            onClick={() => setCreateDialogOpen(true)}
            data-testid="button-create-template"
          >
            <Plus className="h-4 w-4" />
          </Button>
        </div>

        <div className="space-y-2">
          {templates.map((template) => (
            <Card
              key={template.id}
              className={`cursor-pointer hover-elevate ${selectedTemplate?.id === template.id ? "bg-accent" : ""}`}
              onClick={() => setSelectedTemplate(template)}
              data-testid={`card-template-${template.id}`}
            >
              <CardHeader className="p-4">
                <CardTitle className="text-sm" data-testid={`text-template-name-${template.id}`}>{template.name}</CardTitle>
                <CardDescription className="text-xs" data-testid={`text-template-count-${template.id}`}>
                  {getFieldCount(template)} fields
                </CardDescription>
              </CardHeader>
            </Card>
          ))}
        </div>
      </div>

      <div className="flex-1 p-6 overflow-auto">
        {selectedTemplate ? (
          <div>
            <div className="flex items-center justify-between mb-6">
              <div>
                <h1 className="text-2xl font-bold" data-testid="text-selected-template-name">{selectedTemplate.name}</h1>
              </div>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  onClick={() => {
                    const fields = Array.isArray(selectedTemplate.fieldNames)
                      ? selectedTemplate.fieldNames.map((f: any) => typeof f === 'string' ? { name: f, type: "simple" as const } : f)
                      : [];
                    editForm.reset({
                      name: selectedTemplate.name,
                      fields: fields.length > 0 ? fields : [{ name: "", type: "simple", subFields: [] }],
                    });
                    setEditDialogOpen(true);
                  }}
                  data-testid="button-edit-template"
                >
                  <Edit className="h-4 w-4 mr-2" />
                  Edit
                </Button>
                <Button
                  variant="destructive"
                  onClick={() => {
                    if (confirm("Are you sure you want to delete this template?")) {
                      deleteTemplateMutation.mutate(selectedTemplate.id);
                    }
                  }}
                  data-testid="button-delete-template"
                >
                  <Trash2 className="h-4 w-4 mr-2" />
                  Delete
                </Button>
              </div>
            </div>

            <Card>
              <CardHeader>
                <CardTitle data-testid="text-fields-title">Fields</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {Array.isArray(selectedTemplate.fieldNames) && selectedTemplate.fieldNames.length > 0 ? (
                    selectedTemplate.fieldNames.map((field, idx) => (
                      <div
                        key={idx}
                        className="p-2 bg-muted rounded text-sm font-mono"
                        data-testid={`text-field-${idx}`}
                      >
                        {renderFieldDisplay(field)}
                      </div>
                    ))
                  ) : (
                    <p className="text-muted-foreground text-sm">No fields defined</p>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        ) : (
          <div className="flex items-center justify-center h-full">
            <p className="text-muted-foreground">Select a template to view details</p>
          </div>
        )}
      </div>

      {/* Create Template Dialog */}
      <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
        <DialogContent className="max-w-2xl max-h-screen overflow-auto">
          <DialogHeader>
            <DialogTitle>Create Variables Template</DialogTitle>
            <DialogDescription>
              Create a new template with simple or composite fields
            </DialogDescription>
          </DialogHeader>
          <Form {...createForm}>
            <form onSubmit={createForm.handleSubmit(onCreateTemplate)} className="space-y-4">
              <FormField
                control={createForm.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Template Name *</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g., Site Details" {...field} data-testid="input-template-name" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="space-y-3">
                <FormLabel>Fields *</FormLabel>
                {(createForm.watch("fields") || []).map((field, idx) => (
                  <div key={idx} className="border rounded-md p-4 space-y-2">
                    <div className="flex gap-2">
                      <FormField
                        control={createForm.control}
                        name={`fields.${idx}.name`}
                        render={({ field }) => (
                          <FormItem className="flex-1">
                            <FormControl>
                              <Input placeholder="Field name" {...field} data-testid={`input-field-name-${idx}`} />
                            </FormControl>
                          </FormItem>
                        )}
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          const fields = createForm.getValues("fields");
                          createForm.setValue("fields", fields.filter((_, i) => i !== idx));
                        }}
                        data-testid={`button-remove-field-${idx}`}
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>

                    <FormField
                      control={createForm.control}
                      name={`fields.${idx}.type`}
                      render={({ field }) => (
                        <FormItem className="flex items-center gap-2">
                          <FormControl>
                            <Checkbox
                              checked={field.value === "composite"}
                              onCheckedChange={(checked) => {
                                field.onChange(checked ? "composite" : "simple");
                                if (!checked) {
                                  createForm.setValue(`fields.${idx}.subFields`, []);
                                }
                              }}
                              data-testid={`checkbox-composite-${idx}`}
                            />
                          </FormControl>
                          <FormLabel className="!mt-0">Composite field (with sub-fields)</FormLabel>
                        </FormItem>
                      )}
                    />

                    {createForm.watch(`fields.${idx}.type`) === "composite" && (
                      <div className="space-y-2 border rounded p-3 bg-muted/30">
                        <label className="text-sm font-medium">Sub-fields:</label>
                        {(() => {
                          const subFields = createForm.getValues(`fields.${idx}.subFields`) || [];
                          return (
                            <>
                              {subFields.map((subField: string, subIdx: number) => (
                                <div key={`${idx}-${subIdx}`} className="flex gap-2 items-center">
                                  <Input
                                    value={subField}
                                    onChange={(e) => {
                                      const updated = [...subFields];
                                      updated[subIdx] = e.target.value;
                                      createForm.setValue(`fields.${idx}.subFields`, updated);
                                    }}
                                    placeholder="e.g. Straat en nummer"
                                    data-testid={`input-subfield-${idx}-${subIdx}`}
                                  />
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => {
                                      const updated = subFields.filter((_: string, i: number) => i !== subIdx);
                                      createForm.setValue(`fields.${idx}.subFields`, updated);
                                    }}
                                    data-testid={`button-remove-subfield-${idx}-${subIdx}`}
                                  >
                                    <X className="h-4 w-4" />
                                  </Button>
                                </div>
                              ))}
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                  const updated = [...(subFields || []), ""];
                                  createForm.setValue(`fields.${idx}.subFields`, updated);
                                }}
                                data-testid={`button-add-subfield-${idx}`}
                              >
                                <Plus className="h-4 w-4 mr-2" />
                                Add Sub-field
                              </Button>
                            </>
                          );
                        })()}
                      </div>
                    )}
                  </div>
                ))}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    const fields = createForm.getValues("fields");
                    createForm.setValue("fields", [...fields, { name: "", type: "simple", subFields: [] }]);
                  }}
                  data-testid="button-add-field"
                >
                  <Plus className="h-4 w-4 mr-2" />
                  Add Field
                </Button>
              </div>

              <DialogFooter>
                <Button type="submit" disabled={createTemplateMutation.isPending} data-testid="button-save-template">
                  {createTemplateMutation.isPending ? "Creating..." : "Create"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* Edit Template Dialog */}
      <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
        <DialogContent className="max-w-2xl max-h-screen overflow-auto">
          <DialogHeader>
            <DialogTitle>Edit Variables Template</DialogTitle>
            <DialogDescription>
              Update the template name and field definitions
            </DialogDescription>
          </DialogHeader>
          <Form {...editForm}>
            <form onSubmit={editForm.handleSubmit(onUpdateTemplate)} className="space-y-4">
              <FormField
                control={editForm.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Template Name *</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g., Site Details" {...field} data-testid="input-edit-template-name" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="space-y-3">
                <FormLabel>Fields *</FormLabel>
                {(editForm.watch("fields") || []).map((field, idx) => (
                  <div key={idx} className="border rounded-md p-4 space-y-2">
                    <div className="flex gap-2">
                      <FormField
                        control={editForm.control}
                        name={`fields.${idx}.name`}
                        render={({ field }) => (
                          <FormItem className="flex-1">
                            <FormControl>
                              <Input placeholder="Field name" {...field} data-testid={`input-edit-field-name-${idx}`} />
                            </FormControl>
                          </FormItem>
                        )}
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          const fields = editForm.getValues("fields");
                          editForm.setValue("fields", fields.filter((_, i) => i !== idx));
                        }}
                        data-testid={`button-remove-edit-field-${idx}`}
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>

                    <FormField
                      control={editForm.control}
                      name={`fields.${idx}.type`}
                      render={({ field }) => (
                        <FormItem className="flex items-center gap-2">
                          <FormControl>
                            <Checkbox
                              checked={field.value === "composite"}
                              onCheckedChange={(checked) => {
                                field.onChange(checked ? "composite" : "simple");
                                if (!checked) {
                                  editForm.setValue(`fields.${idx}.subFields`, []);
                                }
                              }}
                              data-testid={`checkbox-edit-composite-${idx}`}
                            />
                          </FormControl>
                          <FormLabel className="!mt-0">Composite field (with sub-fields)</FormLabel>
                        </FormItem>
                      )}
                    />

                    {editForm.watch(`fields.${idx}.type`) === "composite" && (
                      <div className="space-y-2 border rounded p-3 bg-muted/30">
                        <label className="text-sm font-medium">Sub-fields:</label>
                        {(() => {
                          const subFields = editForm.getValues(`fields.${idx}.subFields`) || [];
                          return (
                            <>
                              {subFields.map((subField: string, subIdx: number) => (
                                <div key={`${idx}-${subIdx}`} className="flex gap-2 items-center">
                                  <Input
                                    value={subField}
                                    onChange={(e) => {
                                      const updated = [...subFields];
                                      updated[subIdx] = e.target.value;
                                      editForm.setValue(`fields.${idx}.subFields`, updated);
                                    }}
                                    placeholder="e.g. Straat en nummer"
                                    data-testid={`input-edit-subfield-${idx}-${subIdx}`}
                                  />
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => {
                                      const updated = subFields.filter((_: string, i: number) => i !== subIdx);
                                      editForm.setValue(`fields.${idx}.subFields`, updated);
                                    }}
                                    data-testid={`button-remove-edit-subfield-${idx}-${subIdx}`}
                                  >
                                    <X className="h-4 w-4" />
                                  </Button>
                                </div>
                              ))}
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                  const updated = [...(subFields || []), ""];
                                  editForm.setValue(`fields.${idx}.subFields`, updated);
                                }}
                                data-testid={`button-add-edit-subfield-${idx}`}
                              >
                                <Plus className="h-4 w-4 mr-2" />
                                Add Sub-field
                              </Button>
                            </>
                          );
                        })()}
                      </div>
                    )}
                  </div>
                ))}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    const fields = editForm.getValues("fields");
                    editForm.setValue("fields", [...fields, { name: "", type: "simple", subFields: [] }]);
                  }}
                  data-testid="button-edit-add-field"
                >
                  <Plus className="h-4 w-4 mr-2" />
                  Add Field
                </Button>
              </div>

              <DialogFooter>
                <Button type="submit" disabled={updateTemplateMutation.isPending} data-testid="button-save-edit-template">
                  {updateTemplateMutation.isPending ? "Saving..." : "Save"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
