import { useEffect, useRef, useState } from "react";
import { MapContainer, TileLayer, Marker, useMap, type MarkerProps } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "leaflet-routing-machine";
import "leaflet-routing-machine/dist/leaflet-routing-machine.css";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { 
  MapPin, 
  Navigation, 
  X
} from "lucide-react";

// Fix for default marker icons in Leaflet with Vite
delete (L.Icon.Default.prototype as any)._getIconUrl;

// ClickableMarker component that properly handles click events
function ClickableMarker({ position, icon, onClick, ...props }: MarkerProps & { onClick: () => void }) {
  const markerRef = useRef<L.Marker>(null);

  useEffect(() => {
    const marker = markerRef.current;
    if (marker) {
      marker.on('click', onClick);
      return () => {
        marker.off('click', onClick);
      };
    }
  }, [onClick]);

  return <Marker ref={markerRef} position={position} icon={icon} {...props} />;
}

// Create status-based colored marker icons
const greenIcon = new L.Icon({
  iconRetinaUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-green.png',
  iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-green.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41]
});

const yellowIcon = new L.Icon({
  iconRetinaUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-yellow.png',
  iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-yellow.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41]
});

const redIcon = new L.Icon({
  iconRetinaUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-red.png',
  iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-red.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41]
});

const whiteIcon = new L.Icon({
  iconRetinaUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-grey.png',
  iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-grey.png',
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
  surveyStatus: string | null;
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

    // Remove existing routing control safely
    if (routingControlRef.current) {
      try {
        // Check if map is still valid before removing
        if (map && routingControlRef.current) {
          map.removeControl(routingControlRef.current);
        }
      } catch (error) {
        console.warn('Failed to remove routing control:', error);
      }
      routingControlRef.current = null;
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
      // Cleanup routing control when component unmounts or waypoints change
      if (routingControlRef.current) {
        try {
          // Only try to remove if the map still exists and is valid
          // Check getContainer to verify map is not destroyed
          const mapContainer = map.getContainer();
          if (mapContainer && routingControlRef.current) {
            map.removeControl(routingControlRef.current);
          }
        } catch (error) {
          // Silently handle cleanup errors - map may already be destroyed
          console.debug('Routing control cleanup skipped - map already destroyed');
        }
        routingControlRef.current = null;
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

  // Get the earliest survey for a project
  const getEarliestSurvey = (projectId: string): ScheduledSurveyWithRelations | null => {
    const projectSurveys = surveysByProject[projectId] || [];
    if (projectSurveys.length === 0) return null;
    
    return projectSurveys.reduce((earliest, current) => {
      const earliestDate = new Date(earliest.scheduledDate);
      const currentDate = new Date(current.scheduledDate);
      return currentDate < earliestDate ? current : earliest;
    });
  };

  // Get the icon based on survey status and selection state
  const getMarkerIcon = (projectId: string): L.Icon => {
    // If any survey from this project is selected, show white icon
    if (isProjectSelected(projectId)) {
      return whiteIcon;
    }
    
    // Otherwise, show status color based on earliest survey's status
    const earliestSurvey = getEarliestSurvey(projectId);
    if (!earliestSurvey) return greenIcon; // default fallback
    
    switch (earliestSurvey.surveyStatus) {
      case 'ok':
        return greenIcon;
      case 'need_to_call':
        return yellowIcon;
      case 'no_activity':
        return redIcon;
      default:
        return greenIcon; // default for no status
    }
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

  // When marker is clicked, select the earliest survey from that project
  const handleMarkerClick = (projectId: string) => {
    const earliestSurvey = getEarliestSurvey(projectId);
    if (earliestSurvey) {
      // Toggle survey selection for assignment
      onToggleSurveySelection(earliestSurvey.id);
      
      // Also toggle marker selection for route planning
      setSelectedMarkers((prev) => {
        if (prev.includes(projectId)) {
          return prev.filter((id) => id !== projectId);
        } else {
          return [...prev, projectId];
        }
      });
    }
  };

  const handleClearRoute = () => {
    // Clear all selected surveys in the parent component
    selectedMarkers.forEach((projectId) => {
      const earliestSurvey = getEarliestSurvey(projectId);
      if (earliestSurvey && selectedSurveyIds.includes(earliestSurvey.id)) {
        onToggleSurveySelection(earliestSurvey.id);
      }
    });
    
    // Clear local state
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
                const markerIcon = getMarkerIcon(location.projectId);
                const isSelected = isProjectSelected(location.projectId);
                return (
                  <ClickableMarker
                    key={`${location.projectId}-${isSelected}`}
                    position={location.position}
                    icon={markerIcon}
                    onClick={() => handleMarkerClick(location.projectId)}
                  />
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
