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
  Map,
  Trash,
  Filter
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
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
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
import { cn } from "@/lib/utils";
import ScheduleMapView from "@/components/ScheduleMapView";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
  DropdownMenuCheckboxItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";

type Project = {
  id: string;
  name: string;
  number: string | null;
  address: string | null;
  latitude: string | null;
  longitude: string | null;
  vgpEnabled: boolean | null;
  vgpDate: string | null;
  pidDate: string | null;
};

type ScheduledSurveyWithRelations = ScheduledSurvey & {
  client?: Client;
  template?: SurveyTemplate;
  project?: Project;
};

type DateFilter = 'all' | 'today' | 'tomorrow' | 'next-week' | 'next-month';

export default function Schedule() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [dateFilter, setDateFilter] = useState<DateFilter>('all');
  const [showCompleted, setShowCompleted] = useState(true);
  const [activeTab, setActiveTab] = useState('list');
  const [selectedSurveyIds, setSelectedSurveyIds] = useState<string[]>([]);
  const [assignUserOpen, setAssignUserOpen] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState<string>("");
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(undefined);
  const [selectedClientIds, setSelectedClientIds] = useState<string[]>([]);
  const { toast } = useToast();

  // Helper function to check if a survey is a VGP survey
  const isVGPSurvey = (survey: ScheduledSurveyWithRelations): boolean => {
    if (!survey.project?.vgpEnabled || !survey.project?.vgpDate) {
      return false;
    }
    // Compare dates (ignoring time)
    const surveyDate = new Date(survey.scheduledDate).toDateString();
    const vgpDate = new Date(survey.project.vgpDate).toDateString();
    return surveyDate === vgpDate;
  };

  // Helper function to check if a survey is a PID survey
  const isPIDSurvey = (survey: ScheduledSurveyWithRelations): boolean => {
    if (!survey.project?.pidDate) {
      return false;
    }
    // Compare dates (ignoring time)
    const surveyDate = new Date(survey.scheduledDate).toDateString();
    const pidDate = new Date(survey.project.pidDate).toDateString();
    return surveyDate === pidDate;
  };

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

  // Fetch ALL projects for VGP mapping (uses dedicated endpoint)
  const { data: projects = [] } = useQuery<Project[]>({
    queryKey: ["/api/projects/all"],
  });

  const { data: users } = useQuery<any[]>({
    queryKey: ["/api/users"],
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

  const updateStatusMutation = useMutation({
    mutationFn: ({ id, surveyStatus }: { id: string; surveyStatus: string | null }) =>
      apiRequest("PATCH", `/api/scheduled-surveys/${id}`, { surveyStatus }),
    onSuccess: () => {
      // Invalidate all scheduled surveys queries
      queryClient.invalidateQueries({ 
        predicate: (query) => {
          const key = query.queryKey[0];
          return typeof key === 'string' && 
            (key.includes('/api/scheduled-surveys') || key.includes('/api/projects'));
        }
      });
      toast({ title: "Survey status updated successfully" });
    },
  });

  const reassignSurveyMutation = useMutation({
    mutationFn: ({ id, assignedUserId }: { id: string; assignedUserId: string | null }) =>
      apiRequest("PATCH", `/api/scheduled-surveys/${id}`, { assignedUserId }),
    onSuccess: () => {
      // Invalidate all scheduled surveys queries
      queryClient.invalidateQueries({ 
        predicate: (query) => {
          const key = query.queryKey[0];
          return typeof key === 'string' && 
            (key.includes('/api/scheduled-surveys') || key.includes('/api/projects'));
        }
      });
      toast({ title: "Survey reassigned successfully" });
    },
  });

  const deleteSurveyMutation = useMutation({
    mutationFn: (id: string) => apiRequest("DELETE", `/api/scheduled-surveys/${id}`),
    onSuccess: () => {
      // Invalidate all scheduled surveys queries
      queryClient.invalidateQueries({ 
        predicate: (query) => {
          const key = query.queryKey[0];
          return typeof key === 'string' && 
            (key.includes('/api/scheduled-surveys') || key.includes('/api/projects'));
        }
      });
      toast({ title: "Survey deleted successfully" });
    },
    onError: (error) => {
      console.error("Delete error:", error);
      toast({ 
        title: "Failed to delete survey",
        variant: "destructive"
      });
    },
  });

  const pushToNextWeekMutation = useMutation({
    mutationFn: (id: string) => apiRequest("POST", `/api/scheduled-surveys/${id}/push-to-next-week`),
    onSuccess: () => {
      // Invalidate all scheduled surveys queries
      queryClient.invalidateQueries({ 
        predicate: (query) => {
          const key = query.queryKey[0];
          return typeof key === 'string' && 
            (key.includes('/api/scheduled-surveys') || key.includes('/api/projects'));
        }
      });
      toast({ 
        title: "Survey pushed to next week",
        description: "All related surveys have been shifted forward by one week."
      });
    },
    onError: (error) => {
      console.error("Push to next week error:", error);
      toast({ 
        title: "Failed to push survey to next week",
        variant: "destructive"
      });
    },
  });

  const rescheduleSurveyMutation = useMutation({
    mutationFn: ({ id, newDate }: { id: string; newDate: Date }) => 
      apiRequest("POST", `/api/scheduled-surveys/${id}/reschedule`, { newDate: newDate.toISOString() }),
    onSuccess: () => {
      // Invalidate all scheduled surveys queries
      queryClient.invalidateQueries({ 
        predicate: (query) => {
          const key = query.queryKey[0];
          return typeof key === 'string' && 
            (key.includes('/api/scheduled-surveys') || key.includes('/api/projects'));
        }
      });
      toast({ 
        title: "Survey rescheduled",
        description: "All related surveys have been adjusted accordingly."
      });
    },
    onError: (error) => {
      console.error("Reschedule error:", error);
      toast({ 
        title: "Failed to reschedule survey",
        variant: "destructive"
      });
    },
  });

  const endProjectMutation = useMutation({
    mutationFn: (projectId: string) => apiRequest("POST", `/api/projects/${projectId}/end-project`),
    onSuccess: (data: any) => {
      // Invalidate all scheduled surveys and projects queries
      queryClient.invalidateQueries({ 
        predicate: (query) => {
          const key = query.queryKey[0];
          return typeof key === 'string' && 
            (key.includes('/api/scheduled-surveys') || key.includes('/api/projects'));
        }
      });
      toast({ 
        title: "Project ended",
        description: `Removed ${data.deletedSurveys} future surveys and created PID survey.`
      });
    },
    onError: (error) => {
      console.error("End project error:", error);
      toast({ 
        title: "Failed to end project",
        variant: "destructive"
      });
    },
  });

  const assignUserMutation = useMutation({
    mutationFn: async ({ surveyIds, userId, scheduledDate }: { surveyIds: string[]; userId: string; scheduledDate?: string }) => {
      // Use bulk assign endpoint
      return apiRequest("POST", "/api/scheduled-surveys/bulk-assign", {
        surveyIds,
        assignedUserId: userId,
        scheduledDate
      });
    },
    onSuccess: () => {
      // Invalidate all scheduled surveys queries
      queryClient.invalidateQueries({ 
        predicate: (query) => {
          const key = query.queryKey[0];
          return typeof key === 'string' && 
            (key.includes('/api/scheduled-surveys') || key.includes('/api/projects'));
        }
      });
      toast({ title: `Assigned ${selectedSurveyIds.length} survey(s) to user successfully` });
      setSelectedSurveyIds([]);
      setAssignUserOpen(false);
      setSelectedUserId("");
      setSelectedDate(undefined);
    },
    onError: () => {
      toast({ 
        title: "Assignment failed",
        variant: "destructive"
      });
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

  const handleStatusChange = (id: string, surveyStatus: string | null) => {
    updateStatusMutation.mutate({ id, surveyStatus });
  };

  const handleReassign = (id: string, assignedUserId: string | null) => {
    reassignSurveyMutation.mutate({ id, assignedUserId });
  };

  const handleDelete = (id: string) => {
    deleteSurveyMutation.mutate(id);
  };

  const getStatusColor = (surveyStatus: string | null | undefined) => {
    switch (surveyStatus) {
      case 'ok':
        return 'bg-chart-2/10 border-chart-2/30';
      case 'need_to_call':
        return 'bg-amber-500/10 border-amber-500/30';
      case 'no_activity':
        return 'bg-destructive/10 border-destructive/30';
      default:
        return '';
    }
  };

  const handleToggleSelection = (surveyId: string) => {
    setSelectedSurveyIds(prev => 
      prev.includes(surveyId) 
        ? prev.filter(id => id !== surveyId)
        : [...prev, surveyId]
    );
  };

  const handleAssignToUser = () => {
    if (!selectedUserId) {
      toast({ 
        title: "Please select a user",
        variant: "destructive"
      });
      return;
    }
    if (!selectedDate) {
      toast({ 
        title: "Please select a date",
        variant: "destructive"
      });
      return;
    }
    assignUserMutation.mutate({ 
      surveyIds: selectedSurveyIds, 
      userId: selectedUserId,
      scheduledDate: selectedDate.toISOString()
    });
  };

  const handleToggleClientFilter = (clientId: string) => {
    setSelectedClientIds(prev => 
      prev.includes(clientId) 
        ? prev.filter(id => id !== clientId)
        : [...prev, clientId]
    );
  };

  // Filter out surveys that are assigned to users - those appear in user agendas
  let filteredSurveys = (scheduledSurveys || []).filter(survey => !survey.assignedUserId);
  
  // Apply client filter
  if (selectedClientIds.length > 0) {
    filteredSurveys = filteredSurveys.filter(survey => 
      survey.clientId && selectedClientIds.includes(survey.clientId)
    );
  }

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
                              value={getDatetimeLocalValue(field.value as any)}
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
                    {selectedSurveyIds.length >= 2 && (
                      <Dialog open={assignUserOpen} onOpenChange={setAssignUserOpen}>
                        <DialogTrigger asChild>
                          <Button variant="default" data-testid="button-add-to-user">
                            <User className="h-4 w-4 mr-2" />
                            Add to User ({selectedSurveyIds.length})
                          </Button>
                        </DialogTrigger>
                        <DialogContent>
                          <DialogHeader>
                            <DialogTitle>Assign to User</DialogTitle>
                            <DialogDescription>
                              Assign {selectedSurveyIds.length} selected survey(s) to a user
                            </DialogDescription>
                          </DialogHeader>
                          <div className="space-y-4 py-4">
                            <div className="space-y-2">
                              <Label>Select User</Label>
                              <Select value={selectedUserId} onValueChange={setSelectedUserId}>
                                <SelectTrigger data-testid="select-user">
                                  <SelectValue placeholder="Select a user" />
                                </SelectTrigger>
                                <SelectContent>
                                  {users?.map((user) => (
                                    <SelectItem key={user.id} value={user.id}>
                                      {user.name} ({user.email})
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                            
                            <div className="space-y-2">
                              <Label>Select Date</Label>
                              <Popover>
                                <PopoverTrigger asChild>
                                  <Button
                                    variant="outline"
                                    className={cn(
                                      "w-full justify-start text-left font-normal",
                                      !selectedDate && "text-muted-foreground"
                                    )}
                                    data-testid="button-date-picker"
                                  >
                                    <CalendarIcon className="mr-2 h-4 w-4" />
                                    {selectedDate ? format(selectedDate, "PPP") : "Pick a date"}
                                  </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-auto p-0" data-testid="popover-calendar">
                                  <Calendar
                                    mode="single"
                                    selected={selectedDate}
                                    onSelect={setSelectedDate}
                                    initialFocus
                                  />
                                </PopoverContent>
                              </Popover>
                            </div>
                          </div>
                          <DialogFooter>
                            <Button 
                              variant="outline" 
                              onClick={() => setAssignUserOpen(false)}
                              data-testid="button-cancel-assign"
                            >
                              Cancel
                            </Button>
                            <Button 
                              onClick={handleAssignToUser}
                              disabled={assignUserMutation.isPending}
                              data-testid="button-confirm-assign"
                            >
                              {assignUserMutation.isPending ? "Assigning..." : "Assign"}
                            </Button>
                          </DialogFooter>
                        </DialogContent>
                      </Dialog>
                    )}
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
                        <SelectItem value="tomorrow">Tomorrow</SelectItem>
                        <SelectItem value="next-week">Next 7 Days</SelectItem>
                        <SelectItem value="next-month">Next 30 Days</SelectItem>
                      </SelectContent>
                    </Select>
                    <Popover>
                      <PopoverTrigger asChild>
                        <Button variant="outline" data-testid="button-client-filter">
                          <Filter className="h-4 w-4 mr-2" />
                          Clients {selectedClientIds.length > 0 && `(${selectedClientIds.length})`}
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent align="end" className="w-56">
                        <div className="space-y-4">
                          <h4 className="font-medium text-sm">Filter by Client</h4>
                          <div className="space-y-2">
                            {clients && clients.length > 0 ? (
                              clients.map((client) => (
                                <div key={client.id} className="flex items-center space-x-2">
                                  <Checkbox
                                    id={`client-${client.id}`}
                                    checked={selectedClientIds.includes(client.id)}
                                    onCheckedChange={() => handleToggleClientFilter(client.id)}
                                    data-testid={`checkbox-client-${client.id}`}
                                  />
                                  <label
                                    htmlFor={`client-${client.id}`}
                                    className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 cursor-pointer"
                                  >
                                    {client.name}
                                  </label>
                                </div>
                              ))
                            ) : (
                              <div className="text-sm text-muted-foreground">
                                No clients available
                              </div>
                            )}
                          </div>
                        </div>
                      </PopoverContent>
                    </Popover>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                {isLoading ? (
                  <div className="text-center py-8 text-muted-foreground">
                    Loading...
                  </div>
                ) : filteredSurveys.length > 0 ? (
                  <div className="space-y-2">
                    {filteredSurveys.map((survey) => (
                      <div
                        key={survey.id}
                        className={`flex items-center gap-3 p-3 rounded-md border hover-elevate cursor-pointer ${
                          selectedSurveyIds.includes(survey.id) ? 'bg-accent' : ''
                        } ${getStatusColor(survey.surveyStatus)}`}
                        onClick={() => handleToggleSelection(survey.id)}
                        data-testid={`scheduled-survey-${survey.id}`}
                      >
                        <input
                          type="checkbox"
                          checked={selectedSurveyIds.includes(survey.id)}
                          onChange={() => handleToggleSelection(survey.id)}
                          className="h-4 w-4"
                          data-testid={`checkbox-survey-${survey.id}`}
                          onClick={(e) => e.stopPropagation()}
                        />
                        
                        <div className="flex-1 grid grid-cols-1 sm:grid-cols-3 gap-2 items-center text-sm">
                          <div className="truncate font-medium">
                            {isVGPSurvey(survey) && 'VGP - '}
                            {isPIDSurvey(survey) && 'PID - '}
                            {survey.project?.name || 'N/A'}
                          </div>
                          
                          <div className="truncate text-muted-foreground">
                            {survey.project?.address || 'N/A'}
                          </div>
                          
                          <div className="flex items-center gap-2">
                            <CalendarIcon className="h-4 w-4 text-muted-foreground" />
                            <span className="font-medium">
                              {format(new Date(survey.scheduledDate), "MMM d, yyyy")}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                          {survey.surveyStatus === "no_activity" && survey.projectId && (
                            <>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  endProjectMutation.mutate(survey.projectId!);
                                }}
                                disabled={endProjectMutation.isPending}
                                data-testid={`button-end-project-${survey.id}`}
                              >
                                Project Ended
                              </Button>
                              <Popover>
                                <PopoverTrigger asChild>
                                  <Button
                                    variant="default"
                                    size="sm"
                                    data-testid={`button-reschedule-${survey.id}`}
                                  >
                                    <CalendarIcon className="h-4 w-4 mr-1" />
                                    Reschedule
                                  </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-auto p-0" align="start">
                                  <Calendar
                                    mode="single"
                                    selected={new Date(survey.scheduledDate)}
                                    onSelect={(date) => {
                                      if (date) {
                                        rescheduleSurveyMutation.mutate({ id: survey.id, newDate: date });
                                      }
                                    }}
                                    disabled={(date) => date < new Date()}
                                    initialFocus
                                  />
                                </PopoverContent>
                              </Popover>
                              <Button
                                variant="destructive"
                                size="sm"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDelete(survey.id);
                                }}
                                disabled={deleteSurveyMutation.isPending}
                                data-testid={`button-delete-${survey.id}`}
                              >
                                <Trash className="h-4 w-4 mr-1" />
                                Delete
                              </Button>
                            </>
                          )}
                          
                          <Select
                            value={survey.assignedUserId || "unassigned"}
                            onValueChange={(value) => {
                              const newUserId = value === "unassigned" ? null : value;
                              handleReassign(survey.id, newUserId);
                            }}
                          >
                            <SelectTrigger 
                              className="h-8 w-[120px]"
                              data-testid={`select-assign-${survey.id}`}
                            >
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="unassigned">Unassigned</SelectItem>
                              {users?.map((user) => (
                                <SelectItem key={user.id} value={user.id}>
                                  {user.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>

                          <Select
                            value={survey.surveyStatus || "none"}
                            onValueChange={(value) => {
                              const newStatus = value === "none" ? null : value;
                              handleStatusChange(survey.id, newStatus);
                            }}
                          >
                            <SelectTrigger 
                              className="h-8 w-[130px]"
                              data-testid={`select-status-${survey.id}`}
                            >
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="none">No Status</SelectItem>
                              <SelectItem value="ok">OK</SelectItem>
                              <SelectItem value="need_to_call">Need to Call</SelectItem>
                              <SelectItem value="no_activity">No Activity</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      </div>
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
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between gap-4 flex-wrap">
                  <CardTitle>Map View</CardTitle>
                  <div className="flex items-center gap-4 flex-wrap">
                    {selectedSurveyIds.length >= 1 && (
                      <Dialog open={assignUserOpen} onOpenChange={setAssignUserOpen}>
                        <DialogTrigger asChild>
                          <Button variant="default" data-testid="button-add-to-user-map">
                            <User className="h-4 w-4 mr-2" />
                            Add to User ({selectedSurveyIds.length})
                          </Button>
                        </DialogTrigger>
                        <DialogContent className="z-[1001]">
                          <DialogHeader>
                            <DialogTitle>Assign to User</DialogTitle>
                            <DialogDescription>
                              Assign {selectedSurveyIds.length} selected survey(s) to a user
                            </DialogDescription>
                          </DialogHeader>
                          <div className="space-y-4 py-4">
                            <div className="space-y-2">
                              <Label>Select User</Label>
                              <Select value={selectedUserId} onValueChange={setSelectedUserId}>
                                <SelectTrigger data-testid="select-user-map">
                                  <SelectValue placeholder="Select a user" />
                                </SelectTrigger>
                                <SelectContent className="z-[1002]">
                                  {users?.map((user) => (
                                    <SelectItem key={user.id} value={user.id}>
                                      {user.name} ({user.email})
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                            
                            <div className="space-y-2">
                              <Label>Select Date</Label>
                              <Popover>
                                <PopoverTrigger asChild>
                                  <Button
                                    variant="outline"
                                    className={cn(
                                      "w-full justify-start text-left font-normal",
                                      !selectedDate && "text-muted-foreground"
                                    )}
                                    data-testid="button-date-picker-map"
                                  >
                                    <CalendarIcon className="mr-2 h-4 w-4" />
                                    {selectedDate ? format(selectedDate, "PPP") : "Pick a date"}
                                  </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-auto p-0 z-[1002]" data-testid="popover-calendar-map">
                                  <Calendar
                                    mode="single"
                                    selected={selectedDate}
                                    onSelect={setSelectedDate}
                                    initialFocus
                                  />
                                </PopoverContent>
                              </Popover>
                            </div>
                          </div>
                          <DialogFooter>
                            <Button 
                              variant="outline" 
                              onClick={() => setAssignUserOpen(false)}
                              data-testid="button-cancel-assign-map"
                            >
                              Cancel
                            </Button>
                            <Button 
                              onClick={handleAssignToUser}
                              disabled={assignUserMutation.isPending}
                              data-testid="button-confirm-assign-map"
                            >
                              {assignUserMutation.isPending ? "Assigning..." : "Assign"}
                            </Button>
                          </DialogFooter>
                        </DialogContent>
                      </Dialog>
                    )}
                    <Select value={dateFilter} onValueChange={(value) => setDateFilter(value as DateFilter)}>
                      <SelectTrigger className="w-[180px]" data-testid="select-date-filter-map">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="z-[1002]">
                        <SelectItem value="all">All Dates</SelectItem>
                        <SelectItem value="today">Today</SelectItem>
                        <SelectItem value="tomorrow">Tomorrow</SelectItem>
                        <SelectItem value="next-week">Next 7 Days</SelectItem>
                        <SelectItem value="next-month">Next 30 Days</SelectItem>
                      </SelectContent>
                    </Select>
                    <Popover>
                      <PopoverTrigger asChild>
                        <Button variant="outline" data-testid="button-client-filter-map">
                          <Filter className="h-4 w-4 mr-2" />
                          Clients {selectedClientIds.length > 0 && `(${selectedClientIds.length})`}
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent align="end" className="w-56 z-[1002]">
                        <div className="space-y-4">
                          <h4 className="font-medium text-sm">Filter by Client</h4>
                          <div className="space-y-2">
                            {clients && clients.length > 0 ? (
                              clients.map((client) => (
                                <div key={client.id} className="flex items-center space-x-2">
                                  <Checkbox
                                    id={`client-map-${client.id}`}
                                    checked={selectedClientIds.includes(client.id)}
                                    onCheckedChange={() => handleToggleClientFilter(client.id)}
                                    data-testid={`checkbox-client-map-${client.id}`}
                                  />
                                  <label
                                    htmlFor={`client-map-${client.id}`}
                                    className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 cursor-pointer"
                                  >
                                    {client.name}
                                  </label>
                                </div>
                              ))
                            ) : (
                              <div className="text-sm text-muted-foreground">
                                No clients available
                              </div>
                            )}
                          </div>
                        </div>
                      </PopoverContent>
                    </Popover>
                  </div>
                </div>
              </CardHeader>
            </Card>
            <ScheduleMapView 
              surveys={filteredSurveys}
              selectedSurveyIds={selectedSurveyIds}
              onToggleSurveySelection={handleToggleSelection}
            />
            {selectedSurveyIds.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle>Selected Reports ({selectedSurveyIds.length})</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    {filteredSurveys.filter(s => selectedSurveyIds.includes(s.id)).map((survey) => (
                      <div
                        key={survey.id}
                        className={`flex items-center gap-3 p-3 rounded-md border ${getStatusColor(survey.surveyStatus)}`}
                        data-testid={`selected-survey-${survey.id}`}
                      >
                        <div className="flex-1 grid grid-cols-1 sm:grid-cols-3 gap-2 items-center text-sm">
                          <div className="truncate font-medium">
                            {isVGPSurvey(survey) && 'VGP - '}
                            {isPIDSurvey(survey) && 'PID - '}
                            {survey.project?.name || 'N/A'}
                          </div>
                          
                          <div className="truncate text-muted-foreground">
                            {survey.project?.address || 'N/A'}
                          </div>
                          
                          <div className="flex items-center gap-2">
                            <CalendarIcon className="h-4 w-4 text-muted-foreground" />
                            <span className="font-medium">
                              {format(new Date(survey.scheduledDate), "MMM d, yyyy")}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          {survey.surveyStatus === "no_activity" && survey.projectId && (
                            <>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  endProjectMutation.mutate(survey.projectId!);
                                }}
                                disabled={endProjectMutation.isPending}
                                data-testid={`button-end-project-map-${survey.id}`}
                              >
                                Project Ended
                              </Button>
                              <Popover>
                                <PopoverTrigger asChild>
                                  <Button
                                    variant="default"
                                    size="sm"
                                    data-testid={`button-reschedule-map-${survey.id}`}
                                  >
                                    <CalendarIcon className="h-4 w-4 mr-1" />
                                    Reschedule
                                  </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-auto p-0" align="start">
                                  <Calendar
                                    mode="single"
                                    selected={new Date(survey.scheduledDate)}
                                    onSelect={(date) => {
                                      if (date) {
                                        rescheduleSurveyMutation.mutate({ id: survey.id, newDate: date });
                                      }
                                    }}
                                    disabled={(date) => date < new Date()}
                                    initialFocus
                                  />
                                </PopoverContent>
                              </Popover>
                              <Button
                                variant="destructive"
                                size="sm"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDelete(survey.id);
                                }}
                                disabled={deleteSurveyMutation.isPending}
                                data-testid={`button-delete-map-${survey.id}`}
                              >
                                <Trash className="h-4 w-4 mr-1" />
                                Delete
                              </Button>
                            </>
                          )}
                          
                          <Select
                            value={survey.assignedUserId || "unassigned"}
                            onValueChange={(value) => {
                              const newUserId = value === "unassigned" ? null : value;
                              handleReassign(survey.id, newUserId);
                            }}
                          >
                            <SelectTrigger 
                              className="h-8 w-[120px]"
                              data-testid={`select-assign-map-${survey.id}`}
                            >
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="unassigned">Unassigned</SelectItem>
                              {users?.map((user) => (
                                <SelectItem key={user.id} value={user.id}>
                                  {user.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>

                          <Select
                            value={survey.surveyStatus || "none"}
                            onValueChange={(value) => {
                              const newStatus = value === "none" ? null : value;
                              handleStatusChange(survey.id, newStatus);
                            }}
                          >
                            <SelectTrigger 
                              className="h-8 w-[130px]"
                              data-testid={`select-status-map-${survey.id}`}
                            >
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="none">No Status</SelectItem>
                              <SelectItem value="ok">OK</SelectItem>
                              <SelectItem value="need_to_call">Need to Call</SelectItem>
                              <SelectItem value="no_activity">No Activity</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
