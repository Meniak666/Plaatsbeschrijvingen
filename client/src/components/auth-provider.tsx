import { createContext, useContext, useEffect, useState } from "react";
import { useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";

interface User {
  id: string;
  email: string;
  name: string;
}

interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  isAuthenticated: boolean;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  isLoading: true,
  isAuthenticated: false,
});

export function useAuth() {
  return useContext(AuthContext);
}

const publicRoutes = [
  "/login",
  "/forgot-password",
  "/reset-password",
  "/setup-password",
];

function isPublicRoute(path: string): boolean {
  return publicRoutes.some(route => {
    // Handle exact matches
    if (route === path) return true;
    // Handle dynamic routes (e.g., /reset-password/:token)
    if (route.includes("/:")) {
      const routePattern = route.replace(/:[^/]+/g, "[^/]+");
      const regex = new RegExp(`^${routePattern}$`);
      return regex.test(path);
    }
    // Handle paths that start with the route
    return path.startsWith(route + "/");
  });
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [location, setLocation] = useLocation();
  const [initialCheckDone, setInitialCheckDone] = useState(false);

  const { data: user, isLoading, error } = useQuery<User>({
    queryKey: ["/api/auth/me"],
    retry: false,
    staleTime: 0, // Always refetch to get current auth state
  });

  const isAuthenticated = !!user && !error;

  useEffect(() => {
    // Mark initial check as done after first load
    if (!isLoading && !initialCheckDone) {
      setInitialCheckDone(true);
    }
  }, [isLoading, initialCheckDone]);

  useEffect(() => {
    // Only run redirects after initial check is done
    if (!initialCheckDone || isLoading) {
      return;
    }

    const currentIsPublic = isPublicRoute(location);
    
    // If user is not authenticated and trying to access protected route
    if (!isAuthenticated && !currentIsPublic) {
      setLocation("/login");
    }
    
    // If user is authenticated and on login page, redirect to home
    if (isAuthenticated && location === "/login") {
      setLocation("/");
    }
  }, [isAuthenticated, location, initialCheckDone, isLoading, setLocation]);

  // Show loading state while checking authentication on initial load
  if (!initialCheckDone && isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center">
          <div className="h-8 w-8 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto"></div>
          <p className="mt-4 text-muted-foreground">Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <AuthContext.Provider value={{ user: user || null, isLoading, isAuthenticated }}>
      {children}
    </AuthContext.Provider>
  );
}
