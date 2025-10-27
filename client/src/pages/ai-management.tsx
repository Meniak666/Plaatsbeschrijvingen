import { useLocation } from "wouter";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Brain, MessageSquare, GraduationCap } from "lucide-react";
import { useTranslation } from "react-i18next";
import AiDomainsPage from "./ai-domains";
import AIFeedbackPage from "./ai-feedback";
import AITrainingPage from "./ai-training";

export default function AIManagementPage() {
  const [location, setLocation] = useLocation();
  const { t } = useTranslation();

  // Determine which tab is active based on URL
  const getActiveTab = () => {
    if (location === "/ai-management/feedback" || location === "/ai-feedback") return "feedback";
    if (location === "/ai-management/training" || location === "/ai-training") return "training";
    return "domains";
  };

  const handleTabChange = (value: string) => {
    // Update URL when tab changes
    setLocation(`/ai-management/${value}`);
  };

  return (
    <div className="container mx-auto py-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight mb-2 flex items-center gap-2">
          <Brain className="h-8 w-8 text-primary" />
          {t('nav.aiManagement')}
        </h1>
        <p className="text-muted-foreground">
          Manage AI inspection profiles, review feedback, and improve AI performance
        </p>
      </div>

      <Tabs value={getActiveTab()} onValueChange={handleTabChange} className="space-y-6">
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="domains" className="flex items-center gap-2" data-testid="tab-domains">
            <Brain className="h-4 w-4" />
            {t('nav.aiDomains')}
          </TabsTrigger>
          <TabsTrigger value="feedback" className="flex items-center gap-2" data-testid="tab-feedback">
            <MessageSquare className="h-4 w-4" />
            {t('nav.aiFeedback')}
          </TabsTrigger>
          <TabsTrigger value="training" className="flex items-center gap-2" data-testid="tab-training">
            <GraduationCap className="h-4 w-4" />
            {t('nav.aiTraining')}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="domains" className="space-y-4">
          <AiDomainsPage />
        </TabsContent>

        <TabsContent value="feedback" className="space-y-4">
          <AIFeedbackPage />
        </TabsContent>

        <TabsContent value="training" className="space-y-4">
          <AITrainingPage />
        </TabsContent>
      </Tabs>
    </div>
  );
}
