import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Building2, ClipboardList, FileText, Calendar, TrendingUp } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";

export default function Dashboard() {
  const { data: stats, isLoading } = useQuery<{
    totalClients: number;
    totalTemplates: number;
    totalSurveys: number;
    scheduledSurveys: number;
    averageScore: number;
  }>({ queryKey: ["/api/stats"] });

  const statCards = [
    {
      title: "Total Clients",
      value: stats?.totalClients || 0,
      icon: Building2,
      color: "text-chart-1",
    },
    {
      title: "Survey Templates",
      value: stats?.totalTemplates || 0,
      icon: ClipboardList,
      color: "text-chart-2",
    },
    {
      title: "Completed Surveys",
      value: stats?.totalSurveys || 0,
      icon: FileText,
      color: "text-chart-3",
    },
    {
      title: "Scheduled Surveys",
      value: stats?.scheduledSurveys || 0,
      icon: Calendar,
      color: "text-chart-4",
    },
  ];

  return (
    <div className="flex-1 overflow-auto">
      <div className="max-w-7xl mx-auto p-6 space-y-8">
        <div>
          <h1 className="text-4xl font-semibold" data-testid="text-page-title">
            Dashboard
          </h1>
          <p className="text-muted-foreground mt-2">
            Overview of your safety survey management system
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
          {statCards.map((stat) => (
            <Card key={stat.title} className="hover-elevate">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">
                  {stat.title}
                </CardTitle>
                <stat.icon className={`h-4 w-4 ${stat.color}`} />
              </CardHeader>
              <CardContent>
                {isLoading ? (
                  <Skeleton className="h-8 w-16" />
                ) : (
                  <div className="text-2xl font-semibold font-mono" data-testid={`stat-${stat.title.toLowerCase().replace(/\s+/g, '-')}`}>
                    {stat.value}
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <TrendingUp className="h-5 w-5 text-chart-2" />
                Average Survey Score
              </CardTitle>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <Skeleton className="h-16 w-24" />
              ) : (
                <div className="space-y-2">
                  <div className="text-5xl font-semibold font-mono" data-testid="stat-average-score">
                    {stats?.averageScore?.toFixed(1) || "0.0"}%
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Across all completed surveys
                  </p>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Quick Actions</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <a
                href="/surveys/new"
                className="flex items-center gap-2 p-3 rounded-md hover-elevate border bg-card text-card-foreground"
                data-testid="link-new-survey"
              >
                <FileText className="h-4 w-4 text-primary" />
                <span className="text-sm font-medium">Conduct New Survey</span>
              </a>
              <a
                href="/templates/new"
                className="flex items-center gap-2 p-3 rounded-md hover-elevate border bg-card text-card-foreground"
                data-testid="link-new-template"
              >
                <ClipboardList className="h-4 w-4 text-primary" />
                <span className="text-sm font-medium">Create Template</span>
              </a>
              <a
                href="/clients/new"
                className="flex items-center gap-2 p-3 rounded-md hover-elevate border bg-card text-card-foreground"
                data-testid="link-new-client"
              >
                <Building2 className="h-4 w-4 text-primary" />
                <span className="text-sm font-medium">Add Client</span>
              </a>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
