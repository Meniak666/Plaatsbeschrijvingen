import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { Plus, FileText, Edit, Trash2, Code, Image, Building2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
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
import { insertDocumentTemplateSchema, type DocumentTemplate, type InsertDocumentTemplate } from "@shared/schema";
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

export default function DocumentTemplates() {
  const [location] = useLocation();
  const [open, setOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<DocumentTemplate | null>(null);
  const [deleteTemplate, setDeleteTemplate] = useState<DocumentTemplate | null>(null);
  const [placeholderDialogOpen, setPlaceholderDialogOpen] = useState(false);
  const { toast } = useToast();

  // Determine template type based on route
  const isEmailTemplates = location === "/email-templates";
  const templateType = isEmailTemplates ? "email" : "document";
  const pageTitle = isEmailTemplates ? "Email Templates" : "Document Templates";
  const pageDescription = isEmailTemplates 
    ? "Create customizable email templates with placeholders for notifications and communications"
    : "Create customizable document templates with placeholders for reports and PDFs";

  const { data: allTemplates, isLoading } = useQuery<DocumentTemplate[]>({
    queryKey: ["/api/document-templates"],
  });

  // Filter templates based on route
  const templates = allTemplates?.filter(t => 
    isEmailTemplates ? t.type === "email" : t.type !== "email"
  );

  const form = useForm<InsertDocumentTemplate>({
    resolver: zodResolver(insertDocumentTemplateSchema),
    defaultValues: {
      name: "",
      type: isEmailTemplates ? "email" : "pdf",
      subject: "",
      content: "",
      placeholders: null,
      settings: null,
      isRequestable: false,
    },
  });

  const createMutation = useMutation({
    mutationFn: (data: InsertDocumentTemplate) =>
      apiRequest("POST", "/api/document-templates", data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/document-templates"] });
      toast({ title: "Document template created successfully" });
      setOpen(false);
      setEditingTemplate(null);
      form.reset();
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: InsertDocumentTemplate }) =>
      apiRequest("PATCH", `/api/document-templates/${id}`, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/document-templates"] });
      toast({ title: "Document template updated successfully" });
      setOpen(false);
      setEditingTemplate(null);
      form.reset();
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiRequest("DELETE", `/api/document-templates/${id}`, {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/document-templates"] });
      toast({ title: "Document template deleted successfully" });
      setDeleteTemplate(null);
    },
  });

  const onSubmit = (data: InsertDocumentTemplate) => {
    if (editingTemplate) {
      updateMutation.mutate({ id: editingTemplate.id, data });
    } else {
      createMutation.mutate(data);
    }
  };

  const handleEdit = (template: DocumentTemplate) => {
    setEditingTemplate(template);
    form.reset({
      name: template.name,
      type: template.type || templateType,
      subject: template.subject || "",
      content: template.content,
      placeholders: template.placeholders || null,
      settings: template.settings || null,
      isRequestable: template.isRequestable || false,
    });
    setOpen(true);
  };

  const handleNew = () => {
    setEditingTemplate(null);
    form.reset();
    setOpen(true);
  };

  return (
    <div className="flex-1 overflow-auto">
      <div className="max-w-7xl mx-auto p-6 space-y-6">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div>
            <h1 className="text-3xl font-bold tracking-tight" data-testid="text-page-title">
              {pageTitle}
            </h1>
            <p className="text-muted-foreground mt-1">
              {pageDescription}
            </p>
          </div>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button onClick={handleNew} data-testid="button-new-template">
                <Plus className="h-4 w-4 mr-2" />
                New Template
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-3xl">
              <DialogHeader>
                <DialogTitle>
                  {editingTemplate ? `Edit ${pageTitle.slice(0, -1)}` : `Create ${pageTitle.slice(0, -1)}`}
                </DialogTitle>
                <DialogDescription>
                  {editingTemplate
                    ? `Update the ${templateType} template with dynamic placeholders`
                    : `Create a new ${templateType} template with dynamic placeholders`}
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
                            placeholder="Survey Notification"
                            {...field}
                            data-testid="input-template-name"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  {!isEmailTemplates && (
                    <FormField
                      control={form.control}
                      name="type"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Document Type</FormLabel>
                          <Select onValueChange={field.onChange} value={field.value}>
                            <FormControl>
                              <SelectTrigger data-testid="select-template-type">
                                <SelectValue placeholder="Select document type" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              <SelectItem value="pdf">PDF</SelectItem>
                              <SelectItem value="report">Report</SelectItem>
                              <SelectItem value="document">Document</SelectItem>
                            </SelectContent>
                          </Select>
                          <FormDescription>
                            Choose the type of document template
                          </FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  )}
                  <FormField
                    control={form.control}
                    name="subject"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Email Subject</FormLabel>
                        <FormControl>
                          <Input
                            placeholder="Safety Survey for {{client_name}}"
                            {...field}
                            value={field.value || ""}
                            data-testid="input-template-subject"
                          />
                        </FormControl>
                        <FormDescription>
                          Use <code className="text-xs bg-muted px-1 py-0.5 rounded">
                            {"{{variable}}"}
                          </code>{" "}
                          syntax for dynamic content
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="content"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Template Content</FormLabel>
                        <FormControl>
                          <Textarea
                            placeholder="Dear {{contact_name}},&#10;&#10;Your safety survey is ready..."
                            rows={8}
                            {...field}
                            data-testid="input-template-content"
                          />
                        </FormControl>
                        <FormDescription>
                          Available placeholders: {"{{client_name}}"}, {"{{contact_name}}"}, {"{{project_name}}"}, {"{{report_number}}"}, {"{{user_name}}"}, {"{{survey_date}}"}, {"{{survey_score}}"}, {"{{company_logo}}"}, {"{{company_address}}"}
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  {!isEmailTemplates && (
                    <FormField
                      control={form.control}
                      name="isRequestable"
                      render={({ field }) => (
                        <FormItem className="flex flex-row items-start space-x-3 space-y-0 rounded-md border p-4">
                          <FormControl>
                            <Checkbox
                              checked={field.value}
                              onCheckedChange={field.onChange}
                              data-testid="checkbox-is-requestable"
                            />
                          </FormControl>
                          <div className="space-y-1 leading-none">
                            <FormLabel>
                              Can be requested from clients
                            </FormLabel>
                            <FormDescription>
                              Mark this template as requestable so it can be sent to clients for document submission
                            </FormDescription>
                          </div>
                        </FormItem>
                      )}
                    />
                  )}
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
          <div className="grid gap-6 md:grid-cols-2">
            {[...Array(4)].map((_, i) => (
              <Card key={i}>
                <CardHeader>
                  <Skeleton className="h-6 w-3/4" />
                  <Skeleton className="h-4 w-full mt-2" />
                </CardHeader>
                <CardContent>
                  <Skeleton className="h-20 w-full" />
                </CardContent>
              </Card>
            ))}
          </div>
        ) : templates?.length === 0 ? (
          <Card className="p-12 text-center">
            <FileText className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
            <h3 className="text-xl font-semibold mb-2">No {templateType} templates yet</h3>
            <p className="text-muted-foreground">
              Get started by creating your first template using the button above.
            </p>
          </Card>
        ) : (
          <div className="grid gap-6 md:grid-cols-2">
            {templates?.map((template) => (
              <Card key={template.id} className="hover-elevate" data-testid={`card-template-${template.id}`}>
                <CardHeader>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <CardTitle className="flex items-center gap-2 mb-2">
                        <FileText className="h-5 w-5 text-primary" />
                        {template.name}
                      </CardTitle>
                      <CardDescription className="font-medium">
                        Subject: {template.subject}
                      </CardDescription>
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
                  <div className="text-sm text-muted-foreground bg-muted p-4 rounded-md font-mono max-h-32 overflow-y-auto">
                    {template.content}
                  </div>
                  {template.placeholders && typeof template.placeholders === 'object' && Object.keys(template.placeholders).length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {Object.keys(template.placeholders as Record<string, unknown>).map((key, idx) => (
                        <Badge key={idx} variant="secondary" className="font-mono text-xs">
                          <Code className="h-3 w-3 mr-1" />
                          {key}
                        </Badge>
                      ))}
                    </div>
                  ) : null}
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
              <AlertDialogTitle>Delete {pageTitle.slice(0, -1)}</AlertDialogTitle>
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
