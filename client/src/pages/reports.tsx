import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { FileText, Calendar, Building2, TrendingUp, Filter, FileDown, Trash2, Loader2 } from "lucide-react";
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
import type { LocationSurvey, Client, ReportTemplate } from "@shared/schema";
import { format } from "date-fns";
import { useTranslation } from "react-i18next";
import { useLocation } from "wouter";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";

export default function Reports() {
  const { t } = useTranslation();
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const [clientFilter, setClientFilter] = useState<string>("all");
  const [selectedSurvey, setSelectedSurvey] = useState<LocationSurvey | null>(null);
  const [templateDialogOpen, setTemplateDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [surveyToDelete, setSurveyToDelete] = useState<LocationSurvey | null>(null);

  const { data: surveysResponse, isLoading } = useQuery<{ data: LocationSurvey[], total: number, page: number, totalPages: number }>({
    queryKey: ["/api/location-surveys"],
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
      await apiRequest("DELETE", `/api/location-surveys/${id}`, {});
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/location-surveys"] });
      toast({
        title: "Survey deleted",
        description: "The survey has been successfully deleted.",
      });
      setDeleteDialogOpen(false);
      setSurveyToDelete(null);
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to delete the survey. Please try again.",
        variant: "destructive",
      });
    },
  });

  const handleGenerateReport = (survey: LocationSurvey) => {
    setSelectedSurvey(survey);
    setTemplateDialogOpen(true);
  };

  const downloadReportMutation = useMutation({
    mutationFn: async ({ surveyId, templateId }: { surveyId: string; templateId: string }) => {
      const response = await fetch(`/api/location-surveys/${surveyId}/download-report`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ templateId }),
        credentials: "include",
      });
      
      if (!response.ok) {
        throw new Error("Failed to generate report");
      }
      
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `report-${new Date().toISOString().split('T')[0]}.pdf`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    },
    onSuccess: () => {
      setTemplateDialogOpen(false);
      toast({
        title: "Report downloaded",
        description: "Your PDF report has been generated and downloaded.",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to generate the report. Please try again.",
        variant: "destructive",
      });
    },
  });

  const handleTemplateSelect = (templateId: string) => {
    if (selectedSurvey) {
      downloadReportMutation.mutate({
        surveyId: selectedSurvey.id,
        templateId,
      });
    }
  };

  const handleDeleteClick = (survey: LocationSurvey) => {
    setSurveyToDelete(survey);
    setDeleteDialogOpen(true);
  };

  const handleConfirmDelete = () => {
    if (surveyToDelete) {
      deleteMutation.mutate(surveyToDelete.id);
    }
  };

  const filteredSurveys = surveys?.filter((survey) => {
    if (clientFilter !== "all" && survey.clientId !== clientFilter) return false;
    return true;
  });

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
              {clientFilter !== "all"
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
                      <CardTitle className="text-xl">
                        {survey.name}
                      </CardTitle>
                      <CardDescription className="flex items-center gap-4 flex-wrap">
                        <span className="flex items-center gap-1">
                          <Calendar className="h-4 w-4" />
                          {format(new Date(survey.date), "MMM d, yyyy")}
                        </span>
                      </CardDescription>
                    </div>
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
                </CardHeader>
              </Card>
            ))}
          </div>
        )}

        <Dialog open={templateDialogOpen} onOpenChange={(open) => !downloadReportMutation.isPending && setTemplateDialogOpen(open)}>
          <DialogContent data-testid="dialog-select-template">
            <DialogHeader>
              <DialogTitle>Select Report Template</DialogTitle>
              <DialogDescription>
                {downloadReportMutation.isPending 
                  ? "Generating PDF report... This may take a moment for large reports."
                  : "Choose a report template to generate a PDF report for this survey."}
              </DialogDescription>
            </DialogHeader>
            
            {/* Loading overlay */}
            {downloadReportMutation.isPending && (
              <div className="flex flex-col items-center justify-center py-12 gap-4">
                <Loader2 className="h-12 w-12 animate-spin text-primary" />
                <p className="text-sm text-muted-foreground">Generating PDF report...</p>
                <p className="text-xs text-muted-foreground">Please wait, this may take up to 60 seconds</p>
              </div>
            )}
            
            {/* Template list */}
            {!downloadReportMutation.isPending && (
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
            )}
          </DialogContent>
        </Dialog>

        <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete Survey</AlertDialogTitle>
              <AlertDialogDescription>
                Are you sure you want to delete this survey? This action cannot be undone and will delete all associated photos and data.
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
      </div>
    </div>
  );
}
