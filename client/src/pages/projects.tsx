import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Plus, FolderKanban, MapPin, FileText, Edit, Trash2, Building2, ClipboardList, Calendar, Users, CalendarClock, FolderOpen } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar as CalendarComponent } from "@/components/ui/calendar";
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
import { insertProjectSchema, type InsertProject, type Client, type SurveyTemplate } from "@shared/schema";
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
  startDate: Date | null;
  endDate: Date | null;
  clientId: string;
  templateId: string | null;
  scheduleType: string | null;
  scheduleCount: number | null;
  createdAt: Date;
  client?: Client;
  template?: SurveyTemplate;
};

export default function Projects() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [deleteProject, setDeleteProject] = useState<Project | null>(null);
  const { toast } = useToast();

  const { data: projects, isLoading } = useQuery<Project[]>({
    queryKey: ["/api/projects"],
  });

  const { data: clients } = useQuery<Client[]>({
    queryKey: ["/api/clients"],
  });

  const { data: templates } = useQuery<SurveyTemplate[]>({
    queryKey: ["/api/templates"],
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
      templateId: "",
      scheduleType: "none",
      scheduleCount: undefined,
    },
  });

  const scheduleType = form.watch("scheduleType");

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
    // Convert empty strings to null for optional fields
    const cleanData = {
      ...data,
      number: data.number || null,
      description: data.description || null,
      address: data.address || null,
      startDate: data.startDate || null,
      endDate: data.endDate || null,
      templateId: data.templateId || null,
      scheduleType: data.scheduleType || "none",
      scheduleCount: data.scheduleType === "fixed" ? data.scheduleCount || null : null,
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
      templateId: project.templateId || "",
      scheduleType: project.scheduleType || "none",
      scheduleCount: project.scheduleCount || undefined,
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
                          <SelectContent>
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
                    name="templateId"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t("projects.template")}</FormLabel>
                        <Select onValueChange={field.onChange} value={field.value || undefined}>
                          <FormControl>
                            <SelectTrigger data-testid="select-project-template">
                              <SelectValue placeholder={t("projects.selectTemplate")} />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {templates?.map((template) => (
                              <SelectItem key={template.id} value={template.id} data-testid={`option-template-${template.id}`}>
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
                    name="address"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t("common.address")}</FormLabel>
                        <FormControl>
                          <Input placeholder="123 Main St, City, State 12345" {...field} value={field.value ?? ""} data-testid="input-project-address" />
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
                  
                  {/* Project Action Buttons */}
                  <div className="grid grid-cols-2 gap-2 mt-4 pt-4 border-t">
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full"
                      data-testid={`button-project-contacts-${project.id}`}
                    >
                      <Users className="h-4 w-4 mr-2" />
                      {t("nav.contacts")}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full"
                      data-testid={`button-project-reports-${project.id}`}
                    >
                      <FileText className="h-4 w-4 mr-2" />
                      {t("nav.surveys")}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full"
                      data-testid={`button-project-schedule-${project.id}`}
                    >
                      <CalendarClock className="h-4 w-4 mr-2" />
                      {t("nav.schedule")}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full"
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
      </div>
    </div>
  );
}
