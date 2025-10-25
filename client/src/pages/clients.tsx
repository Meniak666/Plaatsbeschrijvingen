import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Plus, Building2, Mail, Phone, MapPin, Edit, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AddressAutocomplete } from "@/components/AddressAutocomplete";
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
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { insertClientSchema, type Client, type InsertClient, type SurveyTemplate, type ScoringConfig, type ReportType, type ReportTemplate, type DocumentTemplate } from "@shared/schema";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Skeleton } from "@/components/ui/skeleton";
import { ScoringConfigEditor } from "@/components/scoring-config-editor";
import { Separator } from "@/components/ui/separator";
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

export default function Clients() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<Client | null>(null);
  const [deleteClient, setDeleteClient] = useState<Client | null>(null);
  const [scoringConfig, setScoringConfig] = useState<ScoringConfig | null>(null);
  const { toast } = useToast();

  const { data: clients, isLoading } = useQuery<Client[]>({
    queryKey: ["/api/clients"],
  });

  const { data: templates } = useQuery<SurveyTemplate[]>({
    queryKey: ["/api/templates"],
  });

  const { data: reportTemplates } = useQuery<ReportTemplate[]>({
    queryKey: ["/api/report-templates"],
  });

  const { data: allDocumentTemplates } = useQuery<DocumentTemplate[]>({
    queryKey: ["/api/document-templates"],
  });

  // Filter email templates
  const emailTemplates = allDocumentTemplates?.filter(t => t.type === "email");

  const { data: reportTypes } = useQuery<ReportType[]>({
    queryKey: ["/api/report-types"],
  });

  const form = useForm<InsertClient>({
    resolver: zodResolver(insertClientSchema),
    defaultValues: {
      name: "",
      number: "",
      address: "",
      email: "",
      phone: "",
      notes: "",
      templateId: undefined,
      defaultReportTemplateId: undefined,
      defaultEmailTemplateId: undefined,
      reportTypeId: undefined,
    },
  });

  const createMutation = useMutation({
    mutationFn: (data: InsertClient) => apiRequest("POST", "/api/clients", data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/clients"] });
      queryClient.invalidateQueries({ queryKey: ["/api/stats"] });
      toast({ title: t("clients.clientCreated") });
      setOpen(false);
      setEditingClient(null);
      form.reset();
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: InsertClient }) =>
      apiRequest("PATCH", `/api/clients/${id}`, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/clients"] });
      toast({ title: t("clients.clientUpdated") });
      setOpen(false);
      setEditingClient(null);
      form.reset();
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiRequest("DELETE", `/api/clients/${id}`, {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/clients"] });
      queryClient.invalidateQueries({ queryKey: ["/api/stats"] });
      toast({ title: t("clients.clientDeleted") });
      setDeleteClient(null);
    },
  });

  const onSubmit = (data: InsertClient) => {
    const clientData = {
      ...data,
      scoringConfig,
    };
    if (editingClient) {
      updateMutation.mutate({ id: editingClient.id, data: clientData });
    } else {
      createMutation.mutate(clientData);
    }
  };

  const handleEdit = (client: Client) => {
    setEditingClient(client);
    setScoringConfig(client.scoringConfig as ScoringConfig | null);
    form.reset({
      name: client.name,
      number: client.number || "",
      address: client.address || "",
      email: client.email || "",
      phone: client.phone || "",
      notes: client.notes || "",
      templateId: client.templateId || undefined,
      defaultReportTemplateId: client.defaultReportTemplateId || undefined,
      defaultEmailTemplateId: client.defaultEmailTemplateId || undefined,
      reportTypeId: client.reportTypeId || undefined,
    });
    setOpen(true);
  };

  const handleNew = () => {
    setEditingClient(null);
    setScoringConfig(null);
    form.reset();
    setOpen(true);
  };

  return (
    <div className="flex-1 overflow-auto">
      <div className="max-w-7xl mx-auto p-6 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-4xl font-semibold" data-testid="text-page-title">
              {t("clients.title")}
            </h1>
            <p className="text-muted-foreground mt-2">
              {t("clients.description")}
            </p>
          </div>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button onClick={handleNew} data-testid="button-new-client">
                <Plus className="h-4 w-4 mr-2" />
                {t("clients.addClient")}
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>
                  {editingClient ? t("clients.editClient") : t("clients.newClient")}
                </DialogTitle>
                <DialogDescription>
                  {editingClient
                    ? t("clients.updateDesc")
                    : t("clients.createDesc")}
                </DialogDescription>
              </DialogHeader>
              <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                  <FormField
                    control={form.control}
                    name="name"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t("clients.clientName")}</FormLabel>
                        <FormControl>
                          <Input
                            placeholder="Acme Corporation"
                            {...field}
                            data-testid="input-client-name"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="number"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t("clients.clientNumber")}</FormLabel>
                        <FormControl>
                          <Input
                            placeholder="CLT-2025-001"
                            {...field}
                            data-testid="input-client-number"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="defaultReportTemplateId"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>PDF Report Template (Optional)</FormLabel>
                        <Select
                          onValueChange={(value) => field.onChange(value || undefined)}
                          value={field.value || undefined}
                        >
                          <FormControl>
                            <SelectTrigger data-testid="select-client-report-template">
                              <SelectValue placeholder="Select a PDF template (optional)" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {reportTemplates?.map((template) => (
                              <SelectItem key={template.id} value={template.id}>
                                {template.name}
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
                    name="defaultEmailTemplateId"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Email Template (Optional)</FormLabel>
                        <Select
                          onValueChange={(value) => field.onChange(value || undefined)}
                          value={field.value || undefined}
                        >
                          <FormControl>
                            <SelectTrigger data-testid="select-client-email-template">
                              <SelectValue placeholder="Select an email template (optional)" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {emailTemplates?.map((template) => (
                              <SelectItem key={template.id} value={template.id}>
                                {template.name}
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
                    name="reportTypeId"
                    render={({ field }) => {
                      const selectedType = reportTypes?.find(rt => rt.id === field.value);
                      return (
                        <FormItem>
                          <FormLabel>Default Report Type</FormLabel>
                          <Select
                            onValueChange={(value) => field.onChange(value || undefined)}
                            value={field.value || undefined}
                          >
                            <FormControl>
                              <SelectTrigger data-testid="select-client-report-type">
                                <SelectValue placeholder="Select report type for projects (optional)" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              {reportTypes?.map((type) => (
                                <SelectItem key={type.id} value={type.id} data-testid={`client-report-type-${type.slug}`}>
                                  <div className="flex flex-col">
                                    <span className="font-medium">{type.displayName}</span>
                                    {type.description && (
                                      <span className="text-xs text-muted-foreground">{type.description}</span>
                                    )}
                                  </div>
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          {selectedType && (
                            <div className="flex flex-wrap gap-1 mt-2">
                              {selectedType.usesScoring && <Badge variant="outline" className="text-xs" data-testid="badge-scoring">Scoring</Badge>}
                              {selectedType.requiresContacts && <Badge variant="outline" className="text-xs" data-testid="badge-contacts">Contacts</Badge>}
                              {selectedType.hasPhotoGallery && <Badge variant="outline" className="text-xs" data-testid="badge-photos">Photos</Badge>}
                              {selectedType.requiresAIAnalysis && <Badge variant="outline" className="text-xs" data-testid="badge-ai">AI Analysis</Badge>}
                              {selectedType.allowsScheduling && <Badge variant="outline" className="text-xs" data-testid="badge-scheduling">Scheduling</Badge>}
                              {selectedType.requiresProject && <Badge variant="outline" className="text-xs" data-testid="badge-project">Requires Project</Badge>}
                            </div>
                          )}
                          <FormMessage />
                        </FormItem>
                      );
                    }}
                  />
                  <FormField
                    control={form.control}
                    name="address"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t("common.address")}</FormLabel>
                        <FormControl>
                          <AddressAutocomplete
                            value={field.value || ""}
                            onChange={field.onChange}
                            placeholder="123 Main St, City, State 12345"
                            testId="input-client-address"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <div className="grid grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="email"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>{t("common.email")}</FormLabel>
                          <FormControl>
                            <Input
                              type="email"
                              placeholder="contact@acme.com"
                              {...field}
                              data-testid="input-client-email"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="phone"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>{t("projects.phone")}</FormLabel>
                          <FormControl>
                            <Input
                              placeholder="(555) 123-4567"
                              {...field}
                              data-testid="input-client-phone"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                  <FormField
                    control={form.control}
                    name="notes"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t("projects.notes")}</FormLabel>
                        <FormControl>
                          <Textarea
                            placeholder="Additional information about this client..."
                            {...field}
                            data-testid="input-client-notes"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  
                  <Separator />
                  
                  <ScoringConfigEditor
                    value={scoringConfig}
                    onChange={setScoringConfig}
                  />
                  
                  <DialogFooter>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setOpen(false);
                        setEditingClient(null);
                        form.reset();
                      }}
                      data-testid="button-cancel"
                    >
                      {t("common.cancel")}
                    </Button>
                    <Button
                      type="submit"
                      disabled={createMutation.isPending || updateMutation.isPending}
                      data-testid="button-save-client"
                    >
                      {createMutation.isPending || updateMutation.isPending
                        ? t("common.saving")
                        : editingClient
                        ? t("common.update")
                        : t("common.create")}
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
                  <Skeleton className="h-4 w-1/2 mt-2" />
                </CardHeader>
                <CardContent>
                  <Skeleton className="h-4 w-full mb-2" />
                  <Skeleton className="h-4 w-2/3" />
                </CardContent>
              </Card>
            ))}
          </div>
        ) : clients?.length === 0 ? (
          <Card className="p-12 text-center">
            <Building2 className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
            <h3 className="text-xl font-semibold mb-2">{t("clients.noClients")}</h3>
            <p className="text-muted-foreground">
              {t("clients.noClientsDesc")}
            </p>
          </Card>
        ) : (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {clients?.map((client) => (
              <Card key={client.id} className="hover-elevate" data-testid={`card-client-${client.id}`}>
                <CardHeader>
                  <CardTitle className="flex items-start justify-between gap-2">
                    <span className="flex-1">{client.name}</span>
                    <div className="flex gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleEdit(client)}
                        className="h-8 w-8"
                        data-testid={`button-edit-${client.id}`}
                      >
                        <Edit className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setDeleteClient(client)}
                        className="h-8 w-8"
                        data-testid={`button-delete-${client.id}`}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 text-sm">
                  {client.address && (
                    <div className="flex items-start gap-2 text-muted-foreground">
                      <MapPin className="h-4 w-4 mt-0.5 flex-shrink-0" />
                      <span className="flex-1">{client.address}</span>
                    </div>
                  )}
                  {client.email && (
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <Mail className="h-4 w-4 flex-shrink-0" />
                      <span className="flex-1 truncate">{client.email}</span>
                    </div>
                  )}
                  {client.phone && (
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <Phone className="h-4 w-4 flex-shrink-0" />
                      <span>{client.phone}</span>
                    </div>
                  )}
                  {client.reportTypeId && (() => {
                    const clientReportType = reportTypes?.find(rt => rt.id === client.reportTypeId);
                    return clientReportType && (
                      <div className="pt-2 border-t">
                        <div className="text-xs text-muted-foreground mb-1">Default Report Type:</div>
                        <div className="font-medium text-xs mb-1">{clientReportType.displayName}</div>
                        <div className="flex flex-wrap gap-1">
                          {clientReportType.usesScoring && <Badge variant="outline" className="text-xs" data-testid={`badge-scoring-${client.id}`}>Scoring</Badge>}
                          {clientReportType.requiresContacts && <Badge variant="outline" className="text-xs" data-testid={`badge-contacts-${client.id}`}>Contacts</Badge>}
                          {clientReportType.hasPhotoGallery && <Badge variant="outline" className="text-xs" data-testid={`badge-photos-${client.id}`}>Photos</Badge>}
                          {clientReportType.requiresAIAnalysis && <Badge variant="outline" className="text-xs" data-testid={`badge-ai-${client.id}`}>AI</Badge>}
                          {clientReportType.allowsScheduling && <Badge variant="outline" className="text-xs" data-testid={`badge-scheduling-${client.id}`}>Scheduling</Badge>}
                          {clientReportType.requiresProject && <Badge variant="outline" className="text-xs" data-testid={`badge-project-${client.id}`}>Requires Project</Badge>}
                        </div>
                      </div>
                    );
                  })()}
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        <AlertDialog
          open={!!deleteClient}
          onOpenChange={() => setDeleteClient(null)}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{t("clients.deleteClient")}</AlertDialogTitle>
              <AlertDialogDescription>
                {t("clients.deleteConfirm")} {deleteClient?.name}? {t("clients.deleteConfirmDesc")}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel data-testid="button-cancel-delete">
                {t("common.cancel")}
              </AlertDialogCancel>
              <AlertDialogAction
                onClick={() => deleteClient && deleteMutation.mutate(deleteClient.id)}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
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
