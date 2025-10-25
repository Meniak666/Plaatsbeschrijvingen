import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { FileText, Calendar, Building2, TrendingUp, Filter, FileDown, Trash2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { Survey, Client, SurveyTemplate, ReportTemplate, Project } from "@shared/schema";
import { format } from "date-fns";
import { useTranslation } from "react-i18next";
import { useLocation } from "wouter";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { MakeReportDialog } from "@/components/make-report-dialog";

type SurveyWithRelations = Survey & {
  client?: Client;
  template?: SurveyTemplate;
  project?: Project;
  reportNumber?: number;
};

export default function Reports() {
  const { t } = useTranslation();
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [clientFilter, setClientFilter] = useState<string>("all");
  const [selectedSurvey, setSelectedSurvey] = useState<Survey | null>(null);
  const [templateDialogOpen, setTemplateDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [surveyToDelete, setSurveyToDelete] = useState<Survey | null>(null);
  const [makeReportDialogOpen, setMakeReportDialogOpen] = useState(false);

  const { data: surveysResponse, isLoading } = useQuery<{ data: SurveyWithRelations[], total: number, page: number, limit: number, totalPages: number }>({
    queryKey: ["/api/surveys-v2/all"],
  });

  const surveys = surveysResponse?.data;

  const { data: clients } = useQuery<Client[]>({
    queryKey: ["/api/clients"],
  });

  const { data: reportTemplates } = useQuery<ReportTemplate[]>({
    queryKey: ["/api/report-templates"],
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await apiRequest("DELETE", `/api/surveys-v2/${id}`, {});
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/surveys-v2/all"] });
      toast({
        title: "Report deleted",
        description: "The report has been successfully deleted.",
      });
      setDeleteDialogOpen(false);
      setSurveyToDelete(null);
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to delete the report. Please try again.",
        variant: "destructive",
      });
    },
  });

  const handleGenerateReport = (survey: Survey) => {
    setSelectedSurvey(survey);
    setTemplateDialogOpen(true);
  };

  const handleTemplateSelect = (templateId: string) => {
    if (selectedSurvey) {
      setLocation(`/surveys/${selectedSurvey.id}/report/${templateId}`);
    }
  };

  const handleDeleteClick = (survey: Survey) => {
    setSurveyToDelete(survey);
    setDeleteDialogOpen(true);
  };

  const handleConfirmDelete = () => {
    if (surveyToDelete) {
      deleteMutation.mutate(surveyToDelete.id);
    }
  };

  const filteredSurveys = surveys?.filter((survey) => {
    if (statusFilter !== "all" && survey.status !== statusFilter) return false;
    if (clientFilter !== "all" && survey.clientId !== clientFilter) return false;
    return true;
  });

  const getStatusColor = (status: string) => {
    switch (status) {
      case "completed":
        return "bg-chart-2 text-white";
      case "draft":
        return "bg-chart-3 text-white";
      default:
        return "bg-muted text-muted-foreground";
    }
  };

  const getScoreColor = (score: number) => {
    if (score >= 90) return "text-chart-2";
    if (score >= 70) return "text-chart-3";
    return "text-chart-4";
  };

  return (
    <div className="flex-1 overflow-auto">
      <div className="max-w-7xl mx-auto p-6 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-4xl font-semibold" data-testid="text-page-title">
              {t("reports.title")}
            </h1>
            <p className="text-muted-foreground mt-2">
              {t("reports.description")}
            </p>
          </div>
          <Button onClick={() => setMakeReportDialogOpen(true)} data-testid="button-make-report">
            <Plus className="h-4 w-4 mr-2" />
            Make Report
          </Button>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Filter className="h-5 w-5" />
              {t("common.filters")}
            </CardTitle>
          </CardHeader>
          <CardContent className="flex gap-4 flex-wrap">
            <div className="flex items-center gap-2">
              <label className="text-sm font-medium">{t("common.status")}:</label>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-[180px]" data-testid="select-status-filter">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t("common.all")}</SelectItem>
                  <SelectItem value="draft">{t("common.draft")}</SelectItem>
                  <SelectItem value="completed">{t("common.completed")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center gap-2">
              <label className="text-sm font-medium">{t("common.client")}:</label>
              <Select value={clientFilter} onValueChange={setClientFilter}>
                <SelectTrigger className="w-[200px]" data-testid="select-client-filter">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t("reports.allClients")}</SelectItem>
                  {clients?.map((client) => (
                    <SelectItem key={client.id} value={client.id}>
                      {client.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        {isLoading ? (
          <div className="space-y-4">
            {[...Array(5)].map((_, i) => (
              <Card key={i}>
                <CardHeader>
                  <div className="flex items-start justify-between">
                    <div className="space-y-2 flex-1">
                      <Skeleton className="h-6 w-1/3" />
                      <Skeleton className="h-4 w-1/2" />
                    </div>
                    <Skeleton className="h-10 w-20" />
                  </div>
                </CardHeader>
              </Card>
            ))}
          </div>
        ) : filteredSurveys?.length === 0 ? (
          <Card className="p-12 text-center">
            <FileText className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
            <h3 className="text-xl font-semibold mb-2">{t("reports.noReports")}</h3>
            <p className="text-muted-foreground mb-6">
              {statusFilter !== "all" || clientFilter !== "all"
                ? t("reports.adjustFilters")
                : t("reports.noReportsDesc")}
            </p>
          </Card>
        ) : (
          <div className="space-y-4">
            {filteredSurveys?.map((survey) => (
              <Card key={survey.id} className="hover-elevate" data-testid={`card-survey-${survey.id}`}>
                <CardHeader>
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1 min-w-0 space-y-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <CardTitle className="text-xl">
                          {(() => {
                            // Format: clientNumber_projectNumber_reportNumber clientName (e.g., "3170_11_2356_3 Cabine Kempen")
                            const clientNumber = survey.client?.number;
                            const projectNumber = survey.project?.number;
                            const reportNumber = survey.reportNumber;
                            const clientName = survey.client?.name;
                            
                            if (clientNumber && projectNumber && reportNumber && clientName) {
                              return `${clientNumber}_${projectNumber}_${reportNumber} ${clientName}`;
                            }
                            return survey.template?.name || "Mobile Survey Report";
                          })()}
                        </CardTitle>
                        <Badge className={getStatusColor(survey.status)}>
                          {survey.status}
                        </Badge>
                      </div>
                      <CardDescription className="flex items-center gap-4 flex-wrap">
                        <span className="flex items-center gap-1">
                          <Building2 className="h-4 w-4" />
                          {survey.project?.name || "Unknown Project"}
                        </span>
                        <span className="flex items-center gap-1">
                          <Calendar className="h-4 w-4" />
                          {format(new Date(survey.date), "MMM d, yyyy")}
                        </span>
                        <span className="text-sm">
                          {t("reports.conductedBy")}: {survey.conductedBy}
                        </span>
                      </CardDescription>
                    </div>
                    <div className="flex items-center gap-4">
                      {survey.score !== null && (
                        <div className="text-right">
                          <div className="flex items-center gap-2 mb-1">
                            <TrendingUp className="h-4 w-4 text-muted-foreground" />
                            <span className="text-sm text-muted-foreground">Score</span>
                          </div>
                          <div
                            className={`text-3xl font-semibold font-mono ${getScoreColor(
                              Number(survey.score)
                            )}`}
                            data-testid={`score-${survey.id}`}
                          >
                            {Number(survey.score).toFixed(1)}%
                          </div>
                        </div>
                      )}
                      <div className="flex gap-2">
                        <Button
                          variant="default"
                          onClick={() => handleGenerateReport(survey)}
                          data-testid={`button-generate-report-${survey.id}`}
                        >
                          <FileDown className="h-4 w-4 mr-2" />
                          Generate Report
                        </Button>
                        <Button
                          variant="outline"
                          size="icon"
                          onClick={() => handleDeleteClick(survey)}
                          data-testid={`button-delete-${survey.id}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  </div>
                </CardHeader>
                {survey.notes && (
                  <CardContent>
                    <p className="text-sm text-muted-foreground">{survey.notes}</p>
                  </CardContent>
                )}
              </Card>
            ))}
          </div>
        )}

        <Dialog open={templateDialogOpen} onOpenChange={setTemplateDialogOpen}>
          <DialogContent data-testid="dialog-select-template">
            <DialogHeader>
              <DialogTitle>Select Report Template</DialogTitle>
              <DialogDescription>
                Choose a report template to generate a PDF report for this survey.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-2 max-h-[400px] overflow-y-auto">
              {reportTemplates && reportTemplates.length > 0 ? (
                reportTemplates.map((template) => (
                  <Card
                    key={template.id}
                    className="hover-elevate cursor-pointer"
                    onClick={() => handleTemplateSelect(template.id)}
                    data-testid={`template-option-${template.id}`}
                  >
                    <CardHeader className="p-4">
                      <CardTitle className="text-base">{template.name}</CardTitle>
                      {template.description && (
                        <CardDescription className="text-sm">
                          {template.description}
                        </CardDescription>
                      )}
                    </CardHeader>
                  </Card>
                ))
              ) : (
                <div className="text-center py-8 text-muted-foreground">
                  <FileText className="h-12 w-12 mx-auto mb-2 opacity-50" />
                  <p>No report templates available.</p>
                  <p className="text-sm mt-1">Create a template first.</p>
                </div>
              )}
            </div>
          </DialogContent>
        </Dialog>

        <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete Report</AlertDialogTitle>
              <AlertDialogDescription>
                Are you sure you want to delete this report? This action cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel data-testid="button-cancel-delete">Cancel</AlertDialogCancel>
              <AlertDialogAction
                onClick={handleConfirmDelete}
                disabled={deleteMutation.isPending}
                data-testid="button-confirm-delete"
              >
                {deleteMutation.isPending ? "Deleting..." : "Delete"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        <MakeReportDialog
          open={makeReportDialogOpen}
          onOpenChange={setMakeReportDialogOpen}
        />
      </div>
    </div>
  );
}
