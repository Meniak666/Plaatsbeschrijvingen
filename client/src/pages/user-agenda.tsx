import { useState, useEffect } from "react";
import { useParams, useLocation } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { 
  Calendar as CalendarIcon,
  MapPin,
  Navigation,
  GripVertical,
  X,
  ChevronDown,
  ChevronUp,
  Smartphone,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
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
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { format } from "date-fns";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import RouteMapView from "@/components/RouteMapView";
import type { ScheduledSurvey, Client, SurveyTemplate } from "@shared/schema";

type Project = {
  id: string;
  name: string;
  number: string | null;
  address: string | null;
  latitude: string | null;
  longitude: string | null;
};

type ScheduledSurveyWithRelations = ScheduledSurvey & {
  client?: Client;
  template?: SurveyTemplate;
  project?: Project;
};

type User = {
  id: string;
  name: string;
  email: string;
  address: string | null;
};

export default function UserAgenda() {
  const { userId } = useParams<{ userId: string }>();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const [editMode, setEditMode] = useState(false);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [manualOrder, setManualOrder] = useState<string[]>([]); // Store only IDs for order
  const [showRouteMap, setShowRouteMap] = useState(false);
  const [routeInfo, setRouteInfo] = useState<{ distance: number; duration: number } | null>(null);
  const [selectedDateForRoute, setSelectedDateForRoute] = useState<string | null>(null); // Track which date's route is being shown
  const [isRoundTrip, setIsRoundTrip] = useState(false); // Track if user location was successfully used
  const [expandedDates, setExpandedDates] = useState<Set<string>>(new Set()); // Track expanded date sections
  const [showMobileSurveyDialog, setShowMobileSurveyDialog] = useState(false);
  const [selectedSurvey, setSelectedSurvey] = useState<ScheduledSurveyWithRelations | null>(null);
  const [surveyMode, setSurveyMode] = useState<"ai-only" | "manual-template">("ai-only");
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>("");

  const unassignSurveyMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest("PATCH", `/api/scheduled-surveys/${id}`, { assignedUserId: null }),
    onSuccess: () => {
      queryClient.invalidateQueries({ 
        predicate: (query) => {
          const key = query.queryKey[0];
          return typeof key === 'string' && 
            (key.includes('/api/scheduled-surveys') || key.includes('/api/projects'));
        }
      });
      toast({ title: "Survey moved to unassigned" });
    },
  });

  const createSurveyMutation = useMutation({
    mutationFn: async (data: { projectId: string; clientId: string | null; templateId: string; surveyMode?: string }) => {
      const response = await apiRequest("POST", "/api/surveys-v2", {
        projectId: data.projectId,
        clientId: data.clientId,
        templateId: data.templateId,
        surveyMode: data.surveyMode || "manual-template",
        status: "in-progress",
      });
      return response.json();
    },
    onSuccess: (surveyData) => {
      setShowMobileSurveyDialog(false);
      // Route to new PWA with surveyId parameter
      setLocation(`/surveys/mobile?surveyId=${surveyData.id}`);
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to create survey",
        variant: "destructive",
      });
    },
  });

  const { data: user } = useQuery<User>({
    queryKey: ["/api/users", userId],
    enabled: !!userId,
  });

  const { data: allSurveys = [], isLoading } = useQuery<ScheduledSurveyWithRelations[]>({
    queryKey: ["/api/scheduled-surveys"],
  });

  const { data: templates = [] } = useQuery<SurveyTemplate[]>({
    queryKey: ["/api/templates"],
  });

  // Filter surveys assigned to this user
  const userSurveys = allSurveys.filter(survey => survey.assignedUserId === userId);

  // Sync manual order with user surveys changes
  useEffect(() => {
    if (userSurveys.length === 0) {
      setManualOrder([]);
      return;
    }

    // If no manual order exists, initialize it
    if (manualOrder.length === 0) {
      setManualOrder(userSurveys.map(s => s.id));
      return;
    }

    // Create a map of surveys by ID for quick lookup
    const surveysMap = new Map(userSurveys.map(s => [s.id, s]));
    
    // Filter out IDs that no longer exist (surveys that were deleted)
    const validOrderIds = manualOrder.filter(id => surveysMap.has(id));
    
    // Find new surveys not in the order yet
    const newSurveyIds = userSurveys
      .map(s => s.id)
      .filter(id => !manualOrder.includes(id));
    
    // Update manual order if needed (remove deleted, add new at end)
    if (validOrderIds.length !== manualOrder.length || newSurveyIds.length > 0) {
      setManualOrder([...validOrderIds, ...newSurveyIds]);
    }
  }, [userSurveys.map(s => s.id).join(',')]);

  // Build display surveys from fresh data + manual order
  const displaySurveys = (() => {
    if (userSurveys.length === 0 || manualOrder.length === 0) return userSurveys;
    
    // Create a map of surveys by ID for quick lookup
    const surveysMap = new Map(userSurveys.map(s => [s.id, s]));
    
    // Build ordered list using fresh data
    return manualOrder.map(id => surveysMap.get(id)).filter(Boolean) as ScheduledSurveyWithRelations[];
  })();

  // Group surveys by date
  const surveysByDate = (() => {
    const grouped = new Map<string, ScheduledSurveyWithRelations[]>();
    
    displaySurveys.forEach(survey => {
      const dateKey = format(new Date(survey.scheduledDate), "yyyy-MM-dd");
      if (!grouped.has(dateKey)) {
        grouped.set(dateKey, []);
      }
      grouped.get(dateKey)!.push(survey);
    });
    
    // Sort by date (newest first)
    return Array.from(grouped.entries())
      .sort(([dateA], [dateB]) => new Date(dateA).getTime() - new Date(dateB).getTime());
  })();

  // Initialize ordered surveys when data changes or entering edit mode
  const handleEditMode = () => {
    setEditMode(!editMode);
  };

  // Toggle date section expanded/collapsed
  const toggleDateExpanded = (dateKey: string) => {
    setExpandedDates(prev => {
      const newSet = new Set(prev);
      if (newSet.has(dateKey)) {
        newSet.delete(dateKey);
      } else {
        newSet.add(dateKey);
      }
      return newSet;
    });
  };

  // Expand all dates by default when surveys load or change
  useEffect(() => {
    if (surveysByDate.length > 0) {
      const allDates = new Set(surveysByDate.map(([dateKey]) => dateKey));
      // Only update if the set of dates has changed
      if (allDates.size !== expandedDates.size || 
          !Array.from(allDates).every(date => expandedDates.has(date))) {
        setExpandedDates(allDates);
      }
    }
  }, [surveysByDate.map(([key]) => key).join(',')]);

  // Handle drag start
  const handleDragStart = (index: number) => {
    setDraggedIndex(index);
  };

  // Handle drag over
  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    if (draggedIndex === null || draggedIndex === index) return;

    // Reorder just the IDs
    const newOrder = [...manualOrder];
    const draggedId = newOrder[draggedIndex];
    newOrder.splice(draggedIndex, 1);
    newOrder.splice(index, 0, draggedId);

    setManualOrder(newOrder);
    setDraggedIndex(index);
  };

  // Save order - keeps the current order persisted in state
  const handleSaveOrder = () => {
    setEditMode(false);
    // Order is persisted in orderedSurveys state
    toast({ title: "Order saved successfully" });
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

  const getStatusBadge = (surveyStatus: string | null | undefined) => {
    switch (surveyStatus) {
      case 'ok':
        return { label: 'OK', className: 'bg-chart-2/20 text-chart-2 border-chart-2/40' };
      case 'need_to_call':
        return { label: 'Need to Call', className: 'bg-amber-500/20 text-amber-700 dark:text-amber-400 border-amber-500/40' };
      case 'no_activity':
        return { label: 'No Activity', className: 'bg-destructive/20 text-destructive border-destructive/40' };
      default:
        return null;
    }
  };

  const handleUnassignSurvey = (e: React.MouseEvent, surveyId: string) => {
    e.stopPropagation(); // Prevent opening the dialog
    unassignSurveyMutation.mutate(surveyId);
  };

  // Calculate route for a specific date
  const handleCalculateRoute = (dateKey: string, dateSurveys: ScheduledSurveyWithRelations[]) => {
    // Get surveys with valid coordinates for this date
    const validSurveys = dateSurveys.filter(s => 
      s.project?.latitude && s.project?.longitude
    );

    if (validSurveys.length === 0) {
      toast({ 
        title: "No geocoded locations",
        description: "Projects for this date need geocoded addresses to calculate routes.",
        variant: "destructive"
      });
      return;
    }

    setSelectedDateForRoute(dateKey);
    setRouteInfo(null); // Reset route info
    setShowRouteMap(true);
  };

  const handleRouteCalculated = (distance: number, duration: number, optimizedSurveyIds?: string[], userLocationUsed?: boolean) => {
    setRouteInfo({ distance, duration });
    setIsRoundTrip(!!userLocationUsed);

    // Automatically reorder surveys based on optimized route
    if (optimizedSurveyIds && optimizedSurveyIds.length > 0 && selectedDateForRoute) {
      // Get all current survey IDs in display order
      const currentOrder = displaySurveys.map(s => s.id);
      
      // Get surveys from the selected date
      const dateSurveys = surveysByDate.find(([dateKey]) => dateKey === selectedDateForRoute)?.[1] || [];
      const dateSurveyIds = new Set(dateSurveys.map(s => s.id));
      const optimizedSurveyIdSet = new Set(optimizedSurveyIds);
      
      // Separate geocoded (optimized) and non-geocoded surveys from this date
      const nonGeocodedSurveys = dateSurveys
        .filter(s => !optimizedSurveyIdSet.has(s.id))
        .map(s => s.id);
      
      // Build new order: remove all date surveys, keep others in place
      const newOrder = currentOrder.filter(id => !dateSurveyIds.has(id));
      
      // Find the position where the first survey from this date appears
      const firstDateSurveyIndex = currentOrder.findIndex(id => dateSurveyIds.has(id));
      
      // Insert optimized surveys followed by non-geocoded surveys at the original position
      const combinedDateSurveys = [...optimizedSurveyIds, ...nonGeocodedSurveys];
      
      if (firstDateSurveyIndex !== -1) {
        newOrder.splice(firstDateSurveyIndex, 0, ...combinedDateSurveys);
      } else {
        // If not found, append at the end
        newOrder.push(...combinedDateSurveys);
      }
      
      setManualOrder(newOrder);
      setEditMode(true); // Enable edit mode to show the reordering
      
      // Build toast message with warning if some surveys lack coordinates
      const roundTripText = userLocationUsed ? " (round trip from your location)" : "";
      const toastDescription = nonGeocodedSurveys.length > 0
        ? `${optimizedSurveyIds.length} surveys optimized${roundTripText}. ${nonGeocodedSurveys.length} survey(s) without coordinates placed at the end. Click "Save Order" to persist changes.`
        : `Surveys reordered for optimal route${roundTripText}. Click "Save Order" to persist changes.`;
      
      toast({
        title: "Route Optimized",
        description: toastDescription,
        variant: nonGeocodedSurveys.length > 0 ? "default" : "default",
      });
    }
  };

  const handleGeocodingError = (error: string) => {
    toast({
      title: "Geocoding Warning",
      description: error,
      variant: "default",
    });
  };

  const formatDistance = (meters: number) => {
    const km = meters / 1000;
    return km.toFixed(2) + " km";
  };

  const formatDuration = (seconds: number) => {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    if (hours > 0) {
      return `${hours}h ${minutes}m`;
    }
    return `${minutes}m`;
  };

  const handleSurveyClick = (survey: ScheduledSurveyWithRelations) => {
    // Don't open dialog in edit mode (for drag and drop)
    if (editMode) return;
    
    setSelectedSurvey(survey);
    // Default to template from client or scheduled survey if available, otherwise AI-only
    const defaultTemplateId = survey.client?.templateId || survey.templateId || "";
    setSelectedTemplateId(defaultTemplateId);
    // Default mode based on whether template is available
    setSurveyMode(defaultTemplateId ? "manual-template" : "ai-only");
    setShowMobileSurveyDialog(true);
  };

  const handleOpenMobileSurvey = () => {
    if (!selectedSurvey) return;

    if (surveyMode === "ai-only") {
      // AI-only mode: navigate to PWA with projectId, let user choose mode there
      if (selectedSurvey.project?.id) {
        setShowMobileSurveyDialog(false);
        setLocation(`/surveys/mobile?projectId=${selectedSurvey.project.id}`);
      } else {
        toast({
          title: "Error",
          description: "Project ID is required",
          variant: "destructive",
        });
      }
    } else if (surveyMode === "manual-template") {
      // Template mode: create survey and navigate to PWA
      if (!selectedTemplateId) {
        toast({
          title: "Template Required",
          description: "Please select a template for template mode",
          variant: "destructive",
        });
        return;
      }

      if (!selectedSurvey.projectId) {
        toast({
          title: "Error",
          description: "Project ID is required",
          variant: "destructive",
        });
        return;
      }

      createSurveyMutation.mutate({
        projectId: selectedSurvey.projectId,
        clientId: selectedSurvey.clientId,
        templateId: selectedTemplateId,
        surveyMode: "manual-template",
      });
    }
  };

  if (!userId) {
    return <div className="p-6">Invalid user ID</div>;
  }

  return (
    <div className="flex-1 overflow-auto">
      <div className="max-w-7xl mx-auto p-6 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-4xl font-semibold" data-testid="text-page-title">
              {user?.name || "User"}'s Agenda
            </h1>
            {user?.address && (
              <p className="text-muted-foreground mt-2 flex items-center gap-2">
                <MapPin className="h-4 w-4" />
                {user.address}
              </p>
            )}
          </div>
          <div className="flex gap-2">
            {userSurveys.length > 0 && (
              <Button
                onClick={editMode ? handleSaveOrder : handleEditMode}
                variant={editMode ? "default" : "outline"}
                data-testid="button-edit-order"
              >
                {editMode ? "Save Order" : "Edit Order"}
              </Button>
            )}
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Assigned Surveys ({displaySurveys.length})</CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="text-center py-8 text-muted-foreground">
                Loading...
              </div>
            ) : surveysByDate.length > 0 ? (
              <div className="space-y-3">
                {surveysByDate.map(([dateKey, dateSurveys]) => {
                  const isExpanded = expandedDates.has(dateKey);
                  const dateDisplay = format(new Date(dateKey), "EEEE, MMMM d, yyyy");
                  
                  return (
                    <Collapsible
                      key={dateKey}
                      open={isExpanded}
                      onOpenChange={() => toggleDateExpanded(dateKey)}
                    >
                      <Card>
                        <CollapsibleTrigger asChild>
                          <CardHeader className="cursor-pointer hover-elevate">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-3">
                                <CalendarIcon className="h-5 w-5 text-primary" />
                                <CardTitle className="text-lg">{dateDisplay}</CardTitle>
                                <Badge variant="secondary">{dateSurveys.length} survey{dateSurveys.length !== 1 ? 's' : ''}</Badge>
                              </div>
                              <div className="flex items-center gap-2">
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={(e) => {
                                    e.stopPropagation(); // Prevent collapsible toggle
                                    handleCalculateRoute(dateKey, dateSurveys);
                                  }}
                                  data-testid={`button-calculate-route-${dateKey}`}
                                >
                                  <Navigation className="h-4 w-4 mr-2" />
                                  Calculate Route
                                </Button>
                                {isExpanded ? (
                                  <ChevronUp className="h-5 w-5 text-muted-foreground" />
                                ) : (
                                  <ChevronDown className="h-5 w-5 text-muted-foreground" />
                                )}
                              </div>
                            </div>
                          </CardHeader>
                        </CollapsibleTrigger>
                        <CollapsibleContent>
                          <CardContent className="space-y-2 pt-0">
                            {dateSurveys.map((survey, index) => {
                              // Calculate global index for drag-and-drop
                              const globalIndex = displaySurveys.findIndex(s => s.id === survey.id);
                              
                              return (
                                <div
                                  key={survey.id}
                                  draggable={editMode}
                                  onDragStart={() => handleDragStart(globalIndex)}
                                  onDragOver={(e) => handleDragOver(e, globalIndex)}
                                  onClick={() => handleSurveyClick(survey)}
                                  className={`flex flex-col sm:flex-row items-start sm:items-center gap-3 p-3 rounded-md border hover-elevate active-elevate-2 ${
                                    editMode ? 'cursor-move' : 'cursor-pointer'
                                  } ${getStatusColor(survey.surveyStatus)}`}
                                  data-testid={`agenda-survey-${survey.id}`}
                                >
                                  <div className="flex items-center gap-2 w-full sm:w-auto">
                                    {editMode && (
                                      <GripVertical className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                                    )}
                                    
                                    <div className="flex-1 space-y-1 text-sm min-w-0">
                                      <div className="break-words">
                                        <span className="text-muted-foreground font-medium">Address: </span>
                                        <span className="font-medium">{survey.project?.address || 'N/A'}</span>
                                      </div>
                                      
                                      <div className="flex flex-wrap gap-x-4 gap-y-1">
                                        <div>
                                          <span className="text-muted-foreground">Client: </span>
                                          {survey.client?.number || survey.client?.name || 'N/A'}
                                        </div>
                                        
                                        <div>
                                          <span className="text-muted-foreground">Project: </span>
                                          {survey.project?.number || survey.project?.name || 'N/A'}
                                        </div>
                                      </div>
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-2 ml-auto">
                                    {getStatusBadge(survey.surveyStatus) && (
                                      <Badge 
                                        variant="outline" 
                                        className={getStatusBadge(survey.surveyStatus)!.className}
                                        data-testid={`badge-status-${survey.id}`}
                                      >
                                        {getStatusBadge(survey.surveyStatus)!.label}
                                      </Badge>
                                    )}
                                    {survey.project?.latitude && survey.project?.longitude && (
                                      <MapPin className="h-4 w-4 text-primary flex-shrink-0" />
                                    )}
                                    {editMode && (
                                      <Button
                                        size="icon"
                                        variant="ghost"
                                        onClick={(e) => handleUnassignSurvey(e, survey.id)}
                                        className="h-8 w-8 flex-shrink-0"
                                        data-testid={`button-unassign-${survey.id}`}
                                      >
                                        <X className="h-4 w-4" />
                                      </Button>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </CardContent>
                        </CollapsibleContent>
                      </Card>
                    </Collapsible>
                  );
                })}
              </div>
            ) : (
              <div className="text-center py-12">
                <CalendarIcon className="h-12 w-12 text-muted-foreground mx-auto mb-3" />
                <p className="text-muted-foreground">
                  No surveys assigned to this user yet.
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Route Map Dialog */}
        <Dialog open={showRouteMap} onOpenChange={setShowRouteMap}>
          <DialogContent className="max-w-4xl max-h-[90vh]">
            <DialogHeader>
              <DialogTitle>
                Optimized Route
                {selectedDateForRoute && (
                  <span className="text-sm font-normal text-muted-foreground ml-2">
                    - {format(new Date(selectedDateForRoute), "EEEE, MMMM d, yyyy")}
                  </span>
                )}
              </DialogTitle>
              {isRoundTrip && user?.address && (
                <p className="text-sm text-muted-foreground mt-2">
                  Round trip starting and ending at: {user.address}
                </p>
              )}
            </DialogHeader>
            <div className="space-y-4">
              {routeInfo && (
                <div className="flex gap-4 p-3 bg-muted rounded-md">
                  <div>
                    <span className="text-sm text-muted-foreground">Total Distance: </span>
                    <span className="font-semibold">{formatDistance(routeInfo.distance)}</span>
                  </div>
                  <div>
                    <span className="text-sm text-muted-foreground">Estimated Duration: </span>
                    <span className="font-semibold">{formatDuration(routeInfo.duration)}</span>
                  </div>
                </div>
              )}
              {selectedDateForRoute && (
                <RouteMapView 
                  surveys={surveysByDate.find(([dateKey]) => dateKey === selectedDateForRoute)?.[1] || []} 
                  startAddress={user?.address}
                  onRouteCalculated={handleRouteCalculated}
                  onGeocodingError={handleGeocodingError}
                />
              )}
            </div>
          </DialogContent>
        </Dialog>

        {/* Survey Start Dialog */}
        <AlertDialog open={showMobileSurveyDialog} onOpenChange={setShowMobileSurveyDialog}>
          <AlertDialogContent data-testid="dialog-mobile-survey-confirm" className="max-w-xl">
            <AlertDialogHeader>
              <AlertDialogTitle className="flex items-center gap-2">
                <Smartphone className="h-5 w-5 text-primary" />
                Start Survey
              </AlertDialogTitle>
              <AlertDialogDescription asChild>
                <div className="space-y-4">
                  {selectedSurvey && (
                    <div className="p-3 bg-muted rounded-md space-y-1 text-sm">
                      <div>
                        <span className="font-medium">Project:</span> {selectedSurvey.project?.name || selectedSurvey.project?.number || 'N/A'}
                      </div>
                      <div>
                        <span className="font-medium">Client:</span> {selectedSurvey.client?.name || selectedSurvey.client?.number || 'N/A'}
                      </div>
                      <div>
                        <span className="font-medium">Address:</span> {selectedSurvey.project?.address || 'N/A'}
                      </div>
                      <div>
                        <span className="font-medium">Date:</span> {format(new Date(selectedSurvey.scheduledDate), "MMMM d, yyyy")}
                      </div>
                    </div>
                  )}

                  <div className="space-y-3">
                    <Label>Survey Mode</Label>
                    <RadioGroup value={surveyMode} onValueChange={(value: any) => setSurveyMode(value)} data-testid="radiogroup-survey-mode">
                      <div className="flex items-center space-x-2">
                        <RadioGroupItem value="ai-only" id="ai-only" data-testid="radio-ai-only" />
                        <Label htmlFor="ai-only" className="font-normal cursor-pointer">
                          AI Survey (Mobile PWA)
                        </Label>
                      </div>
                      <div className="flex items-center space-x-2">
                        <RadioGroupItem value="manual-template" id="manual-template" data-testid="radio-manual-template" />
                        <Label htmlFor="manual-template" className="font-normal cursor-pointer">
                          Template Survey (Desktop)
                        </Label>
                      </div>
                    </RadioGroup>
                  </div>

                  {surveyMode === "manual-template" && (
                    <div className="space-y-2">
                      <Label htmlFor="template-select">Select Template</Label>
                      <Select value={selectedTemplateId} onValueChange={setSelectedTemplateId}>
                        <SelectTrigger id="template-select" data-testid="select-template">
                          <SelectValue placeholder="Select a template" />
                        </SelectTrigger>
                        <SelectContent>
                          {templates.map((template) => (
                            <SelectItem key={template.id} value={template.id}>
                              {template.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}
                </div>
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel data-testid="button-cancel-mobile-survey">Cancel</AlertDialogCancel>
              <AlertDialogAction 
                onClick={handleOpenMobileSurvey}
                data-testid="button-start-survey"
                disabled={(surveyMode === "manual-template" && !selectedTemplateId) || createSurveyMutation.isPending}
              >
                {createSurveyMutation.isPending ? "Creating..." : surveyMode === "ai-only" ? "Open Mobile Survey" : "Start Template Survey"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </div>
  );
}
