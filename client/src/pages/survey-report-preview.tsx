import { useQuery } from "@tanstack/react-query";
import { useParams } from "wouter";
import { FileDown, ArrowLeft, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { useState } from "react";
import type { ReportTemplate, ReportTemplateBlock } from "@shared/schema";
import {
  TextBlockPreview,
  LogoBlockPreview,
  ReportHeaderBlockPreview,
  CompanyInfoBlockPreview,
  SiteImageBlockPreview,
  ContactsBlockPreview,
  ReportDataBlockPreview,
} from "@/components/report-preview-blocks";

export default function SurveyReportPreview() {
  const params = useParams<{ surveyId: string; templateId: string }>();
  const { toast } = useToast();
  const [isGenerating, setIsGenerating] = useState(false);

  const { data: reportContext, isLoading: isLoadingContext } = useQuery({
    queryKey: [`/api/surveys/${params.surveyId}/report-context`],
    enabled: !!params.surveyId,
  });

  const { data: template, isLoading: isLoadingTemplate } = useQuery<ReportTemplate>({
    queryKey: [`/api/report-templates/${params.templateId}`],
    enabled: !!params.templateId,
  });

  const { data: blocks, isLoading: isLoadingBlocks } = useQuery<ReportTemplateBlock[]>({
    queryKey: [`/api/report-templates/${params.templateId}/blocks`],
    enabled: !!params.templateId,
  });

  const isLoading = isLoadingContext || isLoadingTemplate || isLoadingBlocks;

  const handleGeneratePDF = async () => {
    if (!params.surveyId || !params.templateId) return;

    setIsGenerating(true);
    try {
      const response = await fetch(
        `/api/surveys/${params.surveyId}/generate-pdf/${params.templateId}`,
        { method: "POST" }
      );

      if (!response.ok) {
        throw new Error("Failed to generate PDF");
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `survey-report-${params.surveyId}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);

      toast({
        title: "Success",
        description: "PDF report generated successfully",
      });
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to generate PDF report",
        variant: "destructive",
      });
    } finally {
      setIsGenerating(false);
    }
  };

  const getBlocksByZone = (zone: string) => {
    return blocks?.filter((b) => b.layoutZone === zone).sort((a, b) => a.orderIndex - b.orderIndex) || [];
  };

  const renderBlock = (block: ReportTemplateBlock) => {
    if (!reportContext) return null;

    switch (block.type) {
      case "text":
        return <TextBlockPreview key={block.id} block={block} reportData={reportContext} />;
      case "logo":
        return <LogoBlockPreview key={block.id} block={block} />;
      case "reportHeader":
        return <ReportHeaderBlockPreview key={block.id} block={block} reportData={reportContext} />;
      case "companyInfo":
        return <CompanyInfoBlockPreview key={block.id} block={block} reportData={reportContext} />;
      case "siteImage":
        return <SiteImageBlockPreview key={block.id} block={block} />;
      case "contacts":
        return <ContactsBlockPreview key={block.id} block={block} reportData={reportContext} />;
      case "reportData":
        return <ReportDataBlockPreview key={block.id} block={block} reportData={reportContext} />;
      default:
        return null;
    }
  };

  if (isLoading) {
    return (
      <div className="flex-1 overflow-auto">
        <div className="max-w-5xl mx-auto p-6 space-y-6">
          <Skeleton className="h-10 w-64" />
          <Card className="p-8">
            <div className="space-y-4">
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-8 w-3/4" />
              <Skeleton className="h-8 w-2/3" />
            </div>
          </Card>
        </div>
      </div>
    );
  }

  if (!reportContext || !template || !blocks) {
    return (
      <div className="flex-1 overflow-auto">
        <div className="max-w-5xl mx-auto p-6">
          <Card className="p-12 text-center">
            <h3 className="text-xl font-semibold mb-2">Report Not Found</h3>
            <p className="text-muted-foreground mb-6">
              Unable to load report data or template.
            </p>
            <Button asChild variant="outline">
              <a href="/surveys">
                <ArrowLeft className="h-4 w-4 mr-2" />
                Back to Surveys
              </a>
            </Button>
          </Card>
        </div>
      </div>
    );
  }

  const topHeaderBlocks = getBlocksByZone("topHeader");
  const rightHeaderBlocks = getBlocksByZone("rightHeader");
  const bodyBlocks = getBlocksByZone("body");
  const footerBlocks = getBlocksByZone("footer");

  return (
    <div className="flex-1 overflow-auto">
      <div className="max-w-5xl mx-auto p-6 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-semibold" data-testid="text-page-title">
              Report Preview
            </h1>
            <p className="text-muted-foreground mt-1">
              {template.name}
            </p>
          </div>
          <div className="flex gap-2">
            <Button asChild variant="outline" data-testid="button-back">
              <a href="/surveys">
                <ArrowLeft className="h-4 w-4 mr-2" />
                Back
              </a>
            </Button>
            <Button
              onClick={handleGeneratePDF}
              disabled={isGenerating}
              data-testid="button-download-pdf"
            >
              {isGenerating ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <FileDown className="h-4 w-4 mr-2" />
              )}
              Download PDF
            </Button>
          </div>
        </div>

        <Card className="p-8 space-y-6 bg-white" data-testid="report-preview">
          {/* Top Header Zone */}
          {topHeaderBlocks.length > 0 && (
            <div className="space-y-4" data-testid="zone-topHeader">
              {topHeaderBlocks.map(renderBlock)}
            </div>
          )}

          {/* Right Header Zone - typically logo on right */}
          {rightHeaderBlocks.length > 0 && (
            <div className="flex justify-end" data-testid="zone-rightHeader">
              <div className="space-y-4">
                {rightHeaderBlocks.map(renderBlock)}
              </div>
            </div>
          )}

          {/* Body Zone */}
          {bodyBlocks.length > 0 && (
            <div className="space-y-6 border-t pt-6" data-testid="zone-body">
              {bodyBlocks.map(renderBlock)}
            </div>
          )}

          {/* Footer Zone */}
          {footerBlocks.length > 0 && (
            <div className="space-y-4 border-t pt-6 mt-8" data-testid="zone-footer">
              {footerBlocks.map(renderBlock)}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
