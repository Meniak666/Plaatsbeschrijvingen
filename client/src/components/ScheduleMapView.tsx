import { useEffect, useRef, useState } from "react";
import { MapContainer, TileLayer, Marker, Popup, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "leaflet-routing-machine";
import "leaflet-routing-machine/dist/leaflet-routing-machine.css";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { 
  Building2, 
  ClipboardList, 
  MapPin, 
  Navigation, 
  X,
  Calendar as CalendarIcon 
} from "lucide-react";
import { format } from "date-fns";

// Fix for default marker icons in Leaflet with Vite
delete (L.Icon.Default.prototype as any)._getIconUrl;

// Create icon instances - using consistent configuration
const defaultIcon = new L.Icon({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41]
});

// Green marker icon for selected pins
const greenIcon = new L.Icon({
  iconRetinaUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-green.png',
  iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-green.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41]
});

type Project = {
  id: string;
  name: string;
  address: string | null;
  latitude: string | null;
  longitude: string | null;
};

type ScheduledSurveyWithRelations = {
  id: string;
  scheduledDate: Date | string;
  status: string;
  completedAt: Date | string | null;
  completedBy: string | null;
  client?: {
    id: string;
    name: string;
  };
  template?: {
    id: string;
    name: string;
  };
  project?: Project;
};

type ScheduleMapViewProps = {
  surveys: ScheduledSurveyWithRelations[];
  selectedSurveyIds: string[];
  onToggleSurveySelection: (surveyId: string) => void;
};

function RoutingMachine({ waypoints }: { waypoints: L.LatLng[] }) {
  const map = useMap();
  const routingControlRef = useRef<L.Routing.Control | null>(null);

  useEffect(() => {
    if (!map || waypoints.length < 2) return;

    // Remove existing routing control
    if (routingControlRef.current) {
      map.removeControl(routingControlRef.current);
    }

    // Create new routing control
    const routingControl = L.Routing.control({
      waypoints: waypoints,
      router: L.Routing.osrmv1({
        serviceUrl: 'https://router.project-osrm.org/route/v1'
      }),
      lineOptions: {
        styles: [{ color: '#3b82f6', weight: 4, opacity: 0.7 }],
        extendToWaypoints: true,
        missingRouteTolerance: 0
      },
      show: true,
      addWaypoints: false,
      routeWhileDragging: false,
      fitSelectedRoutes: true,
      showAlternatives: false,
    }).addTo(map);

    routingControlRef.current = routingControl;

    return () => {
      if (routingControlRef.current) {
        map.removeControl(routingControlRef.current);
      }
    };
  }, [map, waypoints]);

  return null;
}

