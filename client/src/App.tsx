import { Switch, Route, useLocation } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/app-sidebar";
import { ThemeProvider } from "@/components/theme-provider";
import { ThemeToggle } from "@/components/theme-toggle";
import { AuthProvider } from "@/components/auth-provider";
import "./i18n";

import Dashboard from "@/pages/dashboard";
import Clients from "@/pages/clients";
import Projects from "@/pages/projects";
import Contacts from "@/pages/contacts";
import Reports from "@/pages/reports";
import ConductSurveyMobileV2 from "@/pages/conduct-survey-mobile-v2";
import SurveyReportPreview from "@/pages/survey-report-preview";
import Schedule from "@/pages/schedule";
import UserAgenda from "@/pages/user-agenda";
import EmailTemplates from "@/pages/email-templates";
import Documents from "@/pages/documents";
import Settings from "@/pages/settings";
import ReportTemplates from "@/pages/report-templates";
import ReportTemplateBuilder from "@/pages/report-template-builder";
import AIManagementPage from "@/pages/ai-management";
import SurveyTemplatesPage from "@/pages/survey-templates";
import LocationTemplatesPage from "@/pages/location-templates";
import LocationSurveysPage from "@/pages/location-surveys";
import ConductLocationSurveyPage from "@/pages/conduct-location-survey";
import LoginPage from "@/pages/login";
import ForgotPasswordPage from "@/pages/forgot-password";
import ResetPasswordPage from "@/pages/reset-password";
import SetupPasswordPage from "@/pages/setup-password";
import NotFound from "@/pages/not-found";

function Router() {
  return (
    <Switch>
      <Route path="/login" component={LoginPage} />
      <Route path="/forgot-password" component={ForgotPasswordPage} />
      <Route path="/reset-password/:token" component={ResetPasswordPage} />
      <Route path="/setup-password/:token" component={SetupPasswordPage} />
      <Route path="/" component={Dashboard} />
      <Route path="/clients" component={Clients} />
      <Route path="/projects" component={Projects} />
      <Route path="/contacts" component={Contacts} />
      <Route path="/surveys" component={Reports} />
      <Route path="/surveys/mobile" component={ConductSurveyMobileV2} />
      <Route path="/surveys/:surveyId/report/:templateId" component={SurveyReportPreview} />
      <Route path="/schedule/user/:userId" component={UserAgenda} />
      <Route path="/schedule" component={Schedule} />
      <Route path="/survey-templates" component={SurveyTemplatesPage} />
      <Route path="/location-templates" component={LocationTemplatesPage} />
      <Route path="/location-surveys/:id" component={ConductLocationSurveyPage} />
      <Route path="/location-surveys" component={LocationSurveysPage} />
      <Route path="/email-templates" component={EmailTemplates} />
      <Route path="/document-templates" component={EmailTemplates} />
      <Route path="/report-templates/:id/builder" component={ReportTemplateBuilder} />
      <Route path="/report-templates" component={ReportTemplates} />
      <Route path="/documents" component={Documents} />
      {/* AI Management - unified interface */}
      <Route path="/ai-management/:tab?" component={AIManagementPage} />
      {/* Backwards compatibility - redirect old URLs to new structure */}
      <Route path="/ai-domains" component={AIManagementPage} />
      <Route path="/ai-feedback" component={AIManagementPage} />
      <Route path="/ai-training" component={AIManagementPage} />
      <Route path="/settings" component={Settings} />
      <Route component={NotFound} />
    </Switch>
  );
}

function AppLayout() {
  const [location] = useLocation();
  
  // Check if current route is a public route (login, password reset, etc.)
  const publicRoutes = ["/login", "/forgot-password"];
  const isPublicRoute = publicRoutes.some(route => location.startsWith(route)) || 
                       location.includes("/reset-password/") || 
                       location.includes("/setup-password/");

  const sidebarStyle = {
    "--sidebar-width": "16rem",
    "--sidebar-width-icon": "3rem",
  } as React.CSSProperties;

  if (isPublicRoute) {
    // Public routes without sidebar
    return (
      <>
        <Router />
        <Toaster />
      </>
    );
  }

  // Protected routes with sidebar
  return (
    <SidebarProvider style={sidebarStyle}>
      <div className="flex h-screen w-full">
        <AppSidebar />
        <div className="flex flex-col flex-1 min-w-0">
          <header className="flex items-center justify-between h-14 px-6 border-b bg-background sticky top-0 z-10">
            <SidebarTrigger data-testid="button-sidebar-toggle" />
            <ThemeToggle />
          </header>
          <main className="flex-1 overflow-auto">
            <Router />
          </main>
        </div>
      </div>
      <Toaster />
    </SidebarProvider>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider defaultTheme="light" storageKey="safetypro-theme">
        <TooltipProvider>
          <AuthProvider>
            <AppLayout />
          </AuthProvider>
        </TooltipProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;
