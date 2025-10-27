import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ThumbsUp, ThumbsDown, AlertCircle, Camera, TrendingUp, TrendingDown } from "lucide-react";
import { LineChart, Line, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from "recharts";
import type { AiFeedback } from "@shared/schema";

interface FeedbackStats {
  total: number;
  confirmations: number;
  corrections: number;
  rejections: number;
  accuracyRate: number;
}

interface TimeSeriesData {
  date: string;
  confirmations: number;
  corrections: number;
  rejections: number;
  accuracyRate: number;
}

interface DomainAnalytics {
  domainId: string;
  domainName: string;
  total: number;
  confirmations: number;
  corrections: number;
  rejections: number;
  accuracyRate: number;
}

interface TrainingWithAccuracy {
  id: string;
  photoUrl: string;
  title: string;
  description: string;
  category: string;
  isGoodPractice: boolean;
  severity: string | null;
  language: string;
  accuracyPercentage: number | null;
  totalPredictions: number;
  correctPredictions: number;
}

export default function AIFeedbackPage() {
  const [filterType, setFilterType] = useState<string>("all");
  const [timeRange, setTimeRange] = useState<number>(30);
  const [languageFilter, setLanguageFilter] = useState<string>("all");

  const { data: feedbackList, isLoading: loadingFeedback } = useQuery<AiFeedback[]>({
    queryKey: ["/api/ai-feedback"],
  });

  const { data: stats } = useQuery<FeedbackStats>({
    queryKey: ["/api/ai-feedback/stats"],
  });

  const { data: timeSeries } = useQuery<TimeSeriesData[]>({
    queryKey: ["/api/ai-feedback/timeseries", timeRange],
    queryFn: async () => {
      const response = await fetch(`/api/ai-feedback/timeseries?days=${timeRange}`);
      if (!response.ok) {
        throw new Error("Failed to fetch time series data");
      }
      return response.json();
    },
  });

  const { data: domainAnalytics, isLoading: loadingDomains } = useQuery<DomainAnalytics[]>({
    queryKey: ["/api/ai-feedback/by-domain"],
  });

  const { data: trainingAccuracy, isLoading: loadingTraining } = useQuery<TrainingWithAccuracy[]>({
    queryKey: ["/api/ai-training/accuracy", languageFilter],
    queryFn: async () => {
      const url = languageFilter === 'all' 
        ? '/api/ai-training/accuracy'
        : `/api/ai-training/accuracy?language=${languageFilter}`;
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error("Failed to fetch training accuracy");
      }
      return response.json();
    },
  });

  const filteredFeedback = feedbackList?.filter((feedback) => {
    if (filterType === "all") return true;
    return feedback.feedbackType === filterType;
  }) || [];

  const getFeedbackIcon = (type: string) => {
    switch (type) {
      case 'confirmation':
        return <ThumbsUp className="h-4 w-4 text-green-600" />;
      case 'rejection':
        return <ThumbsDown className="h-4 w-4 text-red-600" />;
      case 'correction':
        return <AlertCircle className="h-4 w-4 text-yellow-600" />;
      default:
        return null;
    }
  };

  const getFeedbackBadgeVariant = (type: string) => {
    switch (type) {
      case 'confirmation':
        return 'default';
      case 'rejection':
        return 'destructive';
      case 'correction':
        return 'secondary';
      default:
        return 'outline';
    }
  };

  return (
    <div className="container mx-auto p-6 space-y-6 overflow-y-auto h-screen">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">AI Training Feedback</h1>
          <p className="text-muted-foreground">Review user corrections to improve AI accuracy</p>
        </div>
      </div>

      {/* Stats Cards */}
      {stats && (
        <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Total Feedback</CardDescription>
              <CardTitle className="text-2xl" data-testid="stat-total-feedback">{stats.total}</CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Confirmations</CardDescription>
              <CardTitle className="text-2xl text-green-600" data-testid="stat-confirmations">{stats.confirmations}</CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Corrections Needed</CardDescription>
              <CardTitle className="text-2xl text-yellow-600" data-testid="stat-corrections">{stats.corrections}</CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Rejections</CardDescription>
              <CardTitle className="text-2xl text-red-600" data-testid="stat-rejections">{stats.rejections}</CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Accuracy Rate</CardDescription>
              <CardTitle className="text-2xl" data-testid="stat-accuracy-rate">{stats.accuracyRate.toFixed(1)}%</CardTitle>
            </CardHeader>
          </Card>
        </div>
      )}

      {/* Domain-Specific Analytics */}
      <Card>
        <CardHeader>
          <CardTitle>AI Performance by Inspection Type</CardTitle>
          <CardDescription>Accuracy metrics for different inspection domains</CardDescription>
        </CardHeader>
        <CardContent>
          {loadingDomains && (
            <div className="text-center py-8 text-muted-foreground">
              Loading domain analytics...
            </div>
          )}

          {!loadingDomains && (!domainAnalytics || domainAnalytics.length === 0) && (
            <div className="text-center py-8 text-muted-foreground">
              No domain-specific feedback data available yet. 
              Feedback from surveys with assigned AI domains will appear here.
            </div>
          )}

          {!loadingDomains && domainAnalytics && domainAnalytics.length > 0 && (
            <div className="space-y-4">
              {domainAnalytics.map((domain) => {
                const accuracyColor = 
                  domain.accuracyRate >= 75 ? 'text-green-600' :
                  domain.accuracyRate >= 50 ? 'text-yellow-600' :
                  'text-red-600';

                const trendIcon = domain.accuracyRate >= 75 
                  ? <TrendingUp className="h-4 w-4 text-green-600" />
                  : <TrendingDown className="h-4 w-4 text-red-600" />;

                return (
                  <div 
                    key={domain.domainId} 
                    className="p-4 rounded-lg border bg-card hover-elevate"
                    data-testid={`domain-analytics-${domain.domainId}`}
                  >
                    <div className="flex items-start justify-between gap-4">
                      {/* Domain info */}
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-2">
                          <h4 className="font-semibold" data-testid="domain-name">
                            {domain.domainName}
                          </h4>
                          {trendIcon}
                        </div>
                        
                        {/* Stats breakdown */}
                        <div className="flex items-center gap-6 text-sm">
                          <div className="flex items-center gap-2">
                            <ThumbsUp className="h-3 w-3 text-green-600" />
                            <span className="text-muted-foreground">Confirmed:</span>
                            <span className="font-medium" data-testid="domain-confirmations">{domain.confirmations}</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <AlertCircle className="h-3 w-3 text-yellow-600" />
                            <span className="text-muted-foreground">Corrected:</span>
                            <span className="font-medium" data-testid="domain-corrections">{domain.corrections}</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <ThumbsDown className="h-3 w-3 text-red-600" />
                            <span className="text-muted-foreground">Rejected:</span>
                            <span className="font-medium" data-testid="domain-rejections">{domain.rejections}</span>
                          </div>
                          <div className="text-muted-foreground">
                            Total: <span className="font-medium" data-testid="domain-total">{domain.total}</span>
                          </div>
                        </div>
                      </div>
                      
                      {/* Accuracy badge */}
                      <div className="flex flex-col items-end gap-1 flex-shrink-0">
                        <div className={`text-3xl font-bold ${accuracyColor}`} data-testid="domain-accuracy">
                          {domain.accuracyRate.toFixed(1)}%
                        </div>
                        <div className="text-xs text-muted-foreground">
                          Accuracy
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Training Examples Accuracy */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Training Examples Recognition Accuracy</CardTitle>
              <CardDescription>How accurately the AI recognizes each trained pattern</CardDescription>
            </div>
            <Select value={languageFilter} onValueChange={setLanguageFilter}>
              <SelectTrigger className="w-[140px]" data-testid="select-language-filter">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Languages</SelectItem>
                <SelectItem value="nl">Dutch</SelectItem>
                <SelectItem value="fr">French</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>
        <CardContent>
          {loadingTraining && (
            <div className="text-center py-8 text-muted-foreground">
              Loading training accuracy...
            </div>
          )}

          {!loadingTraining && (!trainingAccuracy || trainingAccuracy.length === 0) && (
            <div className="text-center py-8 text-muted-foreground">
              No training examples found. Add training examples to see accuracy metrics.
            </div>
          )}

          {!loadingTraining && trainingAccuracy && trainingAccuracy.length > 0 && (
            <div className="space-y-3">
              {trainingAccuracy.map((training) => {
                const accuracyColor = 
                  training.accuracyPercentage === null ? 'text-muted-foreground' :
                  training.accuracyPercentage >= 75 ? 'text-green-600' :
                  training.accuracyPercentage >= 50 ? 'text-yellow-600' :
                  'text-red-600';
                
                const accuracyBgColor = 
                  training.accuracyPercentage === null ? 'bg-muted' :
                  training.accuracyPercentage >= 75 ? 'bg-green-50 dark:bg-green-950' :
                  training.accuracyPercentage >= 50 ? 'bg-yellow-50 dark:bg-yellow-950' :
                  'bg-red-50 dark:bg-red-950';

                return (
                  <div 
                    key={training.id} 
                    className={`p-4 rounded-lg border ${accuracyBgColor}`}
                    data-testid={`training-accuracy-${training.id}`}
                  >
                    <div className="flex items-start gap-4">
                      {/* Photo thumbnail */}
                      <img
                        src={training.photoUrl}
                        alt={training.title}
                        className="w-20 h-20 object-cover rounded-md border flex-shrink-0"
                        data-testid="training-photo"
                      />

                      {/* Training info */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex-1">
                            <h4 className="font-medium text-sm truncate" data-testid="training-title">
                              {training.title}
                            </h4>
                            <p className="text-xs text-muted-foreground line-clamp-2 mt-1" data-testid="training-description">
                              {training.description}
                            </p>
                          </div>
                          
                          {/* Accuracy percentage */}
                          <div className="flex flex-col items-end gap-1 flex-shrink-0">
                            <div className={`text-2xl font-bold ${accuracyColor}`} data-testid="training-accuracy-percentage">
                              {training.accuracyPercentage !== null 
                                ? `${training.accuracyPercentage}%` 
                                : 'N/A'}
                            </div>
                            <div className="text-xs text-muted-foreground" data-testid="training-prediction-count">
                              {training.totalPredictions > 0 
                                ? `${training.correctPredictions}/${training.totalPredictions} correct`
                                : 'No predictions yet'}
                            </div>
                          </div>
                        </div>

                        {/* Category and type badges */}
                        <div className="flex items-center gap-2 mt-2 flex-wrap">
                          <Badge variant="outline" className="text-xs" data-testid="training-category">
                            {training.category}
                          </Badge>
                          <Badge 
                            variant={training.isGoodPractice ? "default" : "destructive"}
                            className="text-xs"
                            data-testid="training-type"
                          >
                            {training.isGoodPractice ? 'Good Practice' : 'Violation'}
                          </Badge>
                          {training.severity && (
                            <Badge variant="secondary" className="text-xs" data-testid="training-severity">
                              {training.severity}
                            </Badge>
                          )}
                          <Badge variant="outline" className="text-xs uppercase" data-testid="training-language">
                            {training.language}
                          </Badge>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Trend Charts */}
      {timeSeries && timeSeries.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Accuracy Rate Trend */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle>Accuracy Trend</CardTitle>
                  <CardDescription>AI accuracy rate over time</CardDescription>
                </div>
                <Select value={timeRange.toString()} onValueChange={(val) => setTimeRange(Number(val))}>
                  <SelectTrigger className="w-[120px]" data-testid="select-time-range">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="7">Last 7 days</SelectItem>
                    <SelectItem value="14">Last 14 days</SelectItem>
                    <SelectItem value="30">Last 30 days</SelectItem>
                    <SelectItem value="60">Last 60 days</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={300}>
                <LineChart data={timeSeries}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis 
                    dataKey="date" 
                    tickFormatter={(value) => new Date(value).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                  />
                  <YAxis domain={[0, 100]} />
                  <Tooltip 
                    labelFormatter={(value) => new Date(value).toLocaleDateString()}
                    formatter={(value: number) => `${value.toFixed(1)}%`}
                  />
                  <Legend />
                  <Line 
                    type="monotone" 
                    dataKey="accuracyRate" 
                    stroke="hsl(var(--primary))" 
                    strokeWidth={2}
                    name="Accuracy Rate"
                    dot={{ fill: "hsl(var(--primary))" }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          {/* Feedback Distribution Over Time */}
          <Card>
            <CardHeader>
              <CardTitle>Feedback Distribution</CardTitle>
              <CardDescription>Feedback types over time</CardDescription>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={300}>
                <AreaChart data={timeSeries}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis 
                    dataKey="date" 
                    tickFormatter={(value) => new Date(value).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                  />
                  <YAxis />
                  <Tooltip 
                    labelFormatter={(value) => new Date(value).toLocaleDateString()}
                  />
                  <Legend />
                  <Area 
                    type="monotone" 
                    dataKey="confirmations" 
                    stackId="1"
                    stroke="#22c55e" 
                    fill="#22c55e"
                    fillOpacity={0.6}
                    name="Confirmations"
                  />
                  <Area 
                    type="monotone" 
                    dataKey="corrections" 
                    stackId="1"
                    stroke="#eab308" 
                    fill="#eab308"
                    fillOpacity={0.6}
                    name="Corrections"
                  />
                  <Area 
                    type="monotone" 
                    dataKey="rejections" 
                    stackId="1"
                    stroke="#ef4444" 
                    fill="#ef4444"
                    fillOpacity={0.6}
                    name="Rejections"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Filters */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>Feedback Entries</CardTitle>
            <div className="flex gap-2">
              <Select value={filterType} onValueChange={setFilterType}>
                <SelectTrigger className="w-[180px]" data-testid="select-feedback-filter">
                  <SelectValue placeholder="Filter by type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Feedback</SelectItem>
                  <SelectItem value="confirmation">Confirmations</SelectItem>
                  <SelectItem value="correction">Corrections</SelectItem>
                  <SelectItem value="rejection">Rejections</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {loadingFeedback && (
            <div className="text-center py-8 text-muted-foreground">
              Loading feedback...
            </div>
          )}

          {!loadingFeedback && filteredFeedback.length === 0 && (
            <div className="text-center py-8 text-muted-foreground">
              No feedback entries found
            </div>
          )}

          <div className="space-y-4">
            {filteredFeedback.map((feedback) => {
              // Type-cast aiPrediction from unknown to array
              const aiPredictions = (Array.isArray(feedback.aiPrediction) ? feedback.aiPrediction : []) as Array<{
                category: string;
                description: string;
                severity: string;
                confidence: number;
              }>;
              
              return (
                <Card key={feedback.id} className="overflow-hidden" data-testid={`feedback-entry-${feedback.id}`}>
                  <CardContent className="p-4">
                    <div className="flex gap-4">
                      {/* Photo or Placeholder */}
                      <div className="flex-shrink-0">
                        {feedback.photoUrl ? (
                          <img
                            src={feedback.photoUrl}
                            alt="Survey photo"
                            className="w-32 h-32 object-cover rounded-lg border"
                            data-testid="feedback-photo"
                          />
                        ) : (
                          <Avatar className="w-32 h-32 rounded-lg">
                            <AvatarFallback className="rounded-lg bg-muted">
                              <Camera className="h-12 w-12 text-muted-foreground" />
                            </AvatarFallback>
                          </Avatar>
                        )}
                      </div>

                      {/* Feedback Details */}
                      <div className="flex-1 space-y-3">
                        <div className="flex items-start justify-between">
                          <div className="flex items-center gap-2">
                            {getFeedbackIcon(feedback.feedbackType)}
                            <Badge variant={getFeedbackBadgeVariant(feedback.feedbackType)} data-testid="feedback-type-badge">
                              {feedback.feedbackType}
                            </Badge>
                            <span className="text-sm text-muted-foreground" data-testid="feedback-date">
                              {new Date(feedback.createdAt).toLocaleDateString()}
                            </span>
                          </div>
                        </div>

                        {/* AI Predictions */}
                        {aiPredictions.length > 0 && (
                          <div>
                            <p className="text-sm font-medium mb-1">AI Detected:</p>
                            <div className="space-y-1">
                              {aiPredictions.map((violation, idx: number) => (
                                <div key={idx} className="text-sm pl-4 border-l-2 border-primary" data-testid={`ai-prediction-${idx}`}>
                                  <span className="font-medium">{violation.category}</span>
                                  {" - "}
                                  <span className="text-muted-foreground">{violation.description}</span>
                                  <Badge variant="outline" className="ml-2 text-xs">
                                    {violation.severity}
                                  </Badge>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* User Corrections */}
                        {feedback.userCorrection && feedback.userCorrection.length > 0 && (
                          <div>
                            <p className="text-sm font-medium mb-1">User Selected:</p>
                            <div className="text-sm text-muted-foreground pl-4" data-testid="user-correction-count">
                              {feedback.userCorrection.length} violation(s) selected
                            </div>
                          </div>
                        )}

                        {/* Notes */}
                        {feedback.notes && (
                          <div className="text-sm text-muted-foreground italic" data-testid="feedback-notes">
                            {feedback.notes}
                          </div>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
