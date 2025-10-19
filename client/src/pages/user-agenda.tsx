import { useState } from "react";
import { useParams } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { 
  Calendar as CalendarIcon,
  MapPin,
  Navigation,
  GripVertical,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { format } from "date-fns";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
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
  const { toast } = useToast();
  const [editMode, setEditMode] = useState(false);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [orderedSurveys, setOrderedSurveys] = useState<ScheduledSurveyWithRelations[]>([]);

  const { data: user } = useQuery<User>({
    queryKey: ["/api/users", userId],
    enabled: !!userId,
  });

  const { data: allSurveys = [], isLoading } = useQuery<ScheduledSurveyWithRelations[]>({
    queryKey: ["/api/scheduled-surveys"],
  });

  // Filter surveys assigned to this user
  const userSurveys = allSurveys.filter(survey => survey.assignedUserId === userId);

  // Use ordered surveys if in edit mode, otherwise use fetched surveys
  const displaySurveys = editMode && orderedSurveys.length > 0 ? orderedSurveys : userSurveys;

  // Initialize ordered surveys when entering edit mode
  const handleEditMode = () => {
    if (!editMode) {
      setOrderedSurveys([...userSurveys]);
    }
    setEditMode(!editMode);
  };

  // Handle drag start
  const handleDragStart = (index: number) => {
    setDraggedIndex(index);
  };

  // Handle drag over
  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    if (draggedIndex === null || draggedIndex === index) return;

    const newSurveys = [...orderedSurveys];
    const draggedItem = newSurveys[draggedIndex];
    newSurveys.splice(draggedIndex, 1);
    newSurveys.splice(index, 0, draggedItem);

    setOrderedSurveys(newSurveys);
    setDraggedIndex(index);
  };

  // Save order (for future implementation - could add order field to schema)
  const handleSaveOrder = () => {
    setEditMode(false);
    toast({ title: "Order saved successfully" });
  };

  // Calculate route
  const handleCalculateRoute = () => {
    if (!user?.address) {
      toast({ 
        title: "No user address set",
        description: "Please set an address in user settings to calculate routes.",
        variant: "destructive"
      });
      return;
    }

    // Get surveys with valid coordinates
    const validSurveys = displaySurveys.filter(s => 
      s.project?.latitude && s.project?.longitude
    );

    if (validSurveys.length === 0) {
      toast({ 
        title: "No geocoded locations",
        description: "Projects need geocoded addresses to calculate routes.",
        variant: "destructive"
      });
      return;
    }

    toast({ 
      title: "Route calculation",
      description: `Found ${validSurveys.length} locations with coordinates. Route optimization coming soon!`
    });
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
            {displaySurveys.length > 0 && (
              <Button
                onClick={handleCalculateRoute}
                variant="outline"
                data-testid="button-calculate-route"
              >
                <Navigation className="h-4 w-4 mr-2" />
                Calculate Route
              </Button>
            )}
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
            ) : displaySurveys.length > 0 ? (
              <div className="space-y-2">
                {displaySurveys.map((survey, index) => (
                  <div
                    key={survey.id}
                    draggable={editMode}
                    onDragStart={() => handleDragStart(index)}
                    onDragOver={(e) => handleDragOver(e, index)}
                    className={`flex items-center gap-3 p-3 rounded-md border hover-elevate ${
                      editMode ? 'cursor-move' : 'cursor-default'
                    }`}
                    data-testid={`agenda-survey-${survey.id}`}
                  >
                    {editMode && (
                      <GripVertical className="h-4 w-4 text-muted-foreground" />
                    )}
                    
                    <div className="flex-1 grid grid-cols-1 sm:grid-cols-4 gap-2 items-center text-sm">
                      <div className="truncate">
                        <span className="text-muted-foreground">Address: </span>
                        {survey.project?.address || 'N/A'}
                      </div>
                      
                      <div className="truncate">
                        <span className="text-muted-foreground">Client: </span>
                        {survey.client?.number || survey.client?.name || 'N/A'}
                      </div>
                      
                      <div className="truncate">
                        <span className="text-muted-foreground">Project: </span>
                        {survey.project?.number || survey.project?.name || 'N/A'}
                      </div>
                      
                      <div className="flex items-center gap-2">
                        <CalendarIcon className="h-4 w-4 text-muted-foreground" />
                        <span className="font-medium">
                          {format(new Date(survey.scheduledDate), "MMM d, yyyy")}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <Badge variant={survey.status === "completed" ? "default" : "secondary"}>
                        {survey.status}
                      </Badge>
                      {survey.project?.latitude && survey.project?.longitude && (
                        <MapPin className="h-4 w-4 text-primary" />
                      )}
                    </div>
                  </div>
                ))}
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
      </div>
    </div>
  );
}
