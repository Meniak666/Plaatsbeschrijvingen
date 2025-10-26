import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Plus, FolderKanban, MapPin, FileText, Edit, Trash2, Building2, ClipboardList, Calendar, Users, CalendarClock, FolderOpen } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AddressAutocomplete } from "@/components/AddressAutocomplete";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar as CalendarComponent } from "@/components/ui/calendar";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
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
import { insertProjectSchema, type InsertProject, type Client, type SurveyTemplate, type ReportType } from "@shared/schema";
import { Badge } from "@/components/ui/badge";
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

type Project = {
  id: string;
  name: string;
  number: string | null;
  description: string | null;
  address: string | null;
  latitude: string | null;
  longitude: string | null;
  startDate: Date | null;
  endDate: Date | null;
  clientId: string;
  reportTypeId: string | null;
  scheduleType: string | null;
  scheduleCount: number | null;
  vgpEnabled: boolean | null;
  vgpDate: Date | null;
  createdAt: Date;
  client?: Client;
  template?: SurveyTemplate;
};

export default function Projects() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [deleteProject, setDeleteProject] = useState<Project | null>(null);
  const [projectActionDialog, setProjectActionDialog] = useState<{ 
    type: 'contacts' | 'reports' | 'schedule' | 'documents' | null; 
    projectId: string | null 
  }>({ type: null, projectId: null });
  const { toast } = useToast();

  const { data: projectsResponse, isLoading } = useQuery<{ data: Project[], total: number, page: number, limit: number, totalPages: number }>({
    queryKey: ["/api/projects"],
  });

  const projects = projectsResponse?.data;

  const { data: clients } = useQuery<Client[]>({
    queryKey: ["/api/clients"],
  });

  const { data: reportTypes } = useQuery<ReportType[]>({
    queryKey: ["/api/report-types"],
  });

  const form = useForm<InsertProject>({
    resolver: zodResolver(insertProjectSchema),
    defaultValues: {
      name: "",
      number: "",
      description: "",
      address: "",
      startDate: undefined,
      endDate: undefined,
      clientId: "",
      reportTypeId: undefined,
      scheduleType: "none",
      scheduleCount: undefined,
      vgpEnabled: false,
      vgpDate: undefined,
    },
  });

  const scheduleType = form.watch("scheduleType");
  const vgpEnabled = form.watch("vgpEnabled");
  const selectedClientId = form.watch("clientId");

  // Auto-fill reportTypeId from client's default when creating new project
  useEffect(() => {
    // Only auto-fill when creating a new project (not editing)
    if (!editingProject && selectedClientId && clients && reportTypes) {
      const selectedClient = clients.find(c => c.id === selectedClientId);
      
      // Check if user has manually changed the reportTypeId field
      const isReportTypeFieldDirty = form.formState.dirtyFields.reportTypeId;
      
      // Only auto-fill if:
      // 1. Client has a default reportTypeId
      // 2. User hasn't manually changed the reportTypeId field
      if (selectedClient?.reportTypeId && !isReportTypeFieldDirty) {
        // Use shouldDirty: false to keep the field clean for future auto-updates
        form.setValue("reportTypeId", selectedClient.reportTypeId, { 
          shouldDirty: false, 
          shouldTouch: false 
        });
      } else if (!selectedClient?.reportTypeId && !isReportTypeFieldDirty) {
        // Clear reportTypeId if client doesn't have a default and user hasn't manually set it
        form.setValue("reportTypeId", undefined, { 
          shouldDirty: false, 
          shouldTouch: false 
        });
      }
    }
  }, [selectedClientId, clients, reportTypes, editingProject, form]);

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

  const geocodeAllMutation = useMutation({
    mutationFn: () => apiRequest("POST", "/api/projects/geocode-all", {}),
    onSuccess: (data: any) => {
      queryClient.invalidateQueries({ queryKey: ["/api/projects"] });
      toast({ 
        title: "Geocoding Complete",
        description: data.message || `Successfully geocoded ${data.success} projects`,
      });
    },
    onError: (error: any) => {
      toast({ 
        title: "Geocoding Failed", 
        description: error.message || "Failed to geocode projects",
        variant: "destructive"
      });
    },
  });

  const handleGeocodeAll = () => {
    const projectsNeedingGeocode = projects?.filter(
      p => p.address && (!p.latitude || !p.longitude)
    ).length || 0;

    if (projectsNeedingGeocode === 0) {
      toast({ 
        title: "No Projects to Geocode",
        description: "All projects with addresses already have coordinates",
      });
      return;
    }

    geocodeAllMutation.mutate();
  };

  const onSubmit = (data: InsertProject) => {
    // Convert empty strings to null for optional fields
    const cleanData = {
      ...data,
      number: data.number || null,
      description: data.description || null,
      address: data.address || null,
      startDate: data.startDate || null,
      endDate: data.endDate || null,
      scheduleType: data.scheduleType || "none",
      scheduleCount: data.scheduleType === "fixed" ? data.scheduleCount || null : null,
      vgpEnabled: data.vgpEnabled || false,
      vgpDate: data.vgpEnabled ? data.vgpDate || null : null,
    };

    if (editingProject) {
      updateMutation.mutate({ id: editingProject.id, data: cleanData });
    } else {
      createMutation.mutate(cleanData);
    }
  };

  const handleEdit = (project: Project) => {
    setEditingProject(project);
    form.reset({
      name: project.name,
      number: project.number || "",
      description: project.description || "",
      address: project.address || "",
      startDate: project.startDate ? new Date(project.startDate) : undefined,
      endDate: project.endDate ? new Date(project.endDate) : undefined,
      clientId: project.clientId,
      reportTypeId: project.reportTypeId || undefined,
      scheduleType: project.scheduleType || "none",
      scheduleCount: project.scheduleCount || undefined,
      vgpEnabled: project.vgpEnabled || false,
      vgpDate: project.vgpDate ? new Date(project.vgpDate) : undefined,
    });
    setOpen(true);
  };

  const handleNew = () => {
    setEditingProject(null);
    form.reset();
    setOpen(true);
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
          <div className="flex items-center gap-2">
            <Button
              onClick={handleGeocodeAll}
              variant="outline"
              disabled={geocodeAllMutation.isPending}
              data-testid="button-geocode-all"
            >
              <MapPin className="h-4 w-4 mr-2" />
              {geocodeAllMutation.isPending ? "Geocoding..." : "Geocode All"}
            </Button>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button onClick={handleNew} data-testid="button-add-project">
                <Plus className="h-4 w-4 mr-2" />
                {t("projects.addProject")}
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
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
                          <Input placeholder="Main Office Renovation" {...field} data-testid="input-project-name" />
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
                        <FormLabel>{t("projects.projectNumber")}</FormLabel>
                        <FormControl>
                          <Input placeholder="PRJ-2025-001" {...field} value={field.value ?? ""} data-testid="input-project-number" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="clientId"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t("projects.client")} *</FormLabel>
                        <Select onValueChange={field.onChange} value={field.value}>
                          <FormControl>
                            <SelectTrigger data-testid="select-project-client">
                              <SelectValue placeholder={t("projects.selectClient")} />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent position="popper" className="max-h-[300px]">
                            {clients?.map((client) => (
                              <SelectItem key={client.id} value={client.id} data-testid={`option-client-${client.id}`}>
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
                    name="reportTypeId"
                    render={({ field }) => {
                      const selectedType = reportTypes?.find(rt => rt.id === field.value);
                      const selectedClient = clients?.find(c => c.id === selectedClientId);
                      const clientDefaultType = reportTypes?.find(rt => rt.id === selectedClient?.reportTypeId);
                      
                      return (
                        <FormItem>
                          <FormLabel>Report Type</FormLabel>
                          <Select
                            onValueChange={(value) => field.onChange(value || undefined)}
                            value={field.value || undefined}
                          >
                            <FormControl>
                              <SelectTrigger data-testid="select-project-report-type">
                                <SelectValue placeholder={
                                  clientDefaultType 
                                    ? `Inherits from client: ${clientDefaultType.displayName}` 
                                    : "Select report type (optional)"
                                } />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent position="popper" className="max-h-[300px]">
                              {reportTypes?.map((type) => (
                                <SelectItem key={type.id} value={type.id} data-testid={`project-report-type-${type.slug}`}>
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
                              {selectedType.requiresAIAnalysis && <Badge variant="outline" className="text-xs" data-testid="badge-ai">AI</Badge>}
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
                            testId="input-project-address"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <div className="grid grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="startDate"
                      render={({ field }) => (
                        <FormItem className="flex flex-col">
                          <FormLabel>{t("projects.startDate")}</FormLabel>
                          <Popover>
                            <PopoverTrigger asChild>
                              <FormControl>
                                <Button
                                  variant="outline"
                                  className={cn(
                                    "w-full pl-3 text-left font-normal",
                                    !field.value && "text-muted-foreground"
                                  )}
                                  data-testid="input-project-start-date"
                                >
                                  {field.value ? (
                                    format(field.value, "PPP")
                                  ) : (
                                    <span>{t("projects.selectDate")}</span>
                                  )}
                                  <Calendar className="ml-auto h-4 w-4 opacity-50" />
                                </Button>
                              </FormControl>
                            </PopoverTrigger>
                            <PopoverContent className="w-auto p-0" align="start">
                              <CalendarComponent
                                mode="single"
                                selected={field.value ?? undefined}
                                onSelect={field.onChange}
                                initialFocus
                              />
                            </PopoverContent>
                          </Popover>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="endDate"
                      render={({ field }) => (
                        <FormItem className="flex flex-col">
                          <FormLabel>{t("projects.endDate")}</FormLabel>
                          <Popover>
                            <PopoverTrigger asChild>
                              <FormControl>
                                <Button
                                  variant="outline"
                                  className={cn(
                                    "w-full pl-3 text-left font-normal",
                                    !field.value && "text-muted-foreground"
                                  )}
                                  data-testid="input-project-end-date"
                                >
                                  {field.value ? (
                                    format(field.value, "PPP")
                                  ) : (
                                    <span>{t("projects.selectDate")}</span>
                                  )}
                                  <Calendar className="ml-auto h-4 w-4 opacity-50" />
                                </Button>
                              </FormControl>
                            </PopoverTrigger>
                            <PopoverContent className="w-auto p-0" align="start">
                              <CalendarComponent
                                mode="single"
                                selected={field.value ?? undefined}
                                onSelect={field.onChange}
                                initialFocus
                              />
                            </PopoverContent>
                          </Popover>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="scheduleType"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>{t("projects.scheduleType")}</FormLabel>
                          <Select onValueChange={field.onChange} value={field.value || "none"}>
                            <FormControl>
                              <SelectTrigger data-testid="select-schedule-type">
                                <SelectValue placeholder={t("projects.selectScheduleType")} />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              <SelectItem value="none" data-testid="option-schedule-none">{t("projects.scheduleNone")}</SelectItem>
                              <SelectItem value="weekly" data-testid="option-schedule-weekly">{t("projects.scheduleWeekly")}</SelectItem>
                              <SelectItem value="biweekly" data-testid="option-schedule-biweekly">{t("projects.scheduleBiweekly")}</SelectItem>
                              <SelectItem value="monthly" data-testid="option-schedule-monthly">{t("projects.scheduleMonthly")}</SelectItem>
                              <SelectItem value="fixed" data-testid="option-schedule-fixed">{t("projects.scheduleFixed")}</SelectItem>
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    {scheduleType === "fixed" && (
                      <FormField
                        control={form.control}
                        name="scheduleCount"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>{t("projects.scheduleCount")}</FormLabel>
                            <FormControl>
                              <Input 
                                type="number" 
                                min="1"
                                placeholder="5" 
                                {...field}
                                value={field.value ?? ""}
                                onChange={(e) => field.onChange(e.target.value ? parseInt(e.target.value) : undefined)}
                                data-testid="input-schedule-count" 
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    )}
                  </div>

                  <FormField
                    control={form.control}
                    name="description"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t("common.description")}</FormLabel>
                        <FormControl>
                          <Textarea 
                            placeholder="Project details and notes..." 
                            className="min-h-[100px]" 
                            {...field}
                            value={field.value ?? ""}
                            data-testid="input-project-description" 
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <div className="border-t pt-4 space-y-4">
                    <FormField
                      control={form.control}
                      name="vgpEnabled"
                      render={({ field }) => (
                        <FormItem className="flex flex-row items-center justify-between rounded-lg border p-4">
                          <div className="space-y-0.5">
                            <FormLabel className="text-base">VGP</FormLabel>
                            <div className="text-sm text-muted-foreground">
                              Schedule a VGP (Veiligheids- en Gezondheidsplan) survey
                            </div>
                          </div>
                          <FormControl>
                            <Switch
                              checked={field.value || false}
                              onCheckedChange={field.onChange}
                              data-testid="switch-vgp-enabled"
                            />
                          </FormControl>
                        </FormItem>
                      )}
                    />

                    {vgpEnabled && (
                      <FormField
                        control={form.control}
                        name="vgpDate"
                        render={({ field }) => (
                          <FormItem className="flex flex-col">
                            <FormLabel>VGP Date</FormLabel>
                            <Popover>
                              <PopoverTrigger asChild>
                                <FormControl>
                                  <Button
                                    variant="outline"
                                    className={cn(
                                      "w-full pl-3 text-left font-normal",
                                      !field.value && "text-muted-foreground"
                                    )}
                                    data-testid="input-vgp-date"
                                  >
                                    {field.value ? (
                                      format(field.value, "PPP")
                                    ) : (
                                      <span>Select VGP date</span>
                                    )}
                                    <Calendar className="ml-auto h-4 w-4 opacity-50" />
                                  </Button>
                                </FormControl>
                              </PopoverTrigger>
                              <PopoverContent className="w-auto p-0" align="start">
                                <CalendarComponent
                                  mode="single"
                                  selected={field.value ?? undefined}
                                  onSelect={field.onChange}
                                  initialFocus
                                />
                              </PopoverContent>
                            </Popover>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    )}
                  </div>

                  <DialogFooter>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setOpen(false)}
                      data-testid="button-cancel"
                    >
                      {t("common.cancel")}
                    </Button>
                    <Button 
                      type="submit" 
                      disabled={createMutation.isPending || updateMutation.isPending}
                      data-testid="button-save-project"
                    >
                      {createMutation.isPending || updateMutation.isPending
                        ? t("common.saving")
                        : editingProject
                        ? t("projects.updateProject")
                        : t("projects.createProject")}
                    </Button>
                  </DialogFooter>
                </form>
              </Form>
            </DialogContent>
          </Dialog>
          </div>
        </div>

        {isLoading ? (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {[...Array(6)].map((_, i) => (
              <Card key={i}>
                <CardHeader>
                  <Skeleton className="h-6 w-3/4" />
                </CardHeader>
                <CardContent>
                  <Skeleton className="h-40 w-full mb-4" />
                  <Skeleton className="h-4 w-full mb-2" />
                  <Skeleton className="h-4 w-2/3" />
                </CardContent>
              </Card>
            ))}
          </div>
        ) : projects && projects.length > 0 ? (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {projects.map((project) => (
              <Card key={project.id} className="hover-elevate active-elevate-2">
                <CardHeader>
                  <CardTitle className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <FolderKanban className="h-5 w-5 flex-shrink-0 text-primary" />
                      <span className="truncate" data-testid={`text-project-name-${project.id}`}>
                        {project.name}
                      </span>
                    </div>
                    <div className="flex gap-1 flex-shrink-0">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleEdit(project)}
                        data-testid={`button-edit-project-${project.id}`}
                      >
                        <Edit className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setDeleteProject(project)}
                        data-testid={`button-delete-project-${project.id}`}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-3">
                    {project.client && project.client.number && (
                      <div className="flex items-center gap-2 text-sm">
                        <Building2 className="h-4 w-4 text-muted-foreground" />
                        <span className="text-muted-foreground">{t("projects.clientNumber")}:</span>
                        <span className="font-medium" data-testid={`text-project-client-number-${project.id}`}>
                          {project.client.number}
                        </span>
                      </div>
                    )}
                    
                    {project.number && (
                      <div className="flex items-center gap-2 text-sm">
                        <FileText className="h-4 w-4 text-muted-foreground" />
                        <span className="text-muted-foreground">{t("projects.projectNum")}:</span>
                        <span className="font-medium" data-testid={`text-project-number-${project.id}`}>
                          {project.number}
                        </span>
                      </div>
                    )}
                    
                    {project.client && (
                      <div className="flex items-center gap-2 text-sm">
                        <Building2 className="h-4 w-4 text-muted-foreground" />
                        <span className="text-muted-foreground">{t("projects.client")}:</span>
                        <span className="font-medium truncate" data-testid={`text-project-client-${project.id}`}>
                          {project.client.name}
                        </span>
                      </div>
                    )}
                    
                    {project.template && (
                      <div className="flex items-center gap-2 text-sm">
                        <ClipboardList className="h-4 w-4 text-muted-foreground" />
                        <span className="text-muted-foreground">{t("projects.template")}:</span>
                        <span className="font-medium truncate" data-testid={`text-project-template-${project.id}`}>
                          {project.template.name}
                        </span>
                      </div>
                    )}
                    
                    {(project.startDate || project.endDate) && (
                      <div className="flex items-center gap-2 text-sm">
                        <Calendar className="h-4 w-4 text-muted-foreground" />
                        <span className="text-muted-foreground">{t("projects.duration")}:</span>
                        <span className="font-medium" data-testid={`text-project-dates-${project.id}`}>
                          {project.startDate ? format(new Date(project.startDate), "MMM d, yyyy") : "TBD"}
                          {" - "}
                          {project.endDate ? format(new Date(project.endDate), "MMM d, yyyy") : "TBD"}
                        </span>
                      </div>
                    )}
                    
                    {project.address && (
                      <div className="flex items-start gap-2 text-sm">
                        <MapPin className="h-4 w-4 text-muted-foreground mt-0.5" />
                        <span className="text-muted-foreground flex-shrink-0">{t("common.address")}:</span>
                        <span className="text-muted-foreground flex-1" data-testid={`text-project-address-${project.id}`}>
                          {project.address}
                        </span>
                      </div>
                    )}
                    
                    {project.description && (
                      <p className="text-sm text-muted-foreground line-clamp-2" data-testid={`text-project-description-${project.id}`}>
                        {project.description}
                      </p>
                    )}
                  </div>
                  
                  {/* Report Type Indicator */}
                  {project.reportTypeId && (() => {
                    const projectReportType = reportTypes?.find(rt => rt.id === project.reportTypeId);
                    return projectReportType && (
                      <div className="pt-2 border-t">
                        <div className="text-xs text-muted-foreground mb-1">Report Type:</div>
                        <div className="font-medium text-xs mb-1">{projectReportType.displayName}</div>
                        <div className="flex flex-wrap gap-1">
                          {projectReportType.usesScoring && <Badge variant="outline" className="text-xs" data-testid={`badge-scoring-${project.id}`}>Scoring</Badge>}
                          {projectReportType.requiresContacts && <Badge variant="outline" className="text-xs" data-testid={`badge-contacts-${project.id}`}>Contacts</Badge>}
                          {projectReportType.hasPhotoGallery && <Badge variant="outline" className="text-xs" data-testid={`badge-photos-${project.id}`}>Photos</Badge>}
                          {projectReportType.requiresAIAnalysis && <Badge variant="outline" className="text-xs" data-testid={`badge-ai-${project.id}`}>AI</Badge>}
                          {projectReportType.allowsScheduling && <Badge variant="outline" className="text-xs" data-testid={`badge-scheduling-${project.id}`}>Scheduling</Badge>}
                          {projectReportType.requiresProject && <Badge variant="outline" className="text-xs" data-testid={`badge-project-${project.id}`}>Requires Project</Badge>}
                        </div>
                      </div>
                    );
                  })()}
                  
                  {/* Project Action Buttons */}
                  <div className="grid grid-cols-2 gap-2 mt-4 pt-4 border-t">
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full"
                      onClick={() => setProjectActionDialog({ type: 'contacts', projectId: project.id })}
                      data-testid={`button-project-contacts-${project.id}`}
                    >
                      <Users className="h-4 w-4 mr-2" />
                      {t("nav.contacts")}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full"
                      onClick={() => setProjectActionDialog({ type: 'reports', projectId: project.id })}
                      data-testid={`button-project-reports-${project.id}`}
                    >
                      <FileText className="h-4 w-4 mr-2" />
                      {t("nav.surveys")}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full"
                      onClick={() => setProjectActionDialog({ type: 'schedule', projectId: project.id })}
                      data-testid={`button-project-schedule-${project.id}`}
                    >
                      <CalendarClock className="h-4 w-4 mr-2" />
                      {t("nav.schedule")}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full"
                      onClick={() => setProjectActionDialog({ type: 'documents', projectId: project.id })}
                      data-testid={`button-project-documents-${project.id}`}
                    >
                      <FolderOpen className="h-4 w-4 mr-2" />
                      {t("nav.documents")}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-12">
              <FolderKanban className="h-12 w-12 text-muted-foreground mb-4" />
              <h3 className="text-lg font-semibold mb-2">{t("projects.noProjects")}</h3>
              <p className="text-muted-foreground text-center">
                {t("projects.noProjectsDesc")}
              </p>
            </CardContent>
          </Card>
        )}

        {/* Delete Confirmation */}
        <AlertDialog open={!!deleteProject} onOpenChange={() => setDeleteProject(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{t("projects.deleteProject")}</AlertDialogTitle>
              <AlertDialogDescription>
                {t("projects.deleteConfirm")} "{deleteProject?.name}"? {t("projects.deleteConfirmDesc")}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel data-testid="button-cancel-delete">{t("common.cancel")}</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => deleteProject && deleteMutation.mutate(deleteProject.id)}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                data-testid="button-confirm-delete"
              >
                {t("common.delete")}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        {/* Project Action Dialogs */}
        <ProjectActionDialogs 
          projectActionDialog={projectActionDialog}
          setProjectActionDialog={setProjectActionDialog}
          t={t}
        />
      </div>
    </div>
  );
}

// Project Action Dialogs Component
function ProjectActionDialogs({ 
  projectActionDialog, 
  setProjectActionDialog, 
  t 
}: { 
  projectActionDialog: { type: 'contacts' | 'reports' | 'schedule' | 'documents' | null; projectId: string | null };
  setProjectActionDialog: (value: { type: 'contacts' | 'reports' | 'schedule' | 'documents' | null; projectId: string | null }) => void;
  t: any;
}) {
  const { toast } = useToast();
  const [addContactOpen, setAddContactOpen] = useState(false);
  const [selectedContactId, setSelectedContactId] = useState<string>("");
  const [requestDocumentOpen, setRequestDocumentOpen] = useState(false);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>("");

  const { data: contacts } = useQuery<any[]>({
    queryKey: [`/api/projects/${projectActionDialog.projectId}/contacts`],
    enabled: projectActionDialog.type === 'contacts' && !!projectActionDialog.projectId,
  });

  const { data: allContactsResponse } = useQuery<{ data: any[] }>({
    queryKey: ['/api/contacts'],
    enabled: addContactOpen,
  });
  
  const allContacts = allContactsResponse?.data || [];

  const addContactMutation = useMutation({
    mutationFn: async ({ contactId, projectId }: { contactId: string; projectId: string }) => {
      const contact = allContacts?.find(c => c.id === contactId);
      if (!contact) throw new Error("Contact not found");
      return apiRequest("PATCH", `/api/contacts/${contactId}`, {
        ...contact,
        projectId,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/projects/${projectActionDialog.projectId}/contacts`] });
      queryClient.invalidateQueries({ queryKey: ['/api/contacts'] });
      toast({ title: t("projects.contactAddedSuccess") });
      setAddContactOpen(false);
      setSelectedContactId("");
    },
    onError: () => {
      toast({ 
        title: t("projects.contactAddFailed"), 
        variant: "destructive" 
      });
    },
  });

  const handleAddContact = () => {
    if (selectedContactId && projectActionDialog.projectId) {
      addContactMutation.mutate({
        contactId: selectedContactId,
        projectId: projectActionDialog.projectId,
      });
    }
  };

  // Filter out contacts already in the project
  const availableContacts = allContacts?.filter(
    contact => !contacts?.some(pc => pc.id === contact.id)
  ) || [];

  const { data: reports } = useQuery<any[]>({
    queryKey: [`/api/projects/${projectActionDialog.projectId}/surveys`],
    enabled: projectActionDialog.type === 'reports' && !!projectActionDialog.projectId,
  });

  const { data: scheduled } = useQuery<any[]>({
    queryKey: [`/api/projects/${projectActionDialog.projectId}/scheduled-surveys`],
    enabled: projectActionDialog.type === 'schedule' && !!projectActionDialog.projectId,
  });

  const { data: documents } = useQuery<any[]>({
    queryKey: [`/api/projects/${projectActionDialog.projectId}/documents`],
    enabled: projectActionDialog.type === 'documents' && !!projectActionDialog.projectId,
  });

  const { data: documentTemplates } = useQuery<any[]>({
    queryKey: ['/api/document-templates'],
    enabled: requestDocumentOpen,
  });

  const requestableTemplates = documentTemplates?.filter((t: any) => t.isRequestable) || [];

  const requestDocumentMutation = useMutation({
    mutationFn: async ({ templateId, projectId }: { templateId: string; projectId: string }) => {
      return apiRequest("POST", `/api/projects/${projectId}/request-document`, {
        templateId,
      });
    },
    onSuccess: () => {
      toast({ title: t("projects.documentRequestSent") });
      setRequestDocumentOpen(false);
      setSelectedTemplateId("");
    },
    onError: () => {
      toast({ 
        title: t("projects.documentRequestFailed"), 
        variant: "destructive" 
      });
    },
  });

  const handleRequestDocument = () => {
    if (selectedTemplateId && projectActionDialog.projectId) {
      requestDocumentMutation.mutate({
        templateId: selectedTemplateId,
        projectId: projectActionDialog.projectId,
      });
    }
  };

  const handleClose = () => setProjectActionDialog({ type: null, projectId: null });

  return (
    <>
      {/* Contacts Dialog */}
      <Dialog open={projectActionDialog.type === 'contacts'} onOpenChange={handleClose}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <div className="flex items-start justify-between gap-4">
              <div className="flex-1">
                <DialogTitle>{t("nav.contacts")}</DialogTitle>
                <DialogDescription>
                  {t("projects.contactsDialogDesc")}
                </DialogDescription>
              </div>
              <Dialog open={addContactOpen} onOpenChange={setAddContactOpen}>
                <DialogTrigger asChild>
                  <Button size="sm" data-testid="button-add-contact-to-project">
                    <Plus className="h-4 w-4 mr-2" />
                    {t("projects.addContactToProject")}
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>{t("projects.addContactDialogTitle")}</DialogTitle>
                    <DialogDescription>
                      {t("projects.addContactDialogDesc")}
                    </DialogDescription>
                  </DialogHeader>
                  <div className="space-y-4">
                    <Select value={selectedContactId} onValueChange={setSelectedContactId}>
                      <SelectTrigger data-testid="select-contact">
                        <SelectValue placeholder={t("contacts.selectContact")} />
                      </SelectTrigger>
                      <SelectContent>
                        {availableContacts.length === 0 ? (
                          <div className="p-2 text-sm text-muted-foreground text-center">
                            {t("projects.noAvailableContacts")}
                          </div>
                        ) : (
                          availableContacts.map((contact: any) => (
                            <SelectItem key={contact.id} value={contact.id}>
                              {contact.name} ({contact.email})
                            </SelectItem>
                          ))
                        )}
                      </SelectContent>
                    </Select>
                  </div>
                  <DialogFooter>
                    <Button
                      variant="outline"
                      onClick={() => {
                        setAddContactOpen(false);
                        setSelectedContactId("");
                      }}
                      data-testid="button-cancel-add-contact"
                    >
                      Cancel
                    </Button>
                    <Button
                      onClick={handleAddContact}
                      disabled={!selectedContactId || addContactMutation.isPending}
                      data-testid="button-confirm-add-contact"
                    >
                      {addContactMutation.isPending ? t("common.saving") : t("projects.addContactToProject")}
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </div>
          </DialogHeader>
          <div className="max-h-[400px] overflow-y-auto">
            {contacts && contacts.length > 0 ? (
              <div className="space-y-2">
                {contacts.map((contact) => (
                  <Card key={contact.id}>
                    <CardContent className="p-4">
                      <p className="font-semibold">{contact.name}</p>
                      <p className="text-sm text-muted-foreground">{contact.email}</p>
                      {contact.phone && <p className="text-sm text-muted-foreground">{contact.phone}</p>}
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : (
              <p className="text-muted-foreground text-center py-8">{t("projects.noContactsForProject")}</p>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Reports Dialog */}
      <Dialog open={projectActionDialog.type === 'reports'} onOpenChange={handleClose}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{t("nav.surveys")}</DialogTitle>
            <DialogDescription>
              {t("projects.reportsDialogDesc")}
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-[400px] overflow-y-auto">
            {reports && reports.length > 0 ? (
              <div className="space-y-2">
                {reports.map((report) => (
                  <Card key={report.id}>
                    <CardContent className="p-4">
                      <div className="flex justify-between items-start">
                        <div>
                          <p className="font-semibold">Report #{report.id.substring(0, 8)}</p>
                          {report.date && (
                            <p className="text-sm text-muted-foreground">
                              {format(new Date(report.date), "PPP")}
                            </p>
                          )}
                          {report.status && (
                            <p className="text-sm capitalize">Status: {report.status}</p>
                          )}
                          {report.score !== null && (
                            <p className="text-sm">Score: {report.score}%</p>
                          )}
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : (
              <p className="text-muted-foreground text-center py-8">{t("projects.noReportsForProject")}</p>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Schedule Dialog */}
      <Dialog open={projectActionDialog.type === 'schedule'} onOpenChange={handleClose}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{t("nav.schedule")}</DialogTitle>
            <DialogDescription>
              {t("projects.scheduleDialogDesc")}
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-[400px] overflow-y-auto">
            {scheduled && scheduled.length > 0 ? (
              <div className="space-y-2">
                {scheduled.map((item) => (
                  <Card key={item.id}>
                    <CardContent className="p-4">
                      <div className="flex justify-between items-center">
                        <div>
                          <p className="font-semibold">{format(new Date(item.scheduledDate), "PPP")}</p>
                          <p className="text-sm text-muted-foreground">
                            {item.surveyId ? t("projects.statusCompleted") : t("projects.statusPending")}
                          </p>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : (
              <p className="text-muted-foreground text-center py-8">{t("projects.noScheduleForProject")}</p>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Documents Dialog */}
      <Dialog open={projectActionDialog.type === 'documents'} onOpenChange={handleClose}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <div className="flex items-start justify-between gap-4">
              <div className="flex-1">
                <DialogTitle>{t("nav.documents")}</DialogTitle>
                <DialogDescription>
                  {t("projects.documentsDialogDesc")}
                </DialogDescription>
              </div>
              <Dialog open={requestDocumentOpen} onOpenChange={setRequestDocumentOpen}>
                <DialogTrigger asChild>
                  <Button size="sm" data-testid="button-request-document">
                    <Plus className="h-4 w-4 mr-2" />
                    {t("projects.requestDocument")}
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>{t("projects.requestDocumentDialogTitle")}</DialogTitle>
                    <DialogDescription>
                      {t("projects.requestDocumentDialogDesc")}
                    </DialogDescription>
                  </DialogHeader>
                  <div className="space-y-4">
                    <Select value={selectedTemplateId} onValueChange={setSelectedTemplateId}>
                      <SelectTrigger data-testid="select-document-template">
                        <SelectValue placeholder={t("projects.requestDocumentDialogDesc")} />
                      </SelectTrigger>
                      <SelectContent>
                        {requestableTemplates.length === 0 ? (
                          <div className="p-2 text-sm text-muted-foreground text-center">
                            {t("projects.noRequestableTemplates")}
                          </div>
                        ) : (
                          requestableTemplates.map((template: any) => (
                            <SelectItem key={template.id} value={template.id}>
                              {template.name}
                            </SelectItem>
                          ))
                        )}
                      </SelectContent>
                    </Select>
                  </div>
                  <DialogFooter>
                    <Button
                      variant="outline"
                      onClick={() => {
                        setRequestDocumentOpen(false);
                        setSelectedTemplateId("");
                      }}
                      data-testid="button-cancel-request-document"
                    >
                      Cancel
                    </Button>
                    <Button
                      onClick={handleRequestDocument}
                      disabled={!selectedTemplateId || requestDocumentMutation.isPending}
                      data-testid="button-confirm-request-document"
                    >
                      {requestDocumentMutation.isPending ? t("projects.sending") : t("projects.sendRequest")}
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </div>
          </DialogHeader>
          <div className="max-h-[400px] overflow-y-auto">
            {documents && documents.length > 0 ? (
              <div className="space-y-2">
                {documents.map((doc) => (
                  <Card key={doc.id}>
                    <CardContent className="p-4">
                      <div className="flex justify-between items-center">
                        <div>
                          <p className="font-semibold">{doc.filename}</p>
                          {doc.uploadedAt && (
                            <p className="text-sm text-muted-foreground">
                              {format(new Date(doc.uploadedAt), "PPP")}
                            </p>
                          )}
                        </div>
                        {doc.status && (
                          <span className="text-sm px-2 py-1 rounded bg-muted">
                            {doc.status}
                          </span>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : (
              <p className="text-muted-foreground text-center py-8">{t("projects.noDocumentsForProject")}</p>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
