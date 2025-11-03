import { useLocation } from "wouter";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import {
  Building2,
  ClipboardList,
  FileText,
  Calendar,
  FolderOpen,
  FolderKanban,
  LayoutDashboard,
  Users,
  Settings,
  ChevronRight,
  FileStack,
  FilePlus2,
  User,
  Brain,
  MapPin,
} from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubItem,
  SidebarMenuSubButton,
  SidebarHeader,
  SidebarFooter,
} from "@/components/ui/sidebar";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";

const menuItems = [
  {
    titleKey: "nav.dashboard",
    url: "/",
    icon: LayoutDashboard,
    testId: "dashboard",
  },
  {
    titleKey: "nav.clients",
    url: "/clients",
    icon: Building2,
    testId: "clients",
  },
  {
    titleKey: "nav.projects",
    url: "/projects",
    icon: FolderKanban,
    testId: "projects",
  },
  {
    titleKey: "nav.contacts",
    url: "/contacts",
    icon: Users,
    testId: "contacts",
  },
  {
    titleKey: "nav.surveys",
    url: "/surveys",
    icon: FileText,
    testId: "surveys",
  },
  {
    titleKey: "nav.documents",
    url: "/documents",
    icon: FolderOpen,
    testId: "documents",
  },
  {
    titleKey: "nav.locationSurveys",
    url: "/location-surveys",
    icon: MapPin,
    testId: "location-surveys",
  },
];

const aiManagementItems = [
  {
    titleKey: "nav.aiDomains",
    url: "/ai-management/domains",
    icon: Brain,
    testId: "ai-domains",
  },
  {
    titleKey: "nav.aiFeedback",
    url: "/ai-management/feedback",
    icon: Brain,
    testId: "ai-feedback",
  },
  {
    titleKey: "nav.aiTraining",
    url: "/ai-management/training",
    icon: Brain,
    testId: "ai-training",
  },
];

const templateItems = [
  {
    titleKey: "nav.surveyTemplates",
    url: "/survey-templates",
    icon: ClipboardList,
    testId: "survey-templates",
  },
  {
    titleKey: "nav.locationTemplates",
    url: "/location-templates",
    icon: MapPin,
    testId: "location-templates",
  },
  {
    titleKey: "nav.emailTemplates",
    url: "/email-templates",
    icon: FileText,
    testId: "email-templates",
  },
  {
    titleKey: "nav.documentTemplates",
    url: "/document-templates",
    icon: FileText,
    testId: "document-templates",
  },
  {
    titleKey: "nav.reportTemplates",
    url: "/report-templates",
    icon: FilePlus2,
    testId: "report-templates",
  },
];

