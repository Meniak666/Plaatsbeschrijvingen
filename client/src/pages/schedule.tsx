import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Calendar as CalendarIcon, Plus, Building2, ClipboardList, User } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Calendar } from "@/components/ui/calendar";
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
import { insertScheduledSurveySchema, type ScheduledSurvey, type InsertScheduledSurvey, type Client, type SurveyTemplate } from "@shared/schema";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Badge } from "@/components/ui/badge";
import { format, isSameDay, startOfDay } from "date-fns";

type ScheduledSurveyWithRelations = ScheduledSurvey & {
  client?: Client;
  template?: SurveyTemplate;
};

export default function Schedule() {
  const { t } = useTranslation();
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(new Date());
  const [open, setOpen] = useState(false);
  const { toast } = useToast();

  const { data: scheduledSurveys } = useQuery<ScheduledSurveyWithRelations[]>({
    queryKey: ["/api/scheduled-surveys"],
  });

  const { data: clients } = useQuery<Client[]>({
    queryKey: ["/api/clients"],
  });

  const { data: templates } = useQuery<SurveyTemplate[]>({
    queryKey: ["/api/templates"],
  });

  const form = useForm<InsertScheduledSurvey>({
    resolver: zodResolver(insertScheduledSurveySchema),
    defaultValues: {
      templateId: "",
      clientId: "",
      scheduledDate: new Date().toISOString(),
      assignedUserId: "",
      status: "pending",
    },
  });

  const createMutation = useMutation({
    mutationFn: (data: InsertScheduledSurvey) =>
      apiRequest("POST", "/api/scheduled-surveys", data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/scheduled-surveys"] });
      queryClient.invalidateQueries({ queryKey: ["/api/stats"] });
      toast({ title: t("schedule.reportScheduled") });
      setOpen(false);
      form.reset();
    },
  });

  const onSubmit = (data: InsertScheduledSurvey) => {
    createMutation.mutate(data);
  };

  const surveysOnSelectedDate = scheduledSurveys?.filter((survey) =>
    selectedDate ? isSameDay(new Date(survey.scheduledDate), selectedDate) : false
  );

  const datesWithSurveys = scheduledSurveys?.map((s) => startOfDay(new Date(s.scheduledDate)));

  const getStatusColor = (status: string) => {
    switch (status) {
      case "completed":
        return "bg-chart-2 text-white";
      case "pending":
        return "bg-chart-3 text-white";
      case "cancelled":
        return "bg-muted text-muted-foreground";
      default:
        return "bg-muted text-muted-foreground";
    }
  };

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
                    name="scheduledDate"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t("schedule.scheduledDateTime")}</FormLabel>
                        <FormControl>
                          <Input
                            type="datetime-local"
                            {...field}
                            value={field.value ? new Date(field.value).toISOString().slice(0, 16) : ""}
                            onChange={(e) => field.onChange(new Date(e.target.value).toISOString())}
                            data-testid="input-scheduled-date"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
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

        <div className="grid gap-6 md:grid-cols-3">
          <Card className="md:col-span-2">
            <CardHeader>
              <CardTitle>{t("schedule.calendar")}</CardTitle>
            </CardHeader>
            <CardContent>
              <Calendar
                mode="single"
                selected={selectedDate}
                onSelect={setSelectedDate}
                className="rounded-md border"
                modifiers={{
                  hasSurvey: datesWithSurveys || [],
                }}
                modifiersStyles={{
                  hasSurvey: {
                    fontWeight: "bold",
                    textDecoration: "underline",
                  },
                }}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>
                {selectedDate ? format(selectedDate, "MMM d, yyyy") : "Select a date"}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {surveysOnSelectedDate && surveysOnSelectedDate.length > 0 ? (
                <div className="space-y-4">
                  {surveysOnSelectedDate.map((survey) => (
                    <div
                      key={survey.id}
                      className="p-4 rounded-md border hover-elevate space-y-2"
                      data-testid={`scheduled-survey-${survey.id}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex-1 min-w-0">
                          <div className="font-medium text-sm mb-1">
                            {format(new Date(survey.scheduledDate), "h:mm a")}
                          </div>
                          <div className="text-sm space-y-1">
                            <div className="flex items-center gap-2">
                              <ClipboardList className="h-3 w-3 text-muted-foreground" />
                              <span className="truncate">{survey.template?.name}</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <Building2 className="h-3 w-3 text-muted-foreground" />
                              <span className="truncate">{survey.client?.name}</span>
                            </div>
                            {survey.assignedUserId && (
                              <div className="flex items-center gap-2">
                                <User className="h-3 w-3 text-muted-foreground" />
                                <span className="truncate text-xs">{survey.assignedUserId}</span>
                              </div>
                            )}
                          </div>
                        </div>
                        <Badge className={getStatusColor(survey.status)} variant="secondary">
                          {survey.status}
                        </Badge>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-8 text-muted-foreground">
                  <CalendarIcon className="h-8 w-8 mx-auto mb-2 opacity-50" />
                  <p className="text-sm">{t("schedule.noReportsScheduled")}</p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
