import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Plus, FolderOpen, Building2, Calendar, ExternalLink, Copy, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { insertUploadLinkSchema, type UploadLink, type InsertUploadLink, type Client, type Document } from "@shared/schema";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { format, isBefore } from "date-fns";
import { z } from "zod";

type UploadLinkWithClient = UploadLink & { client?: Client };
type DocumentWithClient = Document & { client?: Client };

export default function Documents() {
  const [linkOpen, setLinkOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState<string | null>(null);
  const { toast } = useToast();

  const { data: documents, isLoading: docsLoading } = useQuery<DocumentWithClient[]>({
    queryKey: ["/api/documents"],
  });

  const { data: uploadLinks, isLoading: linksLoading } = useQuery<UploadLinkWithClient[]>({
    queryKey: ["/api/upload-links"],
  });

  const { data: clients } = useQuery<Client[]>({
    queryKey: ["/api/clients"],
  });

  const form = useForm<InsertUploadLink>({
    resolver: zodResolver(insertUploadLinkSchema),
    defaultValues: {
      clientId: "",
      token: "",
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
    },
  });

  const createLinkMutation = useMutation({
    mutationFn: (data: InsertUploadLink) =>
      apiRequest("POST", "/api/upload-links", data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/upload-links"] });
      toast({ title: "Upload link created successfully" });
      setLinkOpen(false);
      form.reset();
    },
  });

  const onSubmit = (data: InsertUploadLink) => {
    const token = Math.random().toString(36).substring(2, 15);
    createLinkMutation.mutate({ ...data, token });
  };

  const copyToClipboard = (linkId: string, token: string) => {
    const url = `${window.location.origin}/upload/${token}`;
    navigator.clipboard.writeText(url);
    setCopiedLink(linkId);
    toast({ title: "Link copied to clipboard" });
    setTimeout(() => setCopiedLink(null), 2000);
  };

  const isExpired = (expiresAt: string) => isBefore(new Date(expiresAt), new Date());

  return (
    <div className="flex-1 overflow-auto">
      <div className="max-w-7xl mx-auto p-6 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-4xl font-semibold" data-testid="text-page-title">
              Documents
            </h1>
            <p className="text-muted-foreground mt-2">
              Manage client documents and upload links
            </p>
          </div>
          <Dialog open={linkOpen} onOpenChange={setLinkOpen}>
            <DialogTrigger asChild>
              <Button data-testid="button-create-link">
                <Plus className="h-4 w-4 mr-2" />
                Create Upload Link
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Create Upload Link</DialogTitle>
                <DialogDescription>
                  Generate a unique link for clients to upload documents
                </DialogDescription>
              </DialogHeader>
              <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                  <FormField
                    control={form.control}
                    name="clientId"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Client</FormLabel>
                        <Select onValueChange={field.onChange} value={field.value}>
                          <FormControl>
                            <SelectTrigger data-testid="select-client">
                              <SelectValue placeholder="Select a client" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {clients?.map((client) => (
                              <SelectItem key={client.id} value={client.id}>
                                {client.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="expiresAt"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Expiration Date</FormLabel>
                        <FormControl>
                          <Input
                            type="datetime-local"
                            {...field}
                            value={field.value ? new Date(field.value).toISOString().slice(0, 16) : ""}
                            onChange={(e) => field.onChange(new Date(e.target.value).toISOString())}
                            data-testid="input-expires-at"
                          />
                        </FormControl>
                        <FormDescription>
                          Link will be valid until this date
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <DialogFooter>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setLinkOpen(false);
                        form.reset();
                      }}
                      data-testid="button-cancel"
                    >
                      Cancel
                    </Button>
                    <Button
                      type="submit"
                      disabled={createLinkMutation.isPending}
                      data-testid="button-save-link"
                    >
                      {createLinkMutation.isPending ? "Creating..." : "Create Link"}
                    </Button>
                  </DialogFooter>
                </form>
              </Form>
            </DialogContent>
          </Dialog>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Upload Links</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {linksLoading ? (
                [...Array(3)].map((_, i) => (
                  <div key={i} className="p-4 border rounded-md">
                    <Skeleton className="h-4 w-3/4 mb-2" />
                    <Skeleton className="h-3 w-1/2" />
                  </div>
                ))
              ) : uploadLinks?.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  <ExternalLink className="h-8 w-8 mx-auto mb-2 opacity-50" />
                  <p className="text-sm">No upload links created yet</p>
                </div>
              ) : (
                uploadLinks?.map((link) => (
                  <div
                    key={link.id}
                    className="p-4 border rounded-md hover-elevate space-y-2"
                    data-testid={`upload-link-${link.id}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <Building2 className="h-4 w-4 text-muted-foreground" />
                          <span className="font-medium truncate">
                            {link.client?.name || "Unknown Client"}
                          </span>
                        </div>
                        <div className="text-xs text-muted-foreground flex items-center gap-2">
                          <Calendar className="h-3 w-3" />
                          Expires: {format(new Date(link.expiresAt), "MMM d, yyyy h:mm a")}
                        </div>
                      </div>
                      <div className="flex gap-1">
                        {isExpired(link.expiresAt) ? (
                          <Badge variant="secondary" className="bg-muted text-muted-foreground">
                            Expired
                          </Badge>
                        ) : (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => copyToClipboard(link.id, link.token)}
                            data-testid={`button-copy-${link.id}`}
                          >
                            {copiedLink === link.id ? (
                              <>
                                <Check className="h-4 w-4 mr-1" />
                                Copied
                              </>
                            ) : (
                              <>
                                <Copy className="h-4 w-4 mr-1" />
                                Copy Link
                              </>
                            )}
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Uploaded Documents</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {docsLoading ? (
                [...Array(3)].map((_, i) => (
                  <div key={i} className="p-4 border rounded-md">
                    <Skeleton className="h-4 w-3/4 mb-2" />
                    <Skeleton className="h-3 w-1/2" />
                  </div>
                ))
              ) : documents?.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  <FolderOpen className="h-8 w-8 mx-auto mb-2 opacity-50" />
                  <p className="text-sm">No documents uploaded yet</p>
                </div>
              ) : (
                documents?.map((doc) => (
                  <div
                    key={doc.id}
                    className="p-4 border rounded-md hover-elevate"
                    data-testid={`document-${doc.id}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1 min-w-0">
                        <div className="font-medium mb-1 truncate">{doc.name}</div>
                        <div className="flex items-center gap-3 text-xs text-muted-foreground">
                          <span className="flex items-center gap-1">
                            <Building2 className="h-3 w-3" />
                            {doc.client?.name}
                          </span>
                          <span className="flex items-center gap-1">
                            <Calendar className="h-3 w-3" />
                            {format(new Date(doc.uploadedAt), "MMM d, yyyy")}
                          </span>
                        </div>
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        asChild
                        data-testid={`button-view-${doc.id}`}
                      >
                        <a href={doc.url} target="_blank" rel="noopener noreferrer">
                          <ExternalLink className="h-4 w-4" />
                        </a>
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
