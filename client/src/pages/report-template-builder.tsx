import { useState, useEffect, useMemo } from "react";
import { useParams, useLocation } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { 
  ArrowLeft, 
  Plus, 
  Trash2, 
  GripVertical,
  Image,
  Building2,
  FileText,
  MapPin,
  Users,
  Type,
  BarChart3,
  Eye,
  Download,
  FileDown,
  Settings2,
  ChevronDown,
  ChevronUp,
  Heading,
  Copy,
  Upload,
  X
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useToast } from "@/hooks/use-toast";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { apiRequest } from "@/lib/queryClient";
import { queryClient } from "@/lib/queryClient";
import type { ReportTemplate } from "@shared/schema";
import { headerConfigSchema, footerConfigSchema } from "@shared/schema";
import type { LucideIcon } from "lucide-react";
import { BlockEditorWrapper } from "@/components/block-editors";
import { BlockPreview } from "@/components/report-preview-blocks";

// Combined header/footer settings schema for the form
const pdfSettingsSchema = z.object({
  // Header settings
  headerEnabled: z.boolean().default(false),
  headerShowLogo: z.boolean().default(false),
  headerLogoUrl: z.string().optional(),
  headerShowCompanyInfo: z.boolean().default(false),
  headerCompanyInfoTable: z.string().optional(),
  headerCustomText: z.string().optional(),
  // Enhanced header fields
  headerLeftLogoUrl: z.string().optional(),
  headerRightLogoUrl: z.string().optional(),
  headerTableData: z.string().optional(),
  headerMarginTop: z.coerce.number().default(30),
  headerMarginBottom: z.coerce.number().default(20),
  
  // Footer settings
  footerEnabled: z.boolean().default(false),
  footerText: z.string().optional(),
  footerShowPageNumbers: z.boolean().default(true),
  // Enhanced footer fields
  footerTopLeftText: z.string().optional(),
  footerTopRightText: z.string().optional(),
  footerMiddleText: z.string().optional(),
  footerBottomText: z.string().optional(),
  footerMarginTop: z.coerce.number().default(20),
  footerMarginBottom: z.coerce.number().default(20),
});

// Block type icons and metadata
const BLOCK_TYPES: Array<{
  id: string;
  label: string;
  icon: LucideIcon;
  description: string;
}> = [
  { id: "logo", label: "Logo", icon: Image, description: "Company or site logo" },
  { id: "companyInfo", label: "Company Info", icon: Building2, description: "Company details and contact" },
  { id: "reportHeader", label: "Report Header", icon: FileText, description: "Report title and metadata" },
  { id: "titleBlock", label: "Title Block", icon: Heading, description: "Styled section title with background" },
  { id: "siteImage", label: "Site Image", icon: MapPin, description: "Project site photographs" },
  { id: "contacts", label: "Contact List", icon: Users, description: "Project contact information" },
  { id: "text", label: "Text Block", icon: Type, description: "Custom text content" },
  { id: "reportData", label: "Report Data", icon: BarChart3, description: "Survey results and scores" },
];

const ZONES = [
  { id: "header", label: "Header", description: "Top header area (use alignment for left/center/right positioning)" },
  { id: "body", label: "Body", description: "Main content area" },
  { id: "footer", label: "Footer", description: "Bottom section" },
];

interface Block {
  id: string;
  type: string;
  orderIndex: number;
  layoutZone: string;
  alignment: "left" | "center" | "right";
  settings: any;
  content: any;
  isLocked: boolean;
}

