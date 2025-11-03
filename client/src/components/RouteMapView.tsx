import { useEffect, useRef, useState } from "react";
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
  onRouteCalculated?: (distance: number, duration: number, optimizedSurveyIds?: string[], userLocationUsed?: boolean) => void;
  onGeocodingError?: (error: string) => void;
};

export default function RouteMapView({ surveys, startAddress, onRouteCalculated, onGeocodingError }: RouteMapViewProps) {
  const mapRef = useRef<L.Map | null>(null);
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const routingControlRef = useRef<any>(null);
  const [userLocation, setUserLocation] = useState<{ lat: number; lon: number } | null>(null);

  // Geocode user's address
  useEffect(() => {
    if (!startAddress) {
      setUserLocation(null);
      return;
    }

    const geocodeAddress = async () => {
      try {
        const response = await fetch(
          `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(startAddress)}&limit=1`
        );
        const data = await response.json();
        
        if (data && data.length > 0) {
          setUserLocation({
            lat: parseFloat(data[0].lat),
            lon: parseFloat(data[0].lon)
          });
        } else {
          const errorMsg = "Could not geocode user address. Route will start from first survey.";
          setUserLocation(null);
          if (onGeocodingError) {
            onGeocodingError(errorMsg);
          }
        }
      } catch (error) {
        console.error("Geocoding error:", error);
        const errorMsg = "Failed to geocode user address. Route will start from first survey.";
        setUserLocation(null);
        if (onGeocodingError) {
          onGeocodingError(errorMsg);
        }
      }
    };

    geocodeAddress();
  }, [startAddress]); // Only re-geocode when address changes, not when callback changes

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

    // Add user's location as the first waypoint if available
    if (userLocation) {
      waypoints.push(L.latLng(userLocation.lat, userLocation.lon));
    }
    
    // Add all survey locations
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

    // Add user's location as the last waypoint to complete the round trip
    if (userLocation) {
      waypoints.push(L.latLng(userLocation.lat, userLocation.lon));
    }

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
          // Check if this is the user's start location (first waypoint when user location exists)
          const isUserStart = userLocation && i === 0;
          // Check if this is the user's end location (last waypoint when user location exists)
          const isUserEnd = userLocation && i === n - 1;
          
          if (isUserStart || isUserEnd) {
            // User location marker with text-based icon
            const iconLabel = isUserStart ? 'S' : 'E';
            const iconColor = isUserStart ? 'bg-chart-2' : 'bg-chart-1';
            const marker = L.marker(waypoint.latLng, {
              draggable: false,
              icon: L.divIcon({
                className: "custom-marker",
                html: `<div class="flex items-center justify-center w-10 h-10 rounded-full ${iconColor} text-white font-bold text-lg border-2 border-white shadow-md">${iconLabel}</div>`,
                iconSize: [40, 40],
                iconAnchor: [20, 20],
              }),
            });

            marker.bindPopup(`
              <div class="font-semibold">${isUserStart ? 'Start' : 'End'}: Your Location</div>
              <div class="text-sm text-gray-600">${startAddress}</div>
            `);

            return marker;
          }

          // Survey location marker - adjust index to account for user start location
          const surveyIndex = userLocation ? i - 1 : i;
          const survey = optimizedSurveys[surveyIndex];
          const displayNumber = surveyIndex + 1; // Number for surveys (1, 2, 3...)
          
          const marker = L.marker(waypoint.latLng, {
            draggable: false,
            icon: L.divIcon({
              className: "custom-marker",
              html: `<div class="flex items-center justify-center w-8 h-8 rounded-full bg-primary text-primary-foreground font-bold text-sm border-2 border-white shadow-md">${displayNumber}</div>`,
              iconSize: [32, 32],
              iconAnchor: [16, 16],
            }),
          });

          if (survey?.project?.address) {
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
            onRouteCalculated(distance, duration, optimizedSurveyIds, !!userLocation);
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
  }, [surveys, startAddress, onRouteCalculated, userLocation]);

  return (
    <div 
      ref={mapContainerRef} 
      className="w-full h-[600px] rounded-md border"
      data-testid="route-map"
    />
  );
}
