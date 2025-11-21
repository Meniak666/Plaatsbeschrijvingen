import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { Plus, Trash2, Edit } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import type { CustomFieldTemplate, InsertCustomFieldTemplate } from "@shared/schema";

const templateFormSchema = z.object({
  name: z.string().min(1, "Name is required"),
  fieldNames: z.string().min(1, "At least one field is required"),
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
    defaultValues: { name: "", fieldNames: "" },
  });

  const editForm = useForm<FormData>({
    resolver: zodResolver(templateFormSchema),
  });

  const onCreateTemplate = (data: FormData) => {
    const fieldNames = data.fieldNames
      .split("\n")
      .map(f => f.trim())
      .filter(f => f.length > 0);

    createTemplateMutation.mutate({
      name: data.name,
      fieldNames: fieldNames as any,
    });
  };

  const onUpdateTemplate = (data: FormData) => {
    if (selectedTemplate) {
      const fieldNames = data.fieldNames
        .split("\n")
        .map(f => f.trim())
        .filter(f => f.length > 0);

      updateTemplateMutation.mutate({
        id: selectedTemplate.id,
        data: {
          name: data.name,
          fieldNames: fieldNames as any,
        },
      });
    }
  };

  if (isLoading) {
    return <div className="flex items-center justify-center h-full" data-testid="text-loading">Loading templates...</div>;
  }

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
                  {Array.isArray(template.fieldNames) ? template.fieldNames.length : 0} fields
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
                    const fieldNamesText = Array.isArray(selectedTemplate.fieldNames)
                      ? selectedTemplate.fieldNames.join("\n")
                      : "";
                    editForm.reset({
                      name: selectedTemplate.name,
                      fieldNames: fieldNamesText,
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
                        {field}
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
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Variables Template</DialogTitle>
            <DialogDescription>
              Create a new template with custom field names that can be used in projects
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
              <FormField
                control={createForm.control}
                name="fieldNames"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Field Names *</FormLabel>
                    <FormControl>
                      <Textarea
                        placeholder="Enter one field name per line&#10;e.g.,&#10;Site Name&#10;Address&#10;Contact Person"
                        {...field}
                        data-testid="textarea-field-names"
                        className="font-mono text-sm"
                        rows={6}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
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
        <DialogContent>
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
              <FormField
                control={editForm.control}
                name="fieldNames"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Field Names *</FormLabel>
                    <FormControl>
                      <Textarea
                        placeholder="Enter one field name per line"
                        {...field}
                        data-testid="textarea-edit-field-names"
                        className="font-mono text-sm"
                        rows={6}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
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