export function AppSidebar() {
  const [location] = useLocation();
  const { t } = useTranslation();

  // Fetch users for schedule submenu
  const { data: users = [] } = useQuery<any[]>({
    queryKey: ["/api/users"],
  });

  // Check if we're on any template page
  const isTemplateActive = templateItems.some((item) => location === item.url);
  
  // Check if we're on any schedule page
  const isScheduleActive = location === "/schedule" || location.startsWith("/schedule/");
  
  // Check if we're on any AI management page
  const isAIManagementActive = location.startsWith("/ai-management/") || aiManagementItems.some((item) => location === item.url);

  return (
    <Sidebar>
      <SidebarHeader className="p-6 border-b border-sidebar-border">
        <div className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <ClipboardList className="h-5 w-5" />
          </div>
          <div className="flex flex-col">
            <span className="text-base font-semibold">{t('app.name')}</span>
            <span className="text-xs text-muted-foreground">{t('app.tagline')}</span>
          </div>
        </div>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>{t('nav.navigation')}</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {menuItems.map((item) => (
                <SidebarMenuItem key={item.titleKey}>
                  <SidebarMenuButton
                    asChild
                    isActive={location === item.url}
                    data-testid={`link-${item.testId}`}
                  >
                    <a href={item.url}>
                      <item.icon className="h-4 w-4" />
                      <span>{t(item.titleKey)}</span>
                    </a>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
              
              {/* AI Management Collapsible Menu */}
              <SidebarMenuItem>
                <Collapsible defaultOpen={isAIManagementActive} className="group/collapsible">
                  <CollapsibleTrigger asChild>
                    <SidebarMenuButton data-testid="link-ai-management">
                      <Brain className="h-4 w-4" />
                      <span>{t('nav.aiManagement')}</span>
                      <ChevronRight className="ml-auto h-4 w-4 transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90" />
                    </SidebarMenuButton>
                  </CollapsibleTrigger>
                  <CollapsibleContent>
                    <SidebarMenuSub>
                      {aiManagementItems.map((subItem) => (
                        <SidebarMenuSubItem key={subItem.titleKey}>
                          <SidebarMenuSubButton
                            asChild
                            isActive={location === subItem.url}
                            data-testid={`link-${subItem.testId}`}
                          >
                            <a href={subItem.url}>
                              <subItem.icon className="h-4 w-4" />
                              <span>{t(subItem.titleKey)}</span>
                            </a>
                          </SidebarMenuSubButton>
                        </SidebarMenuSubItem>
                      ))}
                    </SidebarMenuSub>
                  </CollapsibleContent>
                </Collapsible>
              </SidebarMenuItem>

              {/* Schedule Collapsible Menu */}
              <SidebarMenuItem>
                <Collapsible defaultOpen={isScheduleActive} className="group/collapsible">
                  <CollapsibleTrigger asChild>
                    <SidebarMenuButton data-testid="link-schedule">
                      <Calendar className="h-4 w-4" />
                      <span>{t('nav.schedule')}</span>
                      <ChevronRight className="ml-auto h-4 w-4 transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90" />
                    </SidebarMenuButton>
                  </CollapsibleTrigger>
                  <CollapsibleContent>
                    <SidebarMenuSub>
                      <SidebarMenuSubItem>
                        <SidebarMenuSubButton
                          asChild
                          isActive={location === "/schedule"}
                          data-testid="link-schedule-unassigned"
                        >
                          <a href="/schedule">
                            <Calendar className="h-4 w-4" />
                            <span>Unassigned</span>
                          </a>
                        </SidebarMenuSubButton>
                      </SidebarMenuSubItem>
                      {users.map((user) => (
                        <SidebarMenuSubItem key={user.id}>
                          <SidebarMenuSubButton
                            asChild
                            isActive={location === `/schedule/user/${user.id}`}
                            data-testid={`link-schedule-user-${user.id}`}
                          >
                            <a href={`/schedule/user/${user.id}`}>
                              <User className="h-4 w-4" />
                              <span>{user.name}</span>
                            </a>
                          </SidebarMenuSubButton>
                        </SidebarMenuSubItem>
                      ))}
                    </SidebarMenuSub>
                  </CollapsibleContent>
                </Collapsible>
              </SidebarMenuItem>
              
              {/* Templates Collapsible Menu */}
              <SidebarMenuItem>
                <Collapsible defaultOpen={isTemplateActive} className="group/collapsible">
                  <CollapsibleTrigger asChild>
                    <SidebarMenuButton data-testid="link-templates">
                      <FileStack className="h-4 w-4" />
                      <span>{t('nav.templates')}</span>
                      <ChevronRight className="ml-auto h-4 w-4 transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90" />
                    </SidebarMenuButton>
                  </CollapsibleTrigger>
                  <CollapsibleContent>
                    <SidebarMenuSub>
                      {templateItems.map((subItem) => (
                        <SidebarMenuSubItem key={subItem.titleKey}>
                          <SidebarMenuSubButton
                            asChild
                            isActive={location === subItem.url}
                            data-testid={`link-${subItem.testId}`}
                          >
                            <a href={subItem.url}>
                              <subItem.icon className="h-4 w-4" />
                              <span>{t(subItem.titleKey)}</span>
                            </a>
                          </SidebarMenuSubButton>
                        </SidebarMenuSubItem>
                      ))}
                    </SidebarMenuSub>
                  </CollapsibleContent>
                </Collapsible>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter className="p-4 border-t border-sidebar-border">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              asChild
              isActive={location === "/settings"}
              data-testid="link-settings"
            >
              <a href="/settings">
                <Settings className="h-4 w-4" />
                <span>{t('nav.settings')}</span>
              </a>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
