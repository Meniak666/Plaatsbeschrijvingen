import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "leaflet-routing-machine";
import "leaflet-routing-machine/dist/leaflet-routing-machine.css";

// Fix for default marker icons
import icon from "leaflet/dist/images/marker-icon.png";
import iconShadow from "leaflet/dist/images/marker-shadow.png";

const DefaultIcon = L.icon({
  iconUrl: icon,
  shadowUrl: iconShadow,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
});

L.Marker.prototype.options.icon = DefaultIcon;

type Survey = {
  id: string;
  scheduledDate: Date | string;
  project?: {
    id: string;
    name: string;
    address: string | null;
    latitude: string | null;
    longitude: string | null;
  };
};

type RouteMapViewProps = {
  surveys: Survey[];
  startAddress?: string | null;
  onRouteCalculated?: (distance: number, duration: number, optimizedSurveyIds?: string[]) => void;
};

export default function RouteMapView({ surveys, startAddress, onRouteCalculated }: RouteMapViewProps) {
  const mapRef = useRef<L.Map | null>(null);
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const routingControlRef = useRef<any>(null);

  // Calculate distance between two coordinates (Haversine formula)
  const calculateDistance = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
    const R = 6371e3; // Earth's radius in meters
    const φ1 = lat1 * Math.PI / 180;
    const φ2 = lat2 * Math.PI / 180;
    const Δφ = (lat2 - lat1) * Math.PI / 180;
    const Δλ = (lon2 - lon1) * Math.PI / 180;

    const a = Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
              Math.cos(φ1) * Math.cos(φ2) *
              Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    return R * c; // Distance in meters
  };

  // Nearest neighbor algorithm for route optimization
  const optimizeSurveyOrder = (surveysToOptimize: Survey[]): Survey[] => {
    if (surveysToOptimize.length <= 2) return surveysToOptimize;

    const unvisited = [...surveysToOptimize];
    const optimized: Survey[] = [];
    
    // Start with the first survey
    let current = unvisited.shift()!;
    optimized.push(current);

    // Keep finding the nearest unvisited survey
    while (unvisited.length > 0) {
      let nearestIndex = 0;
      let nearestDistance = Infinity;

      const currentLat = parseFloat(current.project!.latitude!);
      const currentLon = parseFloat(current.project!.longitude!);

      unvisited.forEach((survey, index) => {
        const surveyLat = parseFloat(survey.project!.latitude!);
        const surveyLon = parseFloat(survey.project!.longitude!);
        const distance = calculateDistance(currentLat, currentLon, surveyLat, surveyLon);

        if (distance < nearestDistance) {
          nearestDistance = distance;
          nearestIndex = index;
        }
      });

      current = unvisited.splice(nearestIndex, 1)[0];
      optimized.push(current);
    }

    return optimized;
  };

  useEffect(() => {
    if (!mapContainerRef.current) return;

    // Initialize map - always create a fresh instance if it doesn't exist or was destroyed
    if (!mapRef.current || !mapRef.current.getContainer()) {
      if (mapRef.current) {
        try {
          mapRef.current.remove();
        } catch (e) {
          // Map already removed
        }
      }
      
      mapRef.current = L.map(mapContainerRef.current).setView([50.8503, 4.3517], 8);

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      }).addTo(mapRef.current);
    }

    const map = mapRef.current;

    // Filter surveys with valid coordinates
    const validSurveys = surveys.filter(
      (s) => s.project?.latitude && s.project?.longitude
    );

    if (validSurveys.length === 0) {
      return;
    }

    // Optimize survey order using nearest neighbor algorithm
    const optimizedSurveys = optimizeSurveyOrder(validSurveys);
    const optimizedSurveyIds = optimizedSurveys.map(s => s.id);

    // Create waypoints array from optimized order
    const waypoints: L.LatLng[] = [];

    // If there's a start address, we'd need to geocode it first
    // For now, start from the first survey location
    
    optimizedSurveys.forEach((survey) => {
      if (survey.project?.latitude && survey.project?.longitude) {
        waypoints.push(
          L.latLng(
            parseFloat(survey.project.latitude),
            parseFloat(survey.project.longitude)
          )
        );
      }
    });

    // Remove existing routing control if any
    if (routingControlRef.current) {
      map.removeControl(routingControlRef.current);
    }

    // Create routing control
    if (waypoints.length >= 2) {
      const routingControl = (L as any).Routing.control({
        waypoints: waypoints,
        routeWhileDragging: true,
        showAlternatives: false,
        addWaypoints: false,
        lineOptions: {
          styles: [{ color: "#3b82f6", weight: 4, opacity: 0.7 }],
        },
        createMarker: (i: number, waypoint: any, n: number) => {
          const survey = optimizedSurveys[i];
          const marker = L.marker(waypoint.latLng, {
            draggable: false,
            icon: L.divIcon({
              className: "custom-marker",
              html: `<div class="flex items-center justify-center w-8 h-8 rounded-full bg-primary text-primary-foreground font-bold text-sm border-2 border-white shadow-md">${i + 1}</div>`,
              iconSize: [32, 32],
              iconAnchor: [16, 16],
            }),
          });

          if (survey.project?.address) {
            marker.bindPopup(`
              <div class="font-semibold">${survey.project.name || 'Project'}</div>
              <div class="text-sm text-gray-600">${survey.project.address}</div>
            `);
          }

          return marker;
        },
      }).addTo(map);

      routingControlRef.current = routingControl;

      // Listen for route found event
      routingControl.on("routesfound", (e: any) => {
        const routes = e.routes;
        if (routes && routes.length > 0) {
          const route = routes[0];
          const distance = route.summary.totalDistance; // in meters
          const duration = route.summary.totalTime; // in seconds

          if (onRouteCalculated) {
            onRouteCalculated(distance, duration, optimizedSurveyIds);
          }
        }
      });

      // Fit map to show all waypoints
      const group = L.featureGroup(
        waypoints.map((wp) => L.marker(wp))
      );
      map.fitBounds(group.getBounds().pad(0.1));
    } else if (waypoints.length === 1) {
      // Single location - just show a marker
      const marker = L.marker(waypoints[0], {
        icon: DefaultIcon,
      });

      const survey = validSurveys[0];
      if (survey.project?.address) {
        marker.bindPopup(`
          <div class="font-semibold">${survey.project.name || 'Project'}</div>
          <div class="text-sm text-gray-600">${survey.project.address}</div>
        `);
      }

      marker.addTo(map);
      map.setView(waypoints[0], 13);
    }

    return () => {
      // Cleanup routing control properly to avoid "removeLayer" errors
      if (routingControlRef.current && mapRef.current) {
        try {
          // Clear waypoints first to clean up internal routing state
          if (routingControlRef.current.setWaypoints) {
            routingControlRef.current.setWaypoints([]);
          }
          
          // Remove event listeners
          routingControlRef.current.off();
          
          // Now safely remove the control from the map
          mapRef.current.removeControl(routingControlRef.current);
        } catch (e) {
          console.log('[ROUTE MAP] Routing control cleanup error (ignored):', e);
        }
        routingControlRef.current = null;
      }
      
      // Don't remove the map instance here - let it persist for dialog reopen
      // Only clear the routing control reference
    };
  }, [surveys, startAddress, onRouteCalculated]);

  return (
    <div 
      ref={mapContainerRef} 
      className="w-full h-[600px] rounded-md border"
      data-testid="route-map"
    />
  );
}
