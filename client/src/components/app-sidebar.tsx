import { useLocation } from "wouter";
import { useTranslation } from "react-i18next";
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
    title: "Dashboard",
    url: "/",
    icon: LayoutDashboard,
  },
  {
    title: "Clients",
    url: "/clients",
    icon: Building2,
  },
  {
    title: "Projects",
    url: "/projects",
    icon: FolderKanban,
  },
  {
    title: "Contacts",
    url: "/contacts",
    icon: Users,
  },
  {
    title: "Surveys",
    url: "/surveys",
    icon: FileText,
  },
  {
    title: "Schedule",
    url: "/schedule",
    icon: Calendar,
  },
  {
    title: "Documents",
    url: "/documents",
    icon: FolderOpen,
  },
];

const templateItems = [
  {
    title: "Survey Templates",
    url: "/survey-templates",
    icon: ClipboardList,
  },
  {
    title: "Email Templates",
    url: "/email-templates",
    icon: FileText,
  },
  {
    title: "Document Templates",
    url: "/document-templates",
    icon: FileText,
  },
];

export function AppSidebar() {
  const [location] = useLocation();
  const { t } = useTranslation();

  // Check if we're on any template page
  const isTemplateActive = templateItems.some((item) => location === item.url);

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
          <SidebarGroupLabel>Navigation</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {menuItems.map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton
                    asChild
                    isActive={location === item.url}
                    data-testid={`link-${item.title.toLowerCase().replace(/\s+/g, '-')}`}
                  >
                    <a href={item.url}>
                      <item.icon className="h-4 w-4" />
                      <span>{t(`nav.${item.title.toLowerCase().replace(/\s+/g, '')}`)}</span>
                    </a>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
              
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
                        <SidebarMenuSubItem key={subItem.title}>
                          <SidebarMenuSubButton
                            asChild
                            isActive={location === subItem.url}
                            data-testid={`link-${subItem.title.toLowerCase().replace(/\s+/g, '-')}`}
                          >
                            <a href={subItem.url}>
                              <subItem.icon className="h-4 w-4" />
                              <span>{t(`nav.${subItem.title.toLowerCase().replace(/\s+/g, '')}`)}</span>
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
