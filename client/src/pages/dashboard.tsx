import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FileText, Image, Plus, Settings, FileJson } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { useLocation } from "wouter";

export default function Dashboard() {
  const [, setLocation] = useLocation();
  const { data: stats, isLoading } = useQuery<{
    totalLocationSurveys: number;
    totalUploadedPhotos: number;
  }>({ queryKey: ["/api/stats"] });

  return (
    <div className="flex-1 overflow-auto">
      <div className="max-w-7xl mx-auto p-6 space-y-8">
        <div>
          <h1 className="text-4xl font-semibold" data-testid="text-page-title">
            Dashboard
          </h1>
          <p className="text-muted-foreground mt-2">
            Overview of your location surveys and photos
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-2 max-w-2xl">
          <Card className="hover-elevate">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">
                Total Location Surveys
              </CardTitle>
              <FileText className="h-4 w-4 text-chart-1" />
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <Skeleton className="h-8 w-16" />
              ) : (
                <div className="text-4xl font-semibold font-mono" data-testid="stat-total-surveys">
                  {stats?.totalLocationSurveys || 0}
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="hover-elevate">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">
                Total Uploaded Photos
              </CardTitle>
              <Image className="h-4 w-4 text-chart-3" />
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <Skeleton className="h-8 w-16" />
              ) : (
                <div className="text-4xl font-semibold font-mono" data-testid="stat-total-photos">
                  {stats?.totalUploadedPhotos || 0}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Quick Actions</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <Button
              variant="outline"
              className="w-full justify-start"
              onClick={() => setLocation("/location-surveys")}
              data-testid="button-new-survey"
            >
              <Plus className="h-4 w-4 mr-2" />
              New Survey
            </Button>
            <Button
              variant="outline"
              className="w-full justify-start"
              onClick={() => setLocation("/custom-field-templates")}
              data-testid="button-new-variables-template"
            >
              <Settings className="h-4 w-4 mr-2" />
              New Variables Templates
            </Button>
            <Button
              variant="outline"
              className="w-full justify-start"
              onClick={() => setLocation("/report-templates")}
              data-testid="button-new-pdf-template"
            >
              <FileJson className="h-4 w-4 mr-2" />
              New PDF Report Template
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
