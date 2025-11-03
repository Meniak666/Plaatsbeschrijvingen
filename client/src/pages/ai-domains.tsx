import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Plus, Brain, Edit, Trash2, FileText } from "lucide-react";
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
import { insertAiDomainSchema, type AiDomain, type InsertAiDomain } from "@shared/schema";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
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

export default function AiDomains() {
  const [open, setOpen] = useState(false);
  const [editingDomain, setEditingDomain] = useState<AiDomain | null>(null);
  const [deleteDomain, setDeleteDomain] = useState<AiDomain | null>(null);
  const [categoriesInput, setCategoriesInput] = useState("");
  const { toast } = useToast();

  const { data: domains, isLoading } = useQuery<AiDomain[]>({
    queryKey: ["/api/ai-domains"],
  });

  const form = useForm<InsertAiDomain>({
    resolver: zodResolver(insertAiDomainSchema),
    defaultValues: {
      name: "",
      systemPrompt: "",
      categories: [],
      analysisGuidelines: "",
      active: true,
    },
  });

  const createMutation = useMutation({
    mutationFn: (data: InsertAiDomain) => apiRequest("POST", "/api/ai-domains", data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/ai-domains"] });
      toast({ title: "AI Domain created successfully" });
      setOpen(false);
      setEditingDomain(null);
      form.reset();
      setCategoriesInput("");
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: InsertAiDomain }) =>
      apiRequest("PATCH", `/api/ai-domains/${id}`, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/ai-domains"] });
      toast({ title: "AI Domain updated successfully" });
      setOpen(false);
      setEditingDomain(null);
      form.reset();
      setCategoriesInput("");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiRequest("DELETE", `/api/ai-domains/${id}`, {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/ai-domains"] });
      toast({ title: "AI Domain deleted successfully" });
      setDeleteDomain(null);
    },
  });

  const onSubmit = (data: InsertAiDomain) => {
    // Parse categories from comma-separated input
    const categories = categoriesInput
      .split(',')
      .map(cat => cat.trim())
      .filter(cat => cat.length > 0);

    const domainData = {
      ...data,
      categories: categories.length > 0 ? categories : [] as any,
      analysisGuidelines: data.analysisGuidelines || "",
    };

    if (editingDomain) {
      updateMutation.mutate({ id: editingDomain.id, data: domainData });
    } else {
      createMutation.mutate(domainData);
    }
  };

  const handleEdit = (domain: AiDomain) => {
    setEditingDomain(domain);
    form.reset({
      name: domain.name,
      systemPrompt: domain.systemPrompt,
      categories: domain.categories || [],
      analysisGuidelines: domain.analysisGuidelines || "",
      active: domain.active !== undefined ? domain.active : true,
    });
    setCategoriesInput((domain.categories as string[] || []).join(', '));
    setOpen(true);
  };

  const handleNew = () => {
    setEditingDomain(null);
    form.reset();
    setCategoriesInput("");
    setOpen(true);
  };

  return (
    <div className="flex-1 overflow-auto">
      <div className="max-w-7xl mx-auto p-6 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-4xl font-semibold" data-testid="text-page-title">
              AI Domains
            </h1>
            <p className="text-muted-foreground mt-2">
              Configure specialized AI inspection profiles for different safety domains
            </p>
          </div>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button onClick={handleNew} data-testid="button-new-domain">
                <Plus className="h-4 w-4 mr-2" />
                New Domain
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>
                  {editingDomain ? "Edit AI Domain" : "New AI Domain"}
                </DialogTitle>
                <DialogDescription>
                  {editingDomain
                    ? "Update the AI domain configuration"
                    : "Create a new AI inspection domain with specialized prompts and categories"}
                </DialogDescription>
              </DialogHeader>
              <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                  <FormField
                    control={form.control}
                    name="name"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Domain Name</FormLabel>
                        <FormControl>
                          <Input 
                            {...field} 
                            placeholder="e.g., Asbestos Inspection, General Construction Safety" 
                            data-testid="input-domain-name"
                          />
                        </FormControl>
                        <FormDescription>
                          A descriptive name for this AI inspection domain
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="systemPrompt"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>System Prompt</FormLabel>
                        <FormControl>
                          <Textarea
                            {...field}
                            placeholder="You are a specialized safety inspector AI..."
                            className="min-h-[80px]"
                            data-testid="input-system-prompt"
                          />
                        </FormControl>
                        <FormDescription>
                          The base instruction that defines the AI's role and perspective
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <div>
                    <FormLabel>Categories</FormLabel>
                    <Input
                      value={categoriesInput}
                      onChange={(e) => setCategoriesInput(e.target.value)}
                      placeholder="PPE, Fall Hazard, Electrical, Other (comma-separated)"
                      data-testid="input-categories"
                    />
                    <p className="text-sm text-muted-foreground mt-1">
                      Comma-separated list of safety categories this domain should identify
                    </p>
                  </div>

                  <FormField
                    control={form.control}
                    name="analysisGuidelines"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Analysis Guidelines</FormLabel>
                        <FormControl>
                          <Textarea
                            {...field}
                            placeholder="Look for:&#10;VIOLATIONS:&#10;- Missing PPE...&#10;&#10;GOOD PRACTICES:&#10;- Proper use of..."
                            className="min-h-[200px] font-mono text-sm"
                            data-testid="input-analysis-guidelines"
                          />
                        </FormControl>
                        <FormDescription>
                          Detailed guidelines for what the AI should look for in photos
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <DialogFooter>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setOpen(false)}
                      data-testid="button-cancel"
                    >
                      Cancel
                    </Button>
                    <Button
                      type="submit"
                      disabled={createMutation.isPending || updateMutation.isPending}
                      data-testid="button-save"
                    >
                      {editingDomain ? "Update" : "Create"} Domain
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
                  <Skeleton className="h-20 w-full" />
                </CardContent>
              </Card>
            ))}
          </div>
        ) : domains && domains.length > 0 ? (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {domains.map((domain) => (
              <Card key={domain.id} className="hover-elevate" data-testid={`card-domain-${domain.id}`}>
                <CardHeader>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1">
                      <CardTitle className="flex items-center gap-2 text-lg">
                        <Brain className="h-5 w-5 text-primary" />
                        {domain.name}
                      </CardTitle>
                      <CardDescription className="mt-2 line-clamp-2">
                        {domain.systemPrompt}
                      </CardDescription>
                    </div>
                    <Badge variant={domain.active ? "default" : "secondary"}>
                      {domain.active ? "Active" : "Inactive"}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  {domain.categories && Array.isArray(domain.categories) && domain.categories.length > 0 && (
                    <div>
                      <p className="text-sm font-medium mb-2">Categories:</p>
                      <div className="flex flex-wrap gap-1">
                        {(domain.categories as string[]).slice(0, 4).map((cat, idx) => (
                          <Badge key={idx} variant="outline" className="text-xs">
                            {cat}
                          </Badge>
                        ))}
                        {(domain.categories as string[]).length > 4 && (
                          <Badge variant="outline" className="text-xs">
                            +{(domain.categories as string[]).length - 4} more
                          </Badge>
                        )}
                      </div>
                    </div>
                  )}
                  
                  {domain.analysisGuidelines && (
                    <div>
                      <p className="text-sm font-medium mb-1">Guidelines:</p>
                      <p className="text-sm text-muted-foreground line-clamp-3">
                        {domain.analysisGuidelines}
                      </p>
                    </div>
                  )}

                  <div className="flex gap-2 pt-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleEdit(domain)}
                      className="flex-1"
                      data-testid={`button-edit-${domain.id}`}
                    >
                      <Edit className="h-4 w-4 mr-1" />
                      Edit
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setDeleteDomain(domain)}
                      className="flex-1"
                      data-testid={`button-delete-${domain.id}`}
                    >
                      <Trash2 className="h-4 w-4 mr-1" />
                      Delete
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-12">
              <FileText className="h-12 w-12 text-muted-foreground mb-4" />
              <p className="text-lg font-medium">No AI domains configured yet</p>
              <p className="text-sm text-muted-foreground mt-1 mb-4">
                Create your first AI inspection domain to get started
              </p>
              <Button onClick={handleNew} data-testid="button-new-domain-empty">
                <Plus className="h-4 w-4 mr-2" />
                Create AI Domain
              </Button>
            </CardContent>
          </Card>
        )}
      </div>

      {deleteDomain && (
        <AlertDialog open={!!deleteDomain} onOpenChange={() => setDeleteDomain(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete AI Domain</AlertDialogTitle>
              <AlertDialogDescription>
                Are you sure you want to delete "{deleteDomain.name}"? This action cannot be undone.
                Projects using this domain will fall back to the default configuration.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel data-testid="button-cancel-delete">Cancel</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => deleteMutation.mutate(deleteDomain.id)}
                data-testid="button-confirm-delete"
              >
                Delete
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </div>
  );
}
