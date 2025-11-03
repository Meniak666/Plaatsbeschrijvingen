import { useState, useEffect } from "react";
import { 
  Dialog, 
  DialogContent, 
  DialogDescription, 
  DialogHeader, 
  DialogTitle 
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { 
  AlertCircle, 
  RefreshCw, 
  Trash2, 
  Clock,
  AlertTriangle,
  CheckCircle
} from "lucide-react";
import { format } from "date-fns";
import { useToast } from "@/hooks/use-toast";
import type { OfflineSurveyV2 } from "@/lib/offline-storage";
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

interface SyncStatusDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  unsyncedSurveys: OfflineSurveyV2[];
  onRefresh: () => Promise<void>;
  onRetrySync: (surveyId: string) => Promise<void>;
  onDeleteSurvey: (surveyId: string) => Promise<void>;
  projects?: Array<{ id: string; name: string }>;
}

export function SyncStatusDialog({
  open,
  onOpenChange,
  unsyncedSurveys,
  onRefresh,
  onRetrySync,
  onDeleteSurvey,
  projects = [],
}: SyncStatusDialogProps) {
  const { toast } = useToast();
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [deleteDialogSurvey, setDeleteDialogSurvey] = useState<OfflineSurveyV2 | null>(null);

  const handleRetry = async (surveyId: string) => {
    try {
      setRetryingId(surveyId);
      await onRetrySync(surveyId);
      toast({
        title: "Retry Initiated",
        description: "Attempting to sync survey...",
      });
      await onRefresh();
    } catch (error: any) {
      toast({
        title: "Retry Failed",
        description: error.message || "Failed to retry sync",
        variant: "destructive",
      });
    } finally {
      setRetryingId(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteDialogSurvey) return;
    
    try {
      await onDeleteSurvey(deleteDialogSurvey.id);
      toast({
        title: "Survey Deleted",
        description: "The offline survey has been removed.",
      });
      setDeleteDialogSurvey(null);
      await onRefresh();
    } catch (error: any) {
      toast({
        title: "Delete Failed",
        description: error.message || "Failed to delete survey",
        variant: "destructive",
      });
    }
  };

  const getProjectName = (projectId: string) => {
    const project = projects.find(p => p.id === projectId);
    return project?.name || "Unknown Project";
  };

  const getSyncStatusIcon = (survey: OfflineSurveyV2) => {
    if (!survey.syncError) {
      return <Clock className="h-5 w-5 text-muted-foreground" />;
    }
    const attempts = survey.syncAttempts || 0;
    if (attempts > 3) {
      return <AlertCircle className="h-5 w-5 text-destructive" />;
    }
    return <AlertTriangle className="h-5 w-5 text-amber-500" />;
  };

  const getSyncStatusText = (survey: OfflineSurveyV2) => {
    if (!survey.syncError) {
      return "Waiting to sync";
    }
    const attempts = survey.syncAttempts || 0;
    if (attempts > 3) {
      return `Failed ${attempts} times - needs manual review`;
    }
    return `Failed ${attempts} time${attempts > 1 ? 's' : ''} - will retry`;
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-hidden flex flex-col">
          <DialogHeader>
            <DialogTitle>Unsynced Surveys</DialogTitle>
            <DialogDescription>
              Manage surveys that haven't been uploaded to the server yet
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto">
            {unsyncedSurveys.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <CheckCircle className="h-16 w-16 text-green-500 mb-4" />
                <p className="text-lg font-medium">All synced!</p>
                <p className="text-sm text-muted-foreground mt-1">
                  All surveys have been successfully uploaded
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {unsyncedSurveys.map((survey) => (
                  <Card key={survey.id} data-testid={`unsynced-survey-${survey.id}`}>
                    <CardContent className="p-4">
                      <div className="flex items-start gap-3">
                        <div className="mt-0.5">
                          {getSyncStatusIcon(survey)}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex-1 min-w-0">
                              <p className="font-medium truncate">
                                {getProjectName(survey.projectId)}
                              </p>
                              <p className="text-sm text-muted-foreground">
                                Created {format(new Date(survey.timestamp), "PPp")}
                              </p>
                              {survey.lastSyncAttempt && (
                                <p className="text-xs text-muted-foreground mt-0.5">
                                  Last attempt: {format(new Date(survey.lastSyncAttempt), "PPp")}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="mt-2">
                            <p className="text-sm font-medium">
                              {getSyncStatusText(survey)}
                            </p>
                          </div>

                          {survey.syncError && (
                            <Alert variant="destructive" className="mt-3">
                              <AlertCircle className="h-4 w-4" />
                              <AlertDescription className="text-xs">
                                <strong>Error:</strong> {survey.syncError}
                              </AlertDescription>
                            </Alert>
                          )}

                          <div className="flex gap-2 mt-3">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleRetry(survey.id)}
                              disabled={retryingId === survey.id}
                              data-testid={`button-retry-${survey.id}`}
                            >
                              {retryingId === survey.id ? (
                                <>
                                  <RefreshCw className="h-3 w-3 mr-1 animate-spin" />
                                  Retrying...
                                </>
                              ) : (
                                <>
                                  <RefreshCw className="h-3 w-3 mr-1" />
                                  Retry Sync
                                </>
                              )}
                            </Button>
                            <Button
                              size="sm"
                              variant="destructive"
                              onClick={() => setDeleteDialogSurvey(survey)}
                              data-testid={`button-delete-${survey.id}`}
                            >
                              <Trash2 className="h-3 w-3 mr-1" />
                              Delete
                            </Button>
                          </div>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </div>

          <div className="flex justify-between pt-4 border-t">
            <Button variant="outline" onClick={async () => await onRefresh()} data-testid="button-refresh-status">
              <RefreshCw className="h-4 w-4 mr-2" />
              Refresh
            </Button>
            <Button onClick={() => onOpenChange(false)} data-testid="button-close-status">
              Close
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteDialogSurvey} onOpenChange={(open) => !open && setDeleteDialogSurvey(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Offline Survey?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete this survey from your device. This action cannot be undone.
              {deleteDialogSurvey && (
                <div className="mt-3 p-3 bg-muted rounded-md">
                  <p className="text-sm font-medium text-foreground">
                    Project: {getProjectName(deleteDialogSurvey.projectId)}
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Created: {format(new Date(deleteDialogSurvey.timestamp), "PPp")}
                  </p>
                </div>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="button-cancel-delete">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-destructive text-destructive-foreground hover-elevate active-elevate-2"
              data-testid="button-confirm-delete"
            >
              Delete Survey
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
