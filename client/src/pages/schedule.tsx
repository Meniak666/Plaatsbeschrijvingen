import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { 
  Plus, 
  Building2, 
  ClipboardList, 
  User, 
  MapPin, 
  CheckCircle2,
  Circle,
  Calendar as CalendarIcon,
  Map
} from "lucide-react";
import { useTranslation } from "react-i18next";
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
import { 
  insertScheduledSurveySchema, 
  type ScheduledSurvey, 
  type InsertScheduledSurvey, 
  type Client, 
  type SurveyTemplate 
} from "@shared/schema";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Badge } from "@/components/ui/badge";
import { format } from "date-fns";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import ScheduleMapView from "@/components/ScheduleMapView";

type Project = {
  id: string;
  name: string;
  address: string | null;
  latitude: string | null;
  longitude: string | null;
};

type ScheduledSurveyWithRelations = ScheduledSurvey & {
  client?: Client;
  template?: SurveyTemplate;
  project?: Project;
};

type DateFilter = 'all' | 'today' | 'next-week' | 'next-month';

export default function Schedule() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [dateFilter, setDateFilter] = useState<DateFilter>('all');
  const [showCompleted, setShowCompleted] = useState(true);
  const [activeTab, setActiveTab] = useState('list');
  const { toast } = useToast();

  const { data: scheduledSurveys, isLoading } = useQuery<ScheduledSurveyWithRelations[]>({
    queryKey: dateFilter === 'all' && showCompleted 
      ? ["/api/scheduled-surveys"]
      : ["/api/scheduled-surveys", `?dateFilter=${dateFilter}&showCompleted=${showCompleted}`],
  });

  const { data: clients } = useQuery<Client[]>({
    queryKey: ["/api/clients"],
  });

  const { data: templates } = useQuery<SurveyTemplate[]>({
    queryKey: ["/api/templates"],
  });

  const { data: projects } = useQuery<Project[]>({
    queryKey: ["/api/projects"],
  });

  const form = useForm<InsertScheduledSurvey>({
    resolver: zodResolver(insertScheduledSurveySchema),
    defaultValues: {
      templateId: "",
      clientId: "",
      projectId: "",
      scheduledDate: new Date(),
      assignedUserId: "",
      status: "pending",
    },
  });

  const createMutation = useMutation({
    mutationFn: (data: InsertScheduledSurvey) =>
      apiRequest("POST", "/api/scheduled-surveys", data),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["/api/scheduled-surveys"] });
      queryClient.invalidateQueries({ queryKey: ["/api/stats"] });
      // Invalidate project-specific queries if a project was selected
      if (variables.projectId) {
        queryClient.invalidateQueries({ queryKey: [`/api/projects/${variables.projectId}/scheduled-surveys`] });
      }
      toast({ title: t("schedule.reportScheduled") });
      setOpen(false);
      form.reset();
    },
  });

  const toggleCompletionMutation = useMutation({
    mutationFn: ({ id, projectId }: { id: string; projectId?: string }) =>
      apiRequest("POST", `/api/scheduled-surveys/${id}/toggle-completion`, {}),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["/api/scheduled-surveys"] });
      // Invalidate project-specific queries to keep project dialogs in sync
      if (variables.projectId) {
        queryClient.invalidateQueries({ 
          queryKey: [`/api/projects/${variables.projectId}/scheduled-surveys`] 
        });
      }
      toast({ title: "Status updated successfully" });
    },
  });

  const onSubmit = (data: InsertScheduledSurvey) => {
    // Convert empty strings to undefined for optional fields
    const cleanedData = {
      ...data,
      projectId: data.projectId || undefined,
      assignedUserId: data.assignedUserId || undefined,
    };
    createMutation.mutate(cleanedData);
  };

  const handleToggleCompletion = (id: string, projectId?: string) => {
    toggleCompletionMutation.mutate({ id, projectId });
  };

  const getStatusColor = (survey: ScheduledSurveyWithRelations) => {
    if (survey.completedAt || survey.status === 'completed') {
      return "bg-chart-2 text-white";
    }
    return "bg-chart-3 text-white";
  };

  const filteredSurveys = scheduledSurveys || [];

  return (
    <div className="flex-1 overflow-auto">
      <div className="max-w-7xl mx-auto p-6 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-4xl font-semibold" data-testid="text-page-title">
              {t("schedule.title")}
            </h1>
            <p className="text-muted-foreground mt-2">
              {t("schedule.description")}
            </p>
          </div>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button data-testid="button-schedule-survey">
                <Plus className="h-4 w-4 mr-2" />
                {t("schedule.scheduleReport")}
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{t("schedule.scheduleReportDialog")}</DialogTitle>
                <DialogDescription>
                  {t("schedule.createScheduledReport")}
                </DialogDescription>
              </DialogHeader>
              <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                  <FormField
                    control={form.control}
                    name="templateId"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t("schedule.reportTemplate")}</FormLabel>
                        <Select onValueChange={field.onChange} value={field.value}>
                          <FormControl>
                            <SelectTrigger data-testid="select-template">
                              <SelectValue placeholder={t("schedule.selectTemplate")} />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {templates?.map((template) => (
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
                    name="clientId"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t("common.client")}</FormLabel>
                        <Select onValueChange={field.onChange} value={field.value}>
                          <FormControl>
                            <SelectTrigger data-testid="select-client">
                              <SelectValue placeholder={t("projects.selectClient")} />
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
                    name="projectId"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t("projects.project")} (Optional)</FormLabel>
                        <Select onValueChange={field.onChange} value={field.value || ""}>
                          <FormControl>
                            <SelectTrigger data-testid="select-project">
                              <SelectValue placeholder="Select a project (optional)" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {projects?.map((project) => (
                              <SelectItem key={project.id} value={project.id}>
                                {project.name}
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
                    name="scheduledDate"
                    render={({ field }) => {
                      // Convert ISO string to datetime-local format (YYYY-MM-DDTHH:mm)
                      const getDatetimeLocalValue = (value: string | undefined) => {
                        if (!value) return "";
                        try {
                          const date = new Date(value);
                          if (isNaN(date.getTime())) return "";
                          // Convert to local timezone and format for datetime-local input
                          const offset = date.getTimezoneOffset();
                          const localDate = new Date(date.getTime() - offset * 60 * 1000);
                          return localDate.toISOString().slice(0, 16);
                        } catch {
                          return "";
                        }
                      };

                      return (
                        <FormItem>
                          <FormLabel>{t("schedule.scheduledDateTime")}</FormLabel>
                          <FormControl>
                            <Input
                              type="datetime-local"
                              value={getDatetimeLocalValue(field.value)}
                              onChange={(e) => {
                                const value = e.target.value;
                                if (value) {
                                  // Convert from datetime-local to ISO string
                                  field.onChange(new Date(value).toISOString());
                                } else {
                                  field.onChange("");
                                }
                              }}
                              data-testid="input-scheduled-date"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      );
                    }}
                  />
                  <FormField
                    control={form.control}
                    name="assignedUserId"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t("schedule.assignedTo")}</FormLabel>
                        <FormControl>
                          <Input
                            placeholder={t("schedule.assignedUserPlaceholder")}
                            {...field}
                            value={field.value || ""}
                            data-testid="input-assigned-user"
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
                      onClick={() => {
                        setOpen(false);
                        form.reset();
                      }}
                      data-testid="button-cancel"
                    >
                      {t("common.cancel")}
                    </Button>
                    <Button
                      type="submit"
                      disabled={createMutation.isPending}
                      data-testid="button-save-schedule"
                    >
                      {createMutation.isPending ? t("schedule.scheduling") : t("schedule.scheduleReport")}
                    </Button>
                  </DialogFooter>
                </form>
              </Form>
            </DialogContent>
          </Dialog>
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList>
            <TabsTrigger value="list" data-testid="tab-list">
              <ClipboardList className="h-4 w-4 mr-2" />
              List View
            </TabsTrigger>
            <TabsTrigger value="map" data-testid="tab-map">
              <Map className="h-4 w-4 mr-2" />
              Map View
            </TabsTrigger>
          </TabsList>

          <TabsContent value="list" className="space-y-4">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between gap-4 flex-wrap">
                  <CardTitle>Scheduled Reports</CardTitle>
                  <div className="flex items-center gap-4 flex-wrap">
                    <div className="flex items-center gap-2">
                      <Label htmlFor="show-completed">Show Completed</Label>
                      <Switch
                        id="show-completed"
                        checked={showCompleted}
                        onCheckedChange={setShowCompleted}
                        data-testid="switch-show-completed"
                      />
                    </div>
                    <Select value={dateFilter} onValueChange={(value) => setDateFilter(value as DateFilter)}>
                      <SelectTrigger className="w-[180px]" data-testid="select-date-filter">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Dates</SelectItem>
                        <SelectItem value="today">Today</SelectItem>
                        <SelectItem value="next-week">Next 7 Days</SelectItem>
                        <SelectItem value="next-month">Next 30 Days</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                {isLoading ? (
                  <div className="text-center py-8 text-muted-foreground">
                    Loading...
                  </div>
                ) : filteredSurveys.length > 0 ? (
                  <div className="space-y-3">
                    {filteredSurveys.map((survey) => (
                      <Card
                        key={survey.id}
                        className="hover-elevate"
                        data-testid={`scheduled-survey-${survey.id}`}
                      >
                        <CardContent className="p-4">
                          <div className="flex items-start justify-between gap-4">
                            <div className="flex-1 min-w-0 space-y-2">
                              <div className="flex items-center gap-2">
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  onClick={() => handleToggleCompletion(survey.id, survey.project?.id)}
                                  data-testid={`button-toggle-${survey.id}`}
                                  className="h-6 w-6"
                                >
                                  {survey.completedAt || survey.status === 'completed' ? (
                                    <CheckCircle2 className="h-5 w-5 text-chart-2" />
                                  ) : (
                                    <Circle className="h-5 w-5 text-muted-foreground" />
                                  )}
                                </Button>
                                <div className="flex items-center gap-2 flex-wrap">
                                  <CalendarIcon className="h-4 w-4 text-muted-foreground" />
                                  <span className="font-medium">
                                    {format(new Date(survey.scheduledDate), "MMM d, yyyy 'at' h:mm a")}
                                  </span>
                                  <Badge className={getStatusColor(survey)} variant="secondary">
                                    {survey.completedAt || survey.status === 'completed' ? 'Completed' : 'Pending'}
                                  </Badge>
                                </div>
                              </div>
                              
                              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                                <div className="flex items-center gap-2">
                                  <ClipboardList className="h-4 w-4 text-muted-foreground" />
                                  <span className="text-sm truncate">{survey.template?.name}</span>
                                </div>
                                <div className="flex items-center gap-2">
                                  <Building2 className="h-4 w-4 text-muted-foreground" />
                                  <span className="text-sm truncate">{survey.client?.name}</span>
                                </div>
                                {survey.project && (
                                  <div className="flex items-center gap-2">
                                    <MapPin className="h-4 w-4 text-muted-foreground" />
                                    <span className="text-sm truncate">{survey.project.name}</span>
                                  </div>
                                )}
                                {survey.assignedUserId && (
                                  <div className="flex items-center gap-2">
                                    <User className="h-4 w-4 text-muted-foreground" />
                                    <span className="text-sm truncate">{survey.assignedUserId}</span>
                                  </div>
                                )}
                              </div>

                              {survey.completedAt && (
                                <div className="text-xs text-muted-foreground">
                                  Completed on {format(new Date(survey.completedAt), "MMM d, yyyy 'at' h:mm a")}
                                  {survey.completedBy && ` by ${survey.completedBy}`}
                                </div>
                              )}
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-12 text-muted-foreground">
                    <ClipboardList className="h-12 w-12 mx-auto mb-4 opacity-50" />
                    <p className="text-lg font-medium mb-1">No scheduled reports</p>
                    <p className="text-sm">
                      {!showCompleted 
                        ? "All reports are completed. Toggle 'Show Completed' to see them."
                        : "Schedule your first report to get started."
                      }
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="map" className="space-y-4">
            <ScheduleMapView surveys={filteredSurveys} />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