export default function ScheduleMapView({ surveys, selectedSurveyIds, onToggleSurveySelection }: ScheduleMapViewProps) {
  const [selectedMarkers, setSelectedMarkers] = useState<string[]>([]);
  const [showRoute, setShowRoute] = useState(false);

  // Filter surveys that have valid coordinates
  const surveysWithLocation = surveys.filter(
    (survey) => 
      survey.project?.latitude && 
      survey.project?.longitude &&
      !isNaN(parseFloat(survey.project.latitude)) &&
      !isNaN(parseFloat(survey.project.longitude))
  );

  // Group surveys by project to avoid duplicate markers
  const surveysByProject = surveysWithLocation.reduce((acc, survey) => {
    const projectId = survey.project?.id;
    if (projectId) {
      if (!acc[projectId]) {
        acc[projectId] = [];
      }
      acc[projectId].push(survey);
    }
    return acc;
  }, {} as Record<string, ScheduledSurveyWithRelations[]>);
  
  // Check if any survey from a project is selected for assignment
  const isProjectSelected = (projectId: string) => {
    const projectSurveys = surveysByProject[projectId] || [];
    return projectSurveys.some(survey => selectedSurveyIds.includes(survey.id));
  };

  const projectLocations = Object.entries(surveysByProject).map(([projectId, surveys]) => {
    const survey = surveys[0]; // Take first survey for project info
    return {
      projectId,
      project: survey.project!,
      surveys,
      position: [
        parseFloat(survey.project!.latitude!),
        parseFloat(survey.project!.longitude!)
      ] as [number, number],
    };
  });

  const center: [number, number] = projectLocations.length > 0
    ? projectLocations[0].position
    : [50.8503, 4.3517]; // Brussels, Belgium as default

  const handleMarkerClick = (projectId: string) => {
    setSelectedMarkers((prev) => {
      if (prev.includes(projectId)) {
        return prev.filter((id) => id !== projectId);
      } else {
        return [...prev, projectId];
      }
    });
  };

  const handleClearRoute = () => {
    setSelectedMarkers([]);
    setShowRoute(false);
  };

  const handleCalculateRoute = () => {
    if (selectedMarkers.length >= 2) {
      setShowRoute(true);
    }
  };

  const waypoints = showRoute
    ? selectedMarkers
        .map((projectId) => {
          const location = projectLocations.find((loc) => loc.projectId === projectId);
          return location ? L.latLng(location.position[0], location.position[1]) : null;
        })
        .filter((point): point is L.LatLng => point !== null)
    : [];

  const getStatusColor = (survey: ScheduledSurveyWithRelations) => {
    if (survey.completedAt || survey.status === 'completed') {
      return "bg-chart-2 text-white";
    }
    return "bg-chart-3 text-white";
  };

  if (surveysWithLocation.length === 0) {
    return (
      <Card>
        <CardContent className="p-12">
          <div className="text-center text-muted-foreground">
            <MapPin className="h-16 w-16 mx-auto mb-4 opacity-50" />
            <p className="text-lg font-medium mb-2">No locations to display</p>
            <p className="text-sm max-w-md mx-auto">
              Projects need to have latitude and longitude coordinates set to appear on the map.
              Add coordinates to your projects to use the map view.
            </p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {selectedMarkers.length > 0 && (
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between gap-4 flex-wrap">
              <div className="flex items-center gap-2">
                <Navigation className="h-5 w-5 text-primary" />
                <span className="font-medium">
                  {selectedMarkers.length} location{selectedMarkers.length !== 1 ? 's' : ''} selected
                </span>
              </div>
              <div className="flex items-center gap-2">
                {selectedMarkers.length >= 2 && (
                  <Button
                    onClick={handleCalculateRoute}
                    disabled={showRoute}
                    data-testid="button-calculate-route"
                  >
                    <Navigation className="h-4 w-4 mr-2" />
                    {showRoute ? 'Route Displayed' : 'Calculate Route'}
                  </Button>
                )}
                <Button
                  variant="outline"
                  onClick={handleClearRoute}
                  data-testid="button-clear-route"
                >
                  <X className="h-4 w-4 mr-2" />
                  Clear
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="p-0">
          <div style={{ height: '600px', width: '100%' }}>
            <MapContainer
              center={center}
              zoom={13}
              style={{ height: '100%', width: '100%', borderRadius: '0.5rem' }}
              data-testid="map-container"
            >
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
              
              {projectLocations.map((location) => {
                const isSelected = isProjectSelected(location.projectId);
                return (
                  <Marker
                    key={`${location.projectId}-${isSelected}`}
                    position={location.position}
                    icon={isSelected ? greenIcon : defaultIcon}
                    eventHandlers={{
                      click: () => handleMarkerClick(location.projectId),
                    }}
                  >
                  <Popup>
                    <div className="p-2 min-w-[250px]">
                      <div className="font-semibold text-base mb-2 flex items-center gap-2">
                        <Building2 className="h-4 w-4" />
                        {location.project.name}
                      </div>
                      {location.project.address && (
                        <div className="text-sm text-muted-foreground mb-3 flex items-start gap-2">
                          <MapPin className="h-4 w-4 mt-0.5 flex-shrink-0" />
                          <span>{location.project.address}</span>
                        </div>
                      )}
                      <div className="space-y-2">
                        <div className="font-medium text-sm">
                          Scheduled Reports ({location.surveys.length})
                        </div>
                        {location.surveys.map((survey) => (
                          <div
                            key={survey.id}
                            className={`text-sm p-2 rounded space-y-1 cursor-pointer hover-elevate ${
                              selectedSurveyIds.includes(survey.id) ? 'bg-accent' : 'bg-muted'
                            }`}
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleSurveySelection(survey.id);
                            }}
                          >
                            <div className="flex items-center gap-2">
                              <input
                                type="checkbox"
                                checked={selectedSurveyIds.includes(survey.id)}
                                onChange={() => onToggleSurveySelection(survey.id)}
                                className="h-4 w-4"
                                onClick={(e) => e.stopPropagation()}
                                data-testid={`checkbox-map-survey-${survey.id}`}
                              />
                              <div className="flex-1">
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-1">
                                    <CalendarIcon className="h-3 w-3" />
                                    <span className="text-xs">
                                      {format(new Date(survey.scheduledDate), "MMM d, h:mm a")}
                                    </span>
                                  </div>
                                  <Badge className={getStatusColor(survey)} variant="secondary">
                                    {survey.completedAt || survey.status === 'completed' ? 'Done' : 'Pending'}
                                  </Badge>
                                </div>
                                <div className="flex items-center gap-1 mt-1">
                                  <ClipboardList className="h-3 w-3" />
                                  <span className="text-xs truncate">{survey.template?.name}</span>
                                </div>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                      <Button
                        size="sm"
                        variant={selectedMarkers.includes(location.projectId) ? "default" : "outline"}
                        className="w-full mt-3"
                        onClick={() => handleMarkerClick(location.projectId)}
                      >
                        {selectedMarkers.includes(location.projectId) ? 'Selected for Route' : 'Add to Route'}
                      </Button>
                    </div>
                  </Popup>
                </Marker>
                );
              })}

              {showRoute && waypoints.length >= 2 && (
                <RoutingMachine waypoints={waypoints} />
              )}
            </MapContainer>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