export default function ReportTemplateBuilder() {
  const { id } = useParams();
  const [, navigate] = useLocation();
  const { t } = useTranslation();
  const { toast } = useToast();
  const [selectedBlock, setSelectedBlock] = useState<string | null>(null);
  const [zoneDialogOpen, setZoneDialogOpen] = useState(false);
  const [selectedBlockType, setSelectedBlockType] = useState<string | null>(null);
  const [showLivePreview, setShowLivePreview] = useState(true); // Toggle for preview panel
  const [pdfSettingsOpen, setPdfSettingsOpen] = useState(false); // Toggle for PDF settings collapsible
  const [draggedBlockId, setDraggedBlockId] = useState<string | null>(null); // Track which block is being dragged
  const [dragOverBlockId, setDragOverBlockId] = useState<string | null>(null); // Track which block is being dragged over

  // Fetch template details
  const { data: template, isLoading: templateLoading } = useQuery<ReportTemplate>({
    queryKey: ["/api/report-templates", id],
    enabled: !!id,
  });

  // Fetch blocks for this template
  const { data: blocks = [], isLoading: blocksLoading } = useQuery<Block[]>({
    queryKey: ["/api/report-templates", id, "blocks"],
    enabled: !!id,
  });

  // Fetch all projects to extract custom field names for dynamic variables
  const { data: projectsResponse } = useQuery<{ data: any[] }>({
    queryKey: ["/api/projects"],
  });

  // Fetch sample data for live preview
  const { data: sampleData } = useQuery({
    queryKey: ["/api/report-templates/sample-data"],
    queryFn: async () => {
      const response = await fetch("/api/report-templates/sample-data");
      if (!response.ok) {
        throw new Error("Failed to load sample data");
      }
      return response.json();
    },
  });

  // Generate extended allowed variables by including custom project fields
  const extendedAllowedVariables = useMemo(() => {
    const baseVariables = (template?.allowedVariables as string[]) || [];
    
    // Extract all unique custom field names from all projects
    const customFieldNames = new Set<string>();
    const projects = projectsResponse?.data || [];
    
    projects.forEach((project: any) => {
      if (project.customFields && typeof project.customFields === 'object') {
        Object.keys(project.customFields).forEach(fieldName => {
          customFieldNames.add(`project.${fieldName}`);
        });
      }
    });
    
    // Combine base variables with custom field variables
    const allVariables = [...baseVariables, ...Array.from(customFieldNames)];
    
    // Remove duplicates and return
    return Array.from(new Set(allVariables));
  }, [template?.allowedVariables, projectsResponse]);

  // Generate live preview data whenever blocks change
  const livePreviewData = useMemo(() => {
    if (!blocks || blocks.length === 0 || !sampleData) {
      return null;
    }
    
    // Process blocks with sample data (mimic server-side processing)
    const processedBlocks = blocks.map(block => ({
      ...block,
      processedContent: block.content, // Simple pass-through for now
    }));
    
    return {
      blocks: processedBlocks,
      data: sampleData,
    };
  }, [blocks, sampleData]);

  // Create block mutation
  const createBlockMutation = useMutation({
    mutationFn: async (data: { type: string; layoutZone: string }) => {
      const response = await apiRequest("POST", `/api/report-templates/${id}/blocks`, {
        type: data.type,
        layoutZone: data.layoutZone,
        alignment: "left", // Default alignment
        orderIndex: getNextOrderIndex(data.layoutZone),
        settings: {},
        content: {},
        isLocked: false,
      });
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/report-templates", id, "blocks"] });
      toast({
        title: "Block Added",
        description: "Block has been added to the template",
      });
    },
  });

  // Update block mutation
  const updateBlockMutation = useMutation({
    mutationFn: async (data: { blockId: string; alignment?: "left" | "center" | "right"; settings?: any; content?: any }) => {
      const response = await apiRequest("PATCH", `/api/report-template-blocks/${data.blockId}`, {
        ...(data.alignment !== undefined && { alignment: data.alignment }),
        ...(data.settings !== undefined && { settings: data.settings }),
        ...(data.content !== undefined && { content: data.content }),
      });
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/report-templates", id, "blocks"] });
      toast({
        title: "Block Updated",
        description: "Block settings have been saved",
      });
    },
  });

  // Delete block mutation
  const deleteBlockMutation = useMutation({
    mutationFn: async (blockId: string) => {
      await apiRequest("DELETE", `/api/report-template-blocks/${blockId}`, {});
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/report-templates", id, "blocks"] });
      toast({
        title: "Block Removed",
        description: "Block has been removed from the template",
      });
      setSelectedBlock(null);
    },
  });

  // Reorder blocks mutation
  const reorderBlocksMutation = useMutation({
    mutationFn: async (data: { id: string; orderIndex: number }[]) => {
      const response = await apiRequest("POST", `/api/report-template-blocks/reorder`, {
        blocks: data,
      });
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/report-templates", id, "blocks"] });
    },
  });

  // Download test PDF with survey data mutation
  const downloadTestPDFMutation = useMutation({
    mutationFn: async () => {
      // Just download the preview PDF with sample data
      if (!id) throw new Error("No template ID");
      window.open(`/api/report-templates/${id}/download-preview`, '_blank');
    },
    onError: () => {
      toast({
        title: "Download Error",
        description: "Failed to download test PDF",
        variant: "destructive",
      });
    },
  });

  // Clone template mutation
  const cloneTemplateMutation = useMutation({
    mutationFn: async () => {
      if (!id) throw new Error("No template ID");
      const response = await apiRequest("POST", `/api/report-templates/${id}/clone`, {});
      return response.json();
    },
    onSuccess: (newTemplate) => {
      queryClient.invalidateQueries({ queryKey: ["/api/report-templates"] });
      toast({
        title: "Template Cloned",
        description: `Created "${newTemplate.name}"`,
      });
      // Navigate to the new template
      navigate(`/report-templates/${newTemplate.id}/builder`);
    },
    onError: () => {
      toast({
        title: "Clone Error",
        description: "Failed to clone template",
        variant: "destructive",
      });
    },
  });

  // PDF Settings Form
  const pdfSettingsForm = useForm({
    resolver: zodResolver(pdfSettingsSchema),
    defaultValues: {
      headerEnabled: (template?.headerConfig as any)?.enabled || false,
      headerShowLogo: (template?.headerConfig as any)?.showLogo || false,
      headerLogoUrl: (template?.headerConfig as any)?.logoUrl || "",
      headerShowCompanyInfo: (template?.headerConfig as any)?.showCompanyInfo || false,
      headerCompanyInfoTable: (template?.headerConfig as any)?.companyInfoTable || "",
      headerCustomText: (template?.headerConfig as any)?.customText || "",
      headerLeftLogoUrl: (template?.headerConfig as any)?.leftLogoUrl || "",
      headerRightLogoUrl: (template?.headerConfig as any)?.rightLogoUrl || "",
      headerTableData: (template?.headerConfig as any)?.tableData || "",
      headerMarginTop: (template?.headerConfig as any)?.marginTop || 30,
      headerMarginBottom: (template?.headerConfig as any)?.marginBottom || 20,
      footerEnabled: (template?.footerConfig as any)?.enabled || false,
      footerText: (template?.footerConfig as any)?.footerText || "",
      footerShowPageNumbers: (template?.footerConfig as any)?.showPageNumbers ?? true,
      footerTopLeftText: (template?.footerConfig as any)?.topLeftText || "",
      footerTopRightText: (template?.footerConfig as any)?.topRightText || "",
      footerMiddleText: (template?.footerConfig as any)?.middleText || "",
      footerBottomText: (template?.footerConfig as any)?.bottomText || "",
      footerMarginTop: (template?.footerConfig as any)?.marginTop || 20,
      footerMarginBottom: (template?.footerConfig as any)?.marginBottom || 20,
    },
  });

  // Update template header/footer config mutation
  const updatePdfSettingsMutation = useMutation({
    mutationFn: async (data: z.infer<typeof pdfSettingsSchema>) => {
      // Helper to convert empty strings to undefined
      const emptyToUndefined = (value: string | undefined) => 
        value && value.trim() !== "" ? value : undefined;
      
      // Transform form data and validate with shared schemas
      const headerConfig = headerConfigSchema.parse({
        enabled: data.headerEnabled,
        showLogo: data.headerShowLogo,
        logoUrl: emptyToUndefined(data.headerLogoUrl),
        showCompanyInfo: data.headerShowCompanyInfo,
        companyInfoTable: emptyToUndefined(data.headerCompanyInfoTable),
        customText: emptyToUndefined(data.headerCustomText),
        leftLogoUrl: emptyToUndefined(data.headerLeftLogoUrl),
        rightLogoUrl: emptyToUndefined(data.headerRightLogoUrl),
        tableData: emptyToUndefined(data.headerTableData),
        marginTop: data.headerMarginTop,
        marginBottom: data.headerMarginBottom,
      });
      
      const footerConfig = footerConfigSchema.parse({
        enabled: data.footerEnabled,
        footerText: emptyToUndefined(data.footerText),
        showPageNumbers: data.footerShowPageNumbers,
        topLeftText: emptyToUndefined(data.footerTopLeftText),
        topRightText: emptyToUndefined(data.footerTopRightText),
        middleText: emptyToUndefined(data.footerMiddleText),
        bottomText: emptyToUndefined(data.footerBottomText),
        marginTop: data.footerMarginTop,
        marginBottom: data.footerMarginBottom,
      });

      const response = await apiRequest("PATCH", `/api/report-templates/${id}`, {
        headerConfig,
        footerConfig,
      });
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/report-templates", id] });
      toast({
        title: "PDF Settings Saved",
        description: "Header and footer settings have been updated",
      });
    },
    onError: () => {
      toast({
        title: "Save Error",
        description: "Failed to save PDF settings",
        variant: "destructive",
      });
    },
  });

  // Watch header/footer enabled state to auto-save when toggled
  const headerEnabled = pdfSettingsForm.watch("headerEnabled");
  const footerEnabled = pdfSettingsForm.watch("footerEnabled");

  // Reset form when template loads with existing config
  useEffect(() => {
    if (template) {
      pdfSettingsForm.reset({
        headerEnabled: (template.headerConfig as any)?.enabled || false,
        headerShowLogo: (template.headerConfig as any)?.showLogo || false,
        headerLogoUrl: (template.headerConfig as any)?.logoUrl || "",
        headerShowCompanyInfo: (template.headerConfig as any)?.showCompanyInfo || false,
        headerCompanyInfoTable: (template.headerConfig as any)?.companyInfoTable || "",
        headerCustomText: (template.headerConfig as any)?.customText || "",
        headerLeftLogoUrl: (template.headerConfig as any)?.leftLogoUrl || "",
        headerRightLogoUrl: (template.headerConfig as any)?.rightLogoUrl || "",
        headerTableData: (template.headerConfig as any)?.tableData || "",
        headerMarginTop: (template.headerConfig as any)?.marginTop || 30,
        headerMarginBottom: (template.headerConfig as any)?.marginBottom || 20,
        footerEnabled: (template.footerConfig as any)?.enabled || false,
        footerText: (template.footerConfig as any)?.footerText || "",
        footerShowPageNumbers: (template.footerConfig as any)?.showPageNumbers ?? true,
        footerTopLeftText: (template.footerConfig as any)?.topLeftText || "",
        footerTopRightText: (template.footerConfig as any)?.topRightText || "",
        footerMiddleText: (template.footerConfig as any)?.middleText || "",
        footerBottomText: (template.footerConfig as any)?.bottomText || "",
        footerMarginTop: (template.footerConfig as any)?.marginTop || 20,
        footerMarginBottom: (template.footerConfig as any)?.marginBottom || 20,
      });
    }
  }, [template, pdfSettingsForm]);

  // Get next order index for a zone
  const getNextOrderIndex = (zone: string): number => {
    const zoneBlocks = blocks.filter((b) => b.layoutZone === zone);
    return zoneBlocks.length > 0 ? Math.max(...zoneBlocks.map((b) => b.orderIndex)) + 1 : 0;
  };

  // Get blocks for a specific zone
  const getBlocksForZone = (zone: string): Block[] => {
    return blocks
      .filter((b) => b.layoutZone === zone)
      .sort((a, b) => a.orderIndex - b.orderIndex);
  };

  // Add block to zone
  const handleAddBlock = (blockType: string, zone: string) => {
    createBlockMutation.mutate({ type: blockType, layoutZone: zone });
    setZoneDialogOpen(false);
    setSelectedBlockType(null);
  };

  // Open zone selector dialog
  const handlePaletteCardClick = (blockType: string) => {
    setSelectedBlockType(blockType);
    setZoneDialogOpen(true);
  };

  // Delete block
  const handleDeleteBlock = (blockId: string) => {
    if (window.confirm("Are you sure you want to delete this block?")) {
      deleteBlockMutation.mutate(blockId);
    }
  };

  // Update block settings/content
  const handleUpdateBlock = (blockId: string, settings: any, content: any, alignment?: "left" | "center" | "right") => {
    updateBlockMutation.mutate({ blockId, settings, content, alignment });
  };

  // Drag and drop handlers
  const handleDragStart = (e: React.DragEvent, blockId: string) => {
    setDraggedBlockId(blockId);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/html", e.currentTarget.innerHTML);
  };

  const handleDragEnd = () => {
    setDraggedBlockId(null);
    setDragOverBlockId(null);
  };

  const handleDragOver = (e: React.DragEvent, blockId: string) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    // Short-circuit to avoid superfluous renders
    if (draggedBlockId !== blockId && dragOverBlockId !== blockId) {
      setDragOverBlockId(blockId);
    }
  };

  const handleDragLeave = () => {
    setDragOverBlockId(null);
  };

  const handleDrop = (e: React.DragEvent, targetBlockId: string, zone: string) => {
    e.preventDefault();
    
    if (!draggedBlockId || draggedBlockId === targetBlockId) {
      setDraggedBlockId(null);
      setDragOverBlockId(null);
      return;
    }

    const draggedBlock = blocks.find(b => b.id === draggedBlockId);
    const targetBlock = blocks.find(b => b.id === targetBlockId);

    if (!draggedBlock || !targetBlock) {
      setDraggedBlockId(null);
      setDragOverBlockId(null);
      return;
    }

    // Only allow reordering within the same zone
    if (draggedBlock.layoutZone !== targetBlock.layoutZone) {
      toast({
        title: "Cannot Reorder",
        description: "Blocks can only be reordered within the same zone",
        variant: "destructive",
      });
      setDraggedBlockId(null);
      setDragOverBlockId(null);
      return;
    }

    // Get all blocks in the zone, sorted by orderIndex
    const zoneBlocks = getBlocksForZone(zone);
    
    // Find the indices of the dragged and target blocks
    const draggedIndex = zoneBlocks.findIndex(b => b.id === draggedBlockId);
    const targetIndex = zoneBlocks.findIndex(b => b.id === targetBlockId);

    if (draggedIndex === -1 || targetIndex === -1) {
      setDraggedBlockId(null);
      setDragOverBlockId(null);
      return;
    }

    // Reorder the array
    const reorderedBlocks = [...zoneBlocks];
    const [removed] = reorderedBlocks.splice(draggedIndex, 1);
    reorderedBlocks.splice(targetIndex, 0, removed);

    // Create update array with new orderIndex values
    const updates = reorderedBlocks.map((block, index) => ({
      id: block.id,
      orderIndex: index,
    }));

    // Send reorder mutation
    reorderBlocksMutation.mutate(updates);

    setDraggedBlockId(null);
    setDragOverBlockId(null);
  };

  // Get selected block object
  const selectedBlockObj = selectedBlock ? blocks.find((b) => b.id === selectedBlock) || null : null;

  // Helper function to replace variables in text (similar to PDF generator)
  const replaceVariables = (text: string, data: any): string => {
    if (!text || !data) return text || "";
    return text.replace(/\{\{([^}]+)\}\}/g, (match, path) => {
      const keys = path.trim().split(".");
      let value = data;
      for (const key of keys) {
        value = value?.[key];
      }
      return value !== undefined && value !== null ? String(value) : match;
    });
  };

  if (templateLoading || blocksLoading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <p className="text-muted-foreground">{t("common.loading")}</p>
      </div>
    );
  }

  if (!template) {
    return (
      <div className="flex flex-col items-center justify-center h-screen gap-4">
        <p className="text-muted-foreground">Template not found</p>
        <Button onClick={() => navigate("/report-templates")} data-testid="button-back">
          <ArrowLeft className="w-4 h-4 mr-2" />
          {t("common.cancel")}
        </Button>
      </div>
    );
  }

  return (
    <div className="flex h-screen overflow-hidden">
      {/* Left Sidebar - Block Palette */}
      <div className="w-80 border-r bg-muted/30 overflow-y-auto" data-testid="block-palette">
        <div className="p-6 space-y-6">
          {/* Header */}
          <div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => navigate("/report-templates")}
              className="mb-4"
              data-testid="button-back-to-list"
            >
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back to Templates
            </Button>
            <h2 className="text-lg font-semibold">{template.name}</h2>
            {template.description && (
              <p className="text-sm text-muted-foreground mt-1">{template.description}</p>
            )}
          </div>

          <Separator />

          {/* Block Palette */}
          <div>
            <h3 className="text-sm font-semibold mb-4">{t("reportTemplates.builder.blockPalette")}</h3>
            <p className="text-xs text-muted-foreground mb-3">
              Click a block to add it to a zone
            </p>
            <div className="space-y-2">
              {BLOCK_TYPES.map((blockType) => {
                const Icon = blockType.icon;
                return (
                  <Card 
                    key={blockType.id} 
                    className="hover-elevate cursor-pointer active-elevate-2" 
                    onClick={() => handlePaletteCardClick(blockType.id)}
                    data-testid={`palette-block-${blockType.id}`}
                  >
                    <CardHeader className="p-4">
                      <div className="flex items-start gap-3">
                        <Icon className="w-5 h-5 text-primary" />
                        <div className="flex-1 min-w-0">
                          <CardTitle className="text-sm">
                            {t(`reportTemplates.builder.blocks.${blockType.id}`)}
                          </CardTitle>
                          <CardDescription className="text-xs mt-1">
                            {blockType.description}
                          </CardDescription>
                        </div>
                      </div>
                    </CardHeader>
                  </Card>
                );
              })}
            </div>
          </div>

          <Separator />

          {/* PDF Settings - Header/Footer Configuration */}
          <Collapsible
            open={pdfSettingsOpen}
            onOpenChange={setPdfSettingsOpen}
            data-testid="pdf-settings-collapsible"
          >
            <CollapsibleTrigger asChild>
              <Button
                variant="ghost"
                size="sm"
                className="w-full justify-between hover-elevate"
                data-testid="button-toggle-pdf-settings"
              >
                <div className="flex items-center gap-2">
                  <Settings2 className="w-4 h-4" />
                  <span className="text-sm font-semibold">PDF Settings</span>
                </div>
                {pdfSettingsOpen ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </Button>
            </CollapsibleTrigger>
            <CollapsibleContent className="space-y-4 mt-4">
              <p className="text-xs text-muted-foreground">
                Configure repeating headers and footers for PDF reports
              </p>
              
              <Form {...pdfSettingsForm}>
                <form
                  onSubmit={pdfSettingsForm.handleSubmit((data) =>
                    updatePdfSettingsMutation.mutate(data)
                  )}
                  className="space-y-4"
                >
                  {/* Header Settings */}
                  <Card>
                    <CardHeader className="pb-3">
                      <CardTitle className="text-sm">Header Settings</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <FormField
                        control={pdfSettingsForm.control}
                        name="headerEnabled"
                        render={({ field }) => (
                          <FormItem className="flex items-center justify-between space-y-0">
                            <FormLabel className="text-sm">Enable Header</FormLabel>
                            <FormControl>
                              <Switch
                                checked={field.value}
                                onCheckedChange={field.onChange}
                                data-testid="switch-header-enabled"
                              />
                            </FormControl>
                          </FormItem>
                        )}
                      />

                      {headerEnabled && (
                        <>
                          <FormField
                            control={pdfSettingsForm.control}
                            name="headerShowLogo"
                            render={({ field }) => (
                              <FormItem className="flex items-center justify-between space-y-0">
                                <FormLabel className="text-sm">Show Logo</FormLabel>
                                <FormControl>
                                  <Switch
                                    checked={field.value}
                                    onCheckedChange={field.onChange}
                                    data-testid="switch-header-show-logo"
                                  />
                                </FormControl>
                              </FormItem>
                            )}
                          />

                          {pdfSettingsForm.watch("headerShowLogo") && (
                            <FormField
                              control={pdfSettingsForm.control}
                              name="headerLogoUrl"
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel className="text-xs">Logo URL</FormLabel>
                                  <FormControl>
                                    <Input
                                      {...field}
                                      placeholder="/uploads/logo.png"
                                      className="text-sm"
                                      data-testid="input-header-logo-url"
                                    />
                                  </FormControl>
                                  <FormDescription className="text-xs">
                                    Path to uploaded logo image
                                  </FormDescription>
                                </FormItem>
                              )}
                            />
                          )}

                          <FormField
                            control={pdfSettingsForm.control}
                            name="headerShowCompanyInfo"
                            render={({ field }) => (
                              <FormItem className="flex items-center justify-between space-y-0">
                                <FormLabel className="text-sm">Show Company Info</FormLabel>
                                <FormControl>
                                  <Switch
                                    checked={field.value}
                                    onCheckedChange={field.onChange}
                                    data-testid="switch-header-show-company-info"
                                  />
                                </FormControl>
                              </FormItem>
                            )}
                          />

                          {pdfSettingsForm.watch("headerShowCompanyInfo") && (
                            <FormField
                              control={pdfSettingsForm.control}
                              name="headerCompanyInfoTable"
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel className="text-xs">Company Info</FormLabel>
                                  <FormControl>
                                    <Textarea
                                      {...field}
                                      placeholder="Company Name&#10;Address Line 1&#10;Phone: {{company.phone}}"
                                      rows={3}
                                      className="text-sm font-mono"
                                      data-testid="textarea-header-company-info"
                                    />
                                  </FormControl>
                                  <FormDescription className="text-xs">
                                    Multi-line text (supports variables)
                                  </FormDescription>
                                </FormItem>
                              )}
                            />
                          )}

                          <FormField
                            control={pdfSettingsForm.control}
                            name="headerCustomText"
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel className="text-xs">Custom Header Text</FormLabel>
                                <FormControl>
                                  <Textarea
                                    {...field}
                                    placeholder="Safety Inspection Report - {{client.name}}"
                                    rows={2}
                                    className="text-sm font-mono"
                                    data-testid="textarea-header-custom-text"
                                  />
                                </FormControl>
                                <FormDescription className="text-xs">
                                  Optional additional text (supports variables)
                                </FormDescription>
                              </FormItem>
                            )}
                          />

                          <Separator className="my-4" />
                          <p className="text-xs font-semibold text-muted-foreground mb-3">Enhanced Professional Layout</p>

                          <FormField
                            control={pdfSettingsForm.control}
                            name="headerLeftLogoUrl"
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel className="text-xs">Left Logo</FormLabel>
                                <div className="space-y-2">
                                  <div className="flex gap-2 items-center">
                                    <Button
                                      type="button"
                                      variant="outline"
                                      size="sm"
                                      onClick={() => {
                                        const input = document.createElement('input');
                                        input.type = 'file';
                                        input.accept = 'image/*';
                                        input.onchange = async (e) => {
                                          const file = (e.target as HTMLInputElement).files?.[0];
                                          if (!file) return;
                                          
                                          const formData = new FormData();
                                          formData.append('file', file);
                                          
                                          try {
                                            const response = await fetch('/api/upload', {
                                              method: 'POST',
                                              body: formData,
                                            });
                                            const data = await response.json();
                                            field.onChange(data.url);
                                            toast({ title: "Logo uploaded successfully" });
                                          } catch (error) {
                                            toast({ 
                                              title: "Upload failed", 
                                              variant: "destructive" 
                                            });
                                          }
                                        };
                                        input.click();
                                      }}
                                      data-testid="button-upload-header-left-logo"
                                    >
                                      <Upload className="h-4 w-4 mr-2" />
                                      Browse Logo
                                    </Button>
                                    {field.value && (
                                      <Button
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => field.onChange('')}
                                        data-testid="button-clear-header-left-logo"
                                      >
                                        <X className="h-4 w-4" />
                                      </Button>
                                    )}
                                  </div>
                                  {field.value && (
                                    <div className="flex items-center gap-2 p-2 bg-muted rounded-md">
                                      <img 
                                        src={field.value} 
                                        alt="Left logo preview" 
                                        className="h-8 w-8 object-contain"
                                      />
                                      <span className="text-xs text-muted-foreground truncate flex-1">
                                        {field.value}
                                      </span>
                                    </div>
                                  )}
                                </div>
                                <FormDescription className="text-xs">
                                  Company logo displayed on the left
                                </FormDescription>
                              </FormItem>
                            )}
                          />

                          <FormField
                            control={pdfSettingsForm.control}
                            name="headerRightLogoUrl"
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel className="text-xs">Right Logo</FormLabel>
                                <div className="space-y-2">
                                  <div className="flex gap-2 items-center">
                                    <Button
                                      type="button"
                                      variant="outline"
                                      size="sm"
                                      onClick={() => {
                                        const input = document.createElement('input');
                                        input.type = 'file';
                                        input.accept = 'image/*';
                                        input.onchange = async (e) => {
                                          const file = (e.target as HTMLInputElement).files?.[0];
                                          if (!file) return;
                                          
                                          const formData = new FormData();
                                          formData.append('file', file);
                                          
                                          try {
                                            const response = await fetch('/api/upload', {
                                              method: 'POST',
                                              body: formData,
                                            });
                                            const data = await response.json();
                                            field.onChange(data.url);
                                            toast({ title: "Logo uploaded successfully" });
                                          } catch (error) {
                                            toast({ 
                                              title: "Upload failed", 
                                              variant: "destructive" 
                                            });
                                          }
                                        };
                                        input.click();
                                      }}
                                      data-testid="button-upload-header-right-logo"
                                    >
                                      <Upload className="h-4 w-4 mr-2" />
                                      Browse Logo
                                    </Button>
                                    {field.value && (
                                      <Button
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => field.onChange('')}
                                        data-testid="button-clear-header-right-logo"
                                      >
                                        <X className="h-4 w-4" />
                                      </Button>
                                    )}
                                  </div>
                                  {field.value && (
                                    <div className="flex items-center gap-2 p-2 bg-muted rounded-md">
                                      <img 
                                        src={field.value} 
                                        alt="Right logo preview" 
                                        className="h-8 w-8 object-contain"
                                      />
                                      <span className="text-xs text-muted-foreground truncate flex-1">
                                        {field.value}
                                      </span>
                                    </div>
                                  )}
                                </div>
                                <FormDescription className="text-xs">
                                  Client/partner logo displayed on the right
                                </FormDescription>
                              </FormItem>
                            )}
                          />

                          <FormField
                            control={pdfSettingsForm.control}
                            name="headerTableData"
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel className="text-xs">Header Table Content</FormLabel>
                                <FormControl>
                                  <Textarea
                                    {...field}
                                    placeholder="Adres: {{project.address}}&#10;Site ID: {{project.siteId}}&#10;Datum van rapport: {{survey.date}}"
                                    rows={4}
                                    className="text-sm font-mono"
                                    data-testid="textarea-header-table-data"
                                  />
                                </FormControl>
                                <FormDescription className="text-xs">
                                  Table content with variables (one entry per line)
                                </FormDescription>
                              </FormItem>
                            )}
                          />
                        </>
                      )}
                    </CardContent>
                  </Card>

                  {/* Footer Settings */}
                  <Card>
                    <CardHeader className="pb-3">
                      <CardTitle className="text-sm">Footer Settings</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <FormField
                        control={pdfSettingsForm.control}
                        name="footerEnabled"
                        render={({ field }) => (
                          <FormItem className="flex items-center justify-between space-y-0">
                            <FormLabel className="text-sm">Enable Footer</FormLabel>
                            <FormControl>
                              <Switch
                                checked={field.value}
                                onCheckedChange={field.onChange}
                                data-testid="switch-footer-enabled"
                              />
                            </FormControl>
                          </FormItem>
                        )}
                      />

                      {footerEnabled && (
                        <>
                          <FormField
                            control={pdfSettingsForm.control}
                            name="footerText"
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel className="text-xs">Footer Text</FormLabel>
                                <FormControl>
                                  <Textarea
                                    {...field}
                                    placeholder="Confidential - {{client.name}}"
                                    rows={2}
                                    className="text-sm font-mono"
                                    data-testid="textarea-footer-text"
                                  />
                                </FormControl>
                                <FormDescription className="text-xs">
                                  Optional footer text (supports variables)
                                </FormDescription>
                              </FormItem>
                            )}
                          />

                          <FormField
                            control={pdfSettingsForm.control}
                            name="footerShowPageNumbers"
                            render={({ field }) => (
                              <FormItem className="flex items-center justify-between space-y-0">
                                <FormLabel className="text-sm">Show Page Numbers</FormLabel>
                                <FormControl>
                                  <Switch
                                    checked={field.value}
                                    onCheckedChange={field.onChange}
                                    data-testid="switch-footer-show-page-numbers"
                                  />
                                </FormControl>
                              </FormItem>
                            )}
                          />

                          <Separator className="my-4" />
                          <p className="text-xs font-semibold text-muted-foreground mb-3">Enhanced Professional Layout</p>

                          <FormField
                            control={pdfSettingsForm.control}
                            name="footerTopLeftText"
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel className="text-xs">Top Row - Left Text</FormLabel>
                                <FormControl>
                                  <Input
                                    {...field}
                                    placeholder="Printdatum {{survey.printDate}}"
                                    className="text-sm font-mono"
                                    data-testid="input-footer-top-left-text"
                                  />
                                </FormControl>
                                <FormDescription className="text-xs">
                                  Text displayed on the left (e.g., print date)
                                </FormDescription>
                              </FormItem>
                            )}
                          />

                          <FormField
                            control={pdfSettingsForm.control}
                            name="footerTopRightText"
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel className="text-xs">Top Row - Right Text</FormLabel>
                                <FormControl>
                                  <Input
                                    {...field}
                                    placeholder="Paginanummer: {{PAGE_NUMBER}}/{{TOTAL_PAGES}}"
                                    className="text-sm font-mono"
                                    data-testid="input-footer-top-right-text"
                                  />
                                </FormControl>
                                <FormDescription className="text-xs">
                                  Text on the right. Use {"{PAGE_NUMBER}"} and {"{TOTAL_PAGES}"}
                                </FormDescription>
                              </FormItem>
                            )}
                          />

                          <FormField
                            control={pdfSettingsForm.control}
                            name="footerMiddleText"
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel className="text-xs">Middle Row - Company Line</FormLabel>
                                <FormControl>
                                  <Input
                                    {...field}
                                    placeholder="AB-SOLID bvba – Bureau voor Expertise en Veiligheidscoördinatie"
                                    className="text-sm font-mono"
                                    data-testid="input-footer-middle-text"
                                  />
                                </FormControl>
                                <FormDescription className="text-xs">
                                  Company name and description (full width)
                                </FormDescription>
                              </FormItem>
                            )}
                          />

                          <FormField
                            control={pdfSettingsForm.control}
                            name="footerBottomText"
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel className="text-xs">Bottom Row - Contact Line</FormLabel>
                                <FormControl>
                                  <Input
                                    {...field}
                                    placeholder="Koedreef 32, 9070 Destelbergen    tel 09 396 81 71    contact@ab-solid.eu"
                                    className="text-sm font-mono"
                                    data-testid="input-footer-bottom-text"
                                  />
                                </FormControl>
                                <FormDescription className="text-xs">
                                  Address and contact details (full width)
                                </FormDescription>
                              </FormItem>
                            )}
                          />
                        </>
                      )}
                    </CardContent>
                  </Card>

                  {/* Save Button */}
                  <Button
                    type="submit"
                    className="w-full"
                    disabled={updatePdfSettingsMutation.isPending}
                    data-testid="button-save-pdf-settings"
                  >
                    {updatePdfSettingsMutation.isPending ? "Saving..." : "Save PDF Settings"}
                  </Button>
                </form>
              </Form>
            </CollapsibleContent>
          </Collapsible>
        </div>
      </div>

      {/* Main Content Area - Canvas and/or Preview */}
      <div className="flex-1 flex">
        {/* Main Canvas */}
        <div className={`overflow-y-auto ${showLivePreview ? 'w-1/2 border-r' : 'flex-1'}`}>
          <div className="p-6 max-w-5xl mx-auto space-y-6">
          {/* Canvas Header */}
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold">{t("reportTemplates.builder.canvas")}</h1>
              <p className="text-sm text-muted-foreground mt-1">
                Click blocks from the palette or use quick-add buttons to build your template
              </p>
            </div>
            <div className="flex gap-2">
              <Button 
                variant="outline" 
                onClick={() => setShowLivePreview(!showLivePreview)}
                data-testid="button-toggle-preview"
              >
                <Eye className="w-4 h-4 mr-2" />
                {showLivePreview ? "Hide" : "Show"} Preview
              </Button>
              <Button 
                variant="outline" 
                onClick={() => cloneTemplateMutation.mutate()}
                disabled={cloneTemplateMutation.isPending}
                data-testid="button-clone-template"
              >
                {cloneTemplateMutation.isPending ? (
                  <>
                    <div className="w-4 h-4 mr-2 border-2 border-current border-t-transparent rounded-full animate-spin" />
                    Cloning...
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4 mr-2" />
                    Clone Template
                  </>
                )}
              </Button>
              <Button 
                variant="default" 
                onClick={() => downloadTestPDFMutation.mutate()}
                disabled={downloadTestPDFMutation.isPending}
                data-testid="button-download-test-pdf"
              >
                {downloadTestPDFMutation.isPending ? (
                  <>
                    <div className="w-4 h-4 mr-2 border-2 border-current border-t-transparent rounded-full animate-spin" />
                    Generating PDF...
                  </>
                ) : (
                  <>
                    <FileDown className="w-4 h-4 mr-2" />
                    Download Test PDF
                  </>
                )}
              </Button>
            </div>
          </div>

          {/* Zones */}
          {ZONES.map((zone) => {
            const zoneBlocks = getBlocksForZone(zone.id);
            return (
              <Card key={zone.id} data-testid={`zone-${zone.id}`}>
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <div>
                      <CardTitle className="text-lg">{zone.label}</CardTitle>
                      <CardDescription className="text-sm">
                        {zone.description} • {zoneBlocks.length} block{zoneBlocks.length !== 1 ? "s" : ""}
                      </CardDescription>
                    </div>
                    <div className="flex gap-2">
                      {BLOCK_TYPES.map((blockType) => {
                        const Icon = blockType.icon;
                        return (
                          <Button
                            key={blockType.id}
                            variant="outline"
                            size="sm"
                            onClick={() => handleAddBlock(blockType.id, zone.id)}
                            title={`Add ${blockType.label}`}
                            data-testid={`button-add-${blockType.id}-${zone.id}`}
                          >
                            <Plus className="w-3 h-3 mr-1" />
                            <Icon className="w-3 h-3" />
                          </Button>
                        );
                      })}
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-2">
                  {zoneBlocks.length === 0 ? (
                    <div className="text-center py-8 text-muted-foreground text-sm border-2 border-dashed rounded-md">
                      No blocks in this zone. Click a block type above to add one.
                    </div>
                  ) : (
                    zoneBlocks.map((block) => {
                      const blockMeta = BLOCK_TYPES.find((bt) => bt.id === block.type);
                      const BlockIcon = blockMeta?.icon;
                      const isDragging = draggedBlockId === block.id;
                      const isDragOver = dragOverBlockId === block.id;
                      return (
                        <Card
                          key={block.id}
                          className={`transition-all ${
                            isDragging ? "opacity-50" : ""
                          } ${
                            isDragOver ? "border-primary border-2" : ""
                          } ${
                            selectedBlock === block.id ? "ring-2 ring-primary" : ""
                          } ${
                            !block.isLocked ? "hover-elevate cursor-move" : "cursor-pointer"
                          }`}
                          onClick={() => setSelectedBlock(block.id)}
                          draggable={!block.isLocked}
                          onDragStart={(e) => !block.isLocked && handleDragStart(e, block.id)}
                          onDragEnd={handleDragEnd}
                          onDragOver={(e) => !block.isLocked && handleDragOver(e, block.id)}
                          onDragLeave={handleDragLeave}
                          onDrop={(e) => !block.isLocked && handleDrop(e, block.id, zone.id)}
                          data-testid={`block-${block.id}`}
                        >
                          <CardContent className="p-4">
                            <div className="flex items-center gap-3">
                              <GripVertical className={`w-4 h-4 ${block.isLocked ? 'text-muted-foreground/30' : 'text-muted-foreground cursor-grab active:cursor-grabbing'}`} />
                              {BlockIcon && <BlockIcon className="w-4 h-4 text-primary" />}
                              <div className="flex-1">
                                <div className="font-medium text-sm">
                                  {t(`reportTemplates.builder.blocks.${block.type}`)}
                                </div>
                                <div className="text-xs text-muted-foreground">
                                  Position: {block.orderIndex}
                                </div>
                              </div>
                              {block.isLocked && (
                                <Badge variant="secondary" className="text-xs">
                                  Locked
                                </Badge>
                              )}
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDeleteBlock(block.id);
                                }}
                                disabled={block.isLocked}
                                data-testid={`button-delete-block-${block.id}`}
                              >
                                <Trash2 className="w-4 h-4" />
                              </Button>
                            </div>
                          </CardContent>
                        </Card>
                      );
                    })
                  )}
                </CardContent>
              </Card>
            );
          })}
          </div>
        </div>

        {/* Live Preview Panel */}
        {showLivePreview && (
          <div className="w-1/2 overflow-y-auto bg-white dark:bg-background" data-testid="live-preview-panel">
            <div className="p-6">
              <div className="mb-6">
                <h3 className="text-lg font-semibold">Live Preview</h3>
                <p className="text-sm text-muted-foreground">
                  Preview updates automatically as you edit blocks
                </p>
              </div>
              <Separator className="mb-6" />
              {livePreviewData && livePreviewData.data ? (
                <div className="space-y-6 max-w-3xl mx-auto">
                  {/* Header Preview */}
                  {headerEnabled && (
                    <div className="border-b pb-4 mb-6" data-testid="header-preview">
                      <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">
                        PDF Header (Repeats on every page)
                      </div>
                      <div className="p-4 border rounded-md bg-muted/20">
                        {pdfSettingsForm.watch("headerShowLogo") && pdfSettingsForm.watch("headerLogoUrl") && (
                          <div className="mb-3">
                            <img 
                              src={pdfSettingsForm.watch("headerLogoUrl")} 
                              alt="Header Logo" 
                              className="h-16 object-contain"
                              onError={(e) => {
                                (e.target as HTMLImageElement).style.display = 'none';
                              }}
                            />
                          </div>
                        )}
                        {pdfSettingsForm.watch("headerShowCompanyInfo") && pdfSettingsForm.watch("headerCompanyInfoTable") && (
                          <div className="mb-3 text-sm whitespace-pre-wrap">
                            {replaceVariables(pdfSettingsForm.watch("headerCompanyInfoTable") || "", livePreviewData.data)}
                          </div>
                        )}
                        {pdfSettingsForm.watch("headerCustomText") && (
                          <div className="text-sm whitespace-pre-wrap">
                            {replaceVariables(pdfSettingsForm.watch("headerCustomText") || "", livePreviewData.data)}
                          </div>
                        )}
                        {!pdfSettingsForm.watch("headerShowLogo") && 
                         !pdfSettingsForm.watch("headerShowCompanyInfo") && 
                         !pdfSettingsForm.watch("headerCustomText") && (
                          <p className="text-xs text-muted-foreground italic">
                            Header enabled but no content configured
                          </p>
                        )}
                      </div>
                    </div>
                  )}

                  {ZONES.map((zone) => {
                    const zoneBlocks = (livePreviewData.blocks?.filter(
                      (block: any) => block.layoutZone === zone.id
                    ) || []).sort((a: any, b: any) => a.orderIndex - b.orderIndex);
                    
                    if (zoneBlocks.length === 0) return null;
                    
                    // Render blocks in order, grouping consecutive normal blocks by alignment
                    const renderBlocksInOrder = () => {
                      const elements: JSX.Element[] = [];
                      let pendingNormalBlocks: { left: any[], center: any[], right: any[] } = { left: [], center: [], right: [] };
                      let groupKey = 0;
                      
                      const flushNormalBlocks = () => {
                        const hasLeft = pendingNormalBlocks.left.length > 0;
                        const hasCenter = pendingNormalBlocks.center.length > 0;
                        const hasRight = pendingNormalBlocks.right.length > 0;
                        
                        if (!hasLeft && !hasCenter && !hasRight) return;
                        
                        const alignmentCount = (hasLeft ? 1 : 0) + (hasCenter ? 1 : 0) + (hasRight ? 1 : 0);
                        
                        if (alignmentCount === 1) {
                          // Only one alignment - render vertically
                          if (hasLeft) {
                            pendingNormalBlocks.left.forEach(block => {
                              elements.push(
                                <div key={block.id} className="p-4 border rounded-md bg-card w-full">
                                  <BlockPreview block={block} reportData={livePreviewData.data} />
                                </div>
                              );
                            });
                          }
                          if (hasCenter) {
                            pendingNormalBlocks.center.forEach(block => {
                              elements.push(
                                <div key={block.id} className="p-4 border rounded-md bg-card w-full text-center">
                                  <BlockPreview block={block} reportData={livePreviewData.data} />
                                </div>
                              );
                            });
                          }
                          if (hasRight) {
                            pendingNormalBlocks.right.forEach(block => {
                              elements.push(
                                <div key={block.id} className="p-4 border rounded-md bg-card w-full text-right">
                                  <BlockPreview block={block} reportData={livePreviewData.data} />
                                </div>
                              );
                            });
                          }
                        } else {
                          // Multiple alignments - use flex layout
                          elements.push(
                            <div key={`group-${groupKey++}`} className="flex gap-6 items-start w-full">
                              {hasLeft && (
                                <div className="flex-1 space-y-4">
                                  {pendingNormalBlocks.left.map((block: any) => (
                                    <div key={block.id} className="p-4 border rounded-md bg-card">
                                      <BlockPreview block={block} reportData={livePreviewData.data} />
                                    </div>
                                  ))}
                                </div>
                              )}
                              {hasCenter && (
                                <div className="flex-1 space-y-4">
                                  {pendingNormalBlocks.center.map((block: any) => (
                                    <div key={block.id} className="p-4 border rounded-md text-center bg-card">
                                      <BlockPreview block={block} reportData={livePreviewData.data} />
                                    </div>
                                  ))}
                                </div>
                              )}
                              {hasRight && (
                                <div className="flex-1 space-y-4">
                                  {pendingNormalBlocks.right.map((block: any) => (
                                    <div key={block.id} className="p-4 border rounded-md text-right bg-card">
                                      <BlockPreview block={block} reportData={livePreviewData.data} />
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        }
                        
                        pendingNormalBlocks = { left: [], center: [], right: [] };
                      };
                      
                      zoneBlocks.forEach((block: any) => {
                        if (block.settings?.fullWidth === true) {
                          // Flush pending normal blocks before full-width block
                          flushNormalBlocks();
                          // Render full-width block immediately
                          elements.push(
                            <div key={block.id} className="p-4 border rounded-md bg-card w-full">
                              <BlockPreview block={block} reportData={livePreviewData.data} />
                            </div>
                          );
                        } else {
                          // Accumulate normal blocks by alignment
                          const alignment = block.alignment || block.settings?.alignment || 'left';
                          if (alignment === 'left') pendingNormalBlocks.left.push(block);
                          else if (alignment === 'center') pendingNormalBlocks.center.push(block);
                          else if (alignment === 'right') pendingNormalBlocks.right.push(block);
                        }
                      });
                      
                      // Flush any remaining normal blocks
                      flushNormalBlocks();
                      
                      return elements;
                    };
                    
                    return (
                      <div key={zone.id} className="space-y-3">
                        <div className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
                          {zone.label}
                        </div>
                        {renderBlocksInOrder()}
                      </div>
                    );
                  })}

                  {/* Footer Preview */}
                  {footerEnabled && (
                    <div className="border-t pt-4 mt-6" data-testid="footer-preview">
                      <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">
                        PDF Footer (Repeats on every page)
                      </div>
                      <div className="p-4 border rounded-md bg-muted/20 flex items-center justify-between">
                        <div className="flex-1">
                          {pdfSettingsForm.watch("footerText") ? (
                            <div className="text-sm whitespace-pre-wrap">
                              {replaceVariables(pdfSettingsForm.watch("footerText") || "", livePreviewData.data)}
                            </div>
                          ) : (
                            <p className="text-xs text-muted-foreground italic">No footer text configured</p>
                          )}
                        </div>
                        {pdfSettingsForm.watch("footerShowPageNumbers") && (
                          <div className="text-sm text-right ml-4">
                            <span className="text-muted-foreground">Page 1 / 3</span>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="text-center py-12 text-muted-foreground">
                  <p>Loading preview...</p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Right Sidebar - Block Properties */}
      {selectedBlock && (
        <div className="w-96 border-l bg-muted/30 overflow-y-auto">
          <div className="p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold">{t("reportTemplates.builder.properties")}</h3>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setSelectedBlock(null)}
                data-testid="button-close-properties"
              >
                Close
              </Button>
            </div>
            <Separator className="mb-6" />
            <BlockEditorWrapper
              block={selectedBlockObj}
              onUpdate={handleUpdateBlock}
              isPending={updateBlockMutation.isPending}
              allowedVariables={extendedAllowedVariables}
            />
          </div>
        </div>
      )}

      {/* Zone Selector Dialog */}
      <Dialog open={zoneDialogOpen} onOpenChange={setZoneDialogOpen}>
        <DialogContent data-testid="dialog-zone-selector">
          <DialogHeader>
            <DialogTitle>Select Zone</DialogTitle>
            <DialogDescription>
              Choose where to add the {selectedBlockType && t(`reportTemplates.builder.blocks.${selectedBlockType}`)} block
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-3 mt-4">
            {ZONES.map((zone) => (
              <Button
                key={zone.id}
                variant="outline"
                className="h-auto p-4 flex flex-col items-start gap-2"
                onClick={() => selectedBlockType && handleAddBlock(selectedBlockType, zone.id)}
                data-testid={`button-zone-${zone.id}`}
              >
                <div className="font-semibold text-sm">{zone.label}</div>
                <div className="text-xs text-muted-foreground text-left">
                  {zone.description}
                </div>
                <div className="text-xs text-muted-foreground">
                  {getBlocksForZone(zone.id).length} blocks
                </div>
              </Button>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
