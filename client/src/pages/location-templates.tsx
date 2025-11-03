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
import { Plus, Trash2, Edit, GripVertical } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import type { 
  LocationTemplate, 
  LocationTemplateItem,
  InsertLocationTemplate,
  InsertLocationTemplateItem 
} from "@shared/schema";

const templateFormSchema = z.object({
  name: z.string().min(1, "Name is required"),
  description: z.string().optional(),
});

const templateItemFormSchema = z.object({
  title: z.string().min(1, "Location title is required"),
});

type TemplateWithItems = LocationTemplate & {
  items: LocationTemplateItem[];
};

export default function LocationTemplatesPage() {
  const { toast } = useToast();
  const [selectedTemplate, setSelectedTemplate] = useState<TemplateWithItems | null>(null);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [addItemDialogOpen, setAddItemDialogOpen] = useState(false);

  const { data: templates = [], isLoading } = useQuery<LocationTemplate[]>({
    queryKey: ["/api/location-templates"],
  });

  const { data: templateWithItems } = useQuery<TemplateWithItems>({
    queryKey: ["/api/location-templates", selectedTemplate?.id],
    enabled: !!selectedTemplate?.id,
  });

  const createTemplateMutation = useMutation({
    mutationFn: async (data: InsertLocationTemplate) => {
      return await apiRequest("POST", "/api/location-templates", data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/location-templates"] });
      setCreateDialogOpen(false);
      toast({ title: "Template created successfully" });
    },
  });

  const updateTemplateMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: Partial<InsertLocationTemplate> }) => {
      return await apiRequest("PUT", `/api/location-templates/${id}`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/location-templates"] });
      setEditDialogOpen(false);
      toast({ title: "Template updated successfully" });
    },
  });

  const deleteTemplateMutation = useMutation({
    mutationFn: async (id: string) => {
      return await apiRequest("DELETE", `/api/location-templates/${id}`, {});
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/location-templates"] });
      setSelectedTemplate(null);
      toast({ title: "Template deleted successfully" });
    },
  });

  const createItemMutation = useMutation({
    mutationFn: async (data: InsertLocationTemplateItem) => {
      return await apiRequest("POST", "/api/location-template-items", data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/location-templates", selectedTemplate?.id] });
      setAddItemDialogOpen(false);
      toast({ title: "Location added successfully" });
    },
  });

  const deleteItemMutation = useMutation({
    mutationFn: async (id: string) => {
      return await apiRequest("DELETE", `/api/location-template-items/${id}`, {});
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/location-templates", selectedTemplate?.id] });
      toast({ title: "Location removed successfully" });
    },
  });

  const createForm = useForm<z.infer<typeof templateFormSchema>>({
    resolver: zodResolver(templateFormSchema),
    defaultValues: { name: "", description: "" },
  });

  const editForm = useForm<z.infer<typeof templateFormSchema>>({
    resolver: zodResolver(templateFormSchema),
  });

  const itemForm = useForm<z.infer<typeof templateItemFormSchema>>({
    resolver: zodResolver(templateItemFormSchema),
    defaultValues: { title: "" },
  });

  const onCreateTemplate = (data: z.infer<typeof templateFormSchema>) => {
    createTemplateMutation.mutate(data);
  };

  const onUpdateTemplate = (data: z.infer<typeof templateFormSchema>) => {
    if (selectedTemplate) {
      updateTemplateMutation.mutate({ id: selectedTemplate.id, data });
    }
  };

  const onAddItem = (data: z.infer<typeof templateItemFormSchema>) => {
    if (selectedTemplate) {
      const order = templateWithItems?.items.length || 0;
      createItemMutation.mutate({
        templateId: selectedTemplate.id,
        title: data.title,
        order,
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
          <h2 className="text-lg font-semibold" data-testid="text-templates-title">Location Templates</h2>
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
              onClick={() => setSelectedTemplate(template as TemplateWithItems)}
              data-testid={`card-template-${template.id}`}
            >
              <CardHeader className="p-4">
                <CardTitle className="text-sm" data-testid={`text-template-name-${template.id}`}>{template.name}</CardTitle>
                {template.description && (
                  <CardDescription className="text-xs" data-testid={`text-template-description-${template.id}`}>
                    {template.description}
                  </CardDescription>
                )}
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
                {selectedTemplate.description && (
                  <p className="text-muted-foreground" data-testid="text-selected-template-description">
                    {selectedTemplate.description}
                  </p>
                )}
              </div>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  onClick={() => {
                    editForm.reset({
                      name: selectedTemplate.name,
                      description: selectedTemplate.description || "",
                    });
                    setEditDialogOpen(true);
                  }}
                  data-testid="button-edit-template"
                >
                  <Edit className="h-4 w-4 mr-2" />
                  Edit Template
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
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle data-testid="text-locations-title">Locations</CardTitle>
                    <CardDescription data-testid="text-locations-description">
                      Add location titles that will be used in surveys
                    </CardDescription>
                  </div>
                  <Button
                    onClick={() => {
                      itemForm.reset({ title: "" });
                      setAddItemDialogOpen(true);
                    }}
                    data-testid="button-add-location"
                  >
                    <Plus className="h-4 w-4 mr-2" />
                    Add Location
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                {templateWithItems?.items.length === 0 ? (
                  <p className="text-muted-foreground text-center py-8" data-testid="text-no-locations">
                    No locations added yet. Click "Add Location" to get started.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {templateWithItems?.items.map((item: LocationTemplateItem) => (
                      <div
                        key={item.id}
                        className="flex items-center gap-3 p-3 rounded-md border"
                        data-testid={`item-location-${item.id}`}
                      >
                        <GripVertical className="h-4 w-4 text-muted-foreground" />
                        <span className="flex-1" data-testid={`text-location-title-${item.id}`}>{item.title}</span>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => {
                            if (confirm(`Remove "${item.title}" from this template?`)) {
                              deleteItemMutation.mutate(item.id);
                            }
                          }}
                          data-testid={`button-delete-location-${item.id}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        ) : (
          <div className="flex items-center justify-center h-full text-muted-foreground" data-testid="text-select-template">
            Select a template to view details
          </div>
        )}
      </div>

      <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle data-testid="text-create-template-title">Create Location Template</DialogTitle>
            <DialogDescription data-testid="text-create-template-description">
              Create a reusable list of location titles for your surveys
            </DialogDescription>
          </DialogHeader>
          <Form {...createForm}>
            <form onSubmit={createForm.handleSubmit(onCreateTemplate)} className="space-y-4">
              <FormField
                control={createForm.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Template Name</FormLabel>
                    <FormControl>
                      <Input {...field} placeholder="e.g., Office Inspection" data-testid="input-template-name" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={createForm.control}
                name="description"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Description (optional)</FormLabel>
                    <FormControl>
                      <Textarea {...field} placeholder="What is this template for?" data-testid="input-template-description" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <DialogFooter>
                <Button type="submit" disabled={createTemplateMutation.isPending} data-testid="button-submit-create">
                  {createTemplateMutation.isPending ? "Creating..." : "Create Template"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle data-testid="text-edit-template-title">Edit Template</DialogTitle>
          </DialogHeader>
          <Form {...editForm}>
            <form onSubmit={editForm.handleSubmit(onUpdateTemplate)} className="space-y-4">
              <FormField
                control={editForm.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Template Name</FormLabel>
                    <FormControl>
                      <Input {...field} data-testid="input-edit-template-name" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={editForm.control}
                name="description"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Description</FormLabel>
                    <FormControl>
                      <Textarea {...field} data-testid="input-edit-template-description" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <DialogFooter>
                <Button type="submit" disabled={updateTemplateMutation.isPending} data-testid="button-submit-edit">
                  {updateTemplateMutation.isPending ? "Saving..." : "Save Changes"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      <Dialog open={addItemDialogOpen} onOpenChange={setAddItemDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle data-testid="text-add-location-title">Add Location</DialogTitle>
            <DialogDescription data-testid="text-add-location-description">
              Add a location title to this template
            </DialogDescription>
          </DialogHeader>
          <Form {...itemForm}>
            <form onSubmit={itemForm.handleSubmit(onAddItem)} className="space-y-4">
              <FormField
                control={itemForm.control}
                name="title"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Location Title</FormLabel>
                    <FormControl>
                      <Input {...field} placeholder="e.g., Main Entrance" data-testid="input-location-title" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <DialogFooter>
                <Button type="submit" disabled={createItemMutation.isPending} data-testid="button-submit-add-location">
                  {createItemMutation.isPending ? "Adding..." : "Add Location"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
