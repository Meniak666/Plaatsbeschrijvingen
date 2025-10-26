import { useState, useMemo, useEffect } from "react";
import { useParams, useLocation } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useReportDataTemplateBuilderStore } from "@/stores/reportDataTemplateBuilderStore";
import { 
  ArrowLeft, 
  Plus, 
  Trash2, 
  GripVertical,
  Type,
  Palette,
  Image as ImageIcon,
  BarChart3,
  GitBranch,
  PenTool,
  LayoutGrid,
  Eye,
  CheckCircle2,
  XCircle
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
import { apiRequest } from "@/lib/queryClient";
import { queryClient } from "@/lib/queryClient";
import type { ReportDataTemplate, ReportType, ReportDataTemplateBlock } from "@shared/schema";
import type { LucideIcon } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";

// Block types for Report Data formatting
const BLOCK_TYPES: Array<{
  id: string;
  label: string;
  icon: LucideIcon;
  description: string;
}> = [
  { 
    id: "findingsDisplay", 
    label: "Findings Display", 
    icon: Eye, 
    description: "Unified block: Photo Gallery mode or Full Details mode with text + photos" 
  },
  { 
    id: "titleStyle", 
    label: "Title Styling", 
    icon: Type, 
    description: "Configure how section titles appear (bold, underline, size, alignment)" 
  },
  { 
    id: "textBoxStyle", 
    label: "Text Box Style", 
    icon: Palette, 
    description: "Define styles for violation/finding boxes (colors, borders, spacing)" 
  },
  { 
    id: "photoLayout", 
    label: "Photo Layout", 
    icon: ImageIcon, 
    description: "Control photo size, position, and spacing" 
  },
  { 
    id: "statisticalSummary", 
    label: "Statistical Summary", 
    icon: BarChart3, 
    description: "Show statistics (total violations, by severity, etc.)" 
  },
  { 
    id: "categoryLayout", 
    label: "Category Layout", 
    icon: LayoutGrid, 
    description: "V1-style category grouping with display format" 
  },
  { 
    id: "conditionalSection", 
    label: "Conditional Section", 
    icon: GitBranch, 
    description: "Show/hide sections based on data conditions" 
  },
  { 
    id: "signatureBlock", 
    label: "Signature Block", 
    icon: PenTool, 
    description: "Signature fields for approvals" 
  },
];

export default function ReportDataTemplateBuilder() {
  const { id } = useParams();
  const [, navigate] = useLocation();
  const { t } = useTranslation();
  const { toast } = useToast();
  // selectedBlock now comes from Zustand store below
  const [addBlockDialogOpen, setAddBlockDialogOpen] = useState(false);
  const [selectedBlockType, setSelectedBlockType] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(true);

  // Fetch template details
  const { data: template, isLoading: templateLoading } = useQuery<ReportDataTemplate>({
    queryKey: ["/api/report-data-templates", id],
    enabled: !!id,
  });

  // Fetch blocks for this template from server
  const { data: serverBlocks = [], isLoading: blocksLoading } = useQuery<ReportDataTemplateBlock[]>({
    queryKey: ["/api/report-data-templates", id, "blocks"],
    enabled: !!id,
  });

  // Use Zustand store for instant UI updates
  const storeBlocks = useReportDataTemplateBuilderStore(state => state.blocks);
  const selectedBlock = useReportDataTemplateBuilderStore(state => state.selectedBlockId);
  const currentTemplateId = useReportDataTemplateBuilderStore(state => state.currentTemplateId);
  const initializeBlocks = useReportDataTemplateBuilderStore(state => state.initializeBlocks);
  const setSelectedBlock = useReportDataTemplateBuilderStore(state => state.setSelectedBlock);
  const updateBlockSettings = useReportDataTemplateBuilderStore(state => state.updateBlockSettings);
  const deleteBlock = useReportDataTemplateBuilderStore(state => state.deleteBlock);
  const reorderBlocks = useReportDataTemplateBuilderStore(state => state.reorderBlocks);
  const updateBlockOrders = useReportDataTemplateBuilderStore(state => state.updateBlockOrders);
  const addBlock = useReportDataTemplateBuilderStore(state => state.addBlock);

  // Sort blocks by orderIndex - memoize to prevent unnecessary re-sorts
  const blocks = useMemo(() => {
    return [...storeBlocks].sort((a, b) => a.orderIndex - b.orderIndex);
  }, [storeBlocks]);

  // Initialize store with server data when template changes
  useEffect(() => {
    if (!blocksLoading && serverBlocks && id && currentTemplateId !== id) {
      initializeBlocks(id, serverBlocks);
    }
  }, [blocksLoading, serverBlocks, id, currentTemplateId, initializeBlocks]);

  // Fetch report types
  const { data: reportTypes = [] } = useQuery<ReportType[]>({
    queryKey: ["/api/report-types"],
  });

  // Get the report type for this template
  const templateReportType = reportTypes.find(rt => rt.id === template?.reportTypeId);

  // Create block handler using store
  const handleCreateBlock = async (data: { type: string; label: string }) => {
    const nextOrderIndex = blocks.length > 0 
      ? Math.max(...blocks.map(b => b.orderIndex)) + 1 
      : 0;
    
    try {
      // Call server first
      const response = await apiRequest("POST", `/api/report-data-templates/${id}/blocks`, {
        type: data.type,
        label: data.label,
        orderIndex: nextOrderIndex,
        settings: getDefaultSettingsForBlockType(data.type),
      });
      const newBlock = await response.json();
      
      // Then update store
      addBlock(newBlock);
      
      toast({
        title: "Block Added",
        description: "Block has been added to the template",
      });
      setAddBlockDialogOpen(false);
      setSelectedBlockType(null);
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to add block",
        variant: "destructive",
      });
    }
  };

  // Update block handler using store
  const handleUpdateBlock = async (data: { blockId: string; label?: string; settings?: any }) => {
    if (!id) return;
    
    try {
      // Update store first (optimistic)
      if (data.settings !== undefined) {
        updateBlockSettings(data.blockId, data.settings);
      }
      
      // Then sync to server with correct URL format
      await apiRequest("PATCH", `/api/report-data-templates/${id}/blocks/${data.blockId}`, {
        ...(data.label !== undefined && { label: data.label }),
        ...(data.settings !== undefined && { settings: data.settings }),
      });
      
      toast({
        title: "Settings Saved",
        description: "Block settings have been saved successfully",
      });
    } catch (error) {
      console.error("Failed to update block:", error);
      toast({
        title: "Error",
        description: "Failed to save block settings",
        variant: "destructive",
      });
    }
  };

  // Delete block handler - server first, then store
  const handleDeleteBlock = async (blockId: string) => {
    try {
      // Call server first with correct endpoint
      await apiRequest("DELETE", `/api/report-data-templates/${id}/blocks/${blockId}`, {});
      
      // Then update store
      deleteBlock(blockId);
      
      toast({
        title: "Block Removed",
        description: "Block has been removed from the template",
      });
      setSelectedBlock(null);
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to delete block",
        variant: "destructive",
      });
    }
  };

  // Reorder blocks handler - optimistically update store, then sync to server
  const handleReorderBlocks = async (reorderedBlocks: Array<{ id: string; orderIndex: number }>) => {
    try {
      // Update store first (optimistic)
      updateBlockOrders(reorderedBlocks);
      
      // Then sync to server
      await apiRequest("PATCH", `/api/report-data-templates/${id}/blocks/reorder`, {
        blocks: reorderedBlocks,
      });
      
    } catch (error) {
      // On error, reset store and refetch from server to restore correct state
      const resetStore = useReportDataTemplateBuilderStore.getState().resetStore;
      resetStore();
      
      const response = await fetch(`/api/report-data-templates/${id}/blocks`);
      const freshBlocks = await response.json();
      if (id) {
        initializeBlocks(id, freshBlocks);
      }
      
      toast({
        title: "Error",
        description: "Failed to reorder blocks",
        variant: "destructive",
      });
    }
  };

  // Helper: Get default settings for a block type
  function getDefaultSettingsForBlockType(type: string): any {
    switch (type) {
      case "titleStyle":
        return {
          fontSize: "18px",
          fontWeight: "bold",
          textAlign: "center",
          textDecoration: "underline",
          color: "#000000",
          marginBottom: "12px",
        };
      case "textBoxStyle":
        return {
          violationBgColor: "#fef2f2",
          goodPracticeBgColor: "#f0fdf4",
          solutionBgColor: "#dbeafe",
          borderRadius: "4px",
          padding: "12px",
          marginBottom: "8px",
          showIcon: true,
          showSolution: true, // Show solution/oplossing by default
        };
      case "photoLayout":
        return {
          width: "180px",
          position: "right",
          spacing: "12px",
          borderRadius: "4px",
          showCaption: true,
        };
      case "statisticalSummary":
        return {
          showTotalCount: true,
          showBySeverity: true,
          showByCategory: true,
          layout: "horizontal",
        };
      case "categoryLayout":
        return {
          showCategoryTitle: true,
          groupByCategory: true,
        };
      case "conditionalSection":
        return {
          condition: "hasSeverity",
          value: "high",
          showWhenTrue: true,
        };
      case "signatureBlock":
        return {
          fields: ["inspector", "client"],
          showDate: true,
          layout: "horizontal",
        };
      case "findingsDisplay":
        return {
          displayMode: "photoGallery", // Default to photo gallery mode
          photoWidth: "180px",
          photoSpacing: "12px",
          showPhotoCaption: true,
          // Full Details mode settings (only used when displayMode = "fullDetails")
          borderRadius: "8px",
          padding: "16px",
          violationBgColor: "#fee2e2",
          goodPracticeBgColor: "#dcfce7",
          showIcons: true,
          showSolution: true,
        };
      default:
        return {};
    }
  }

  // Handle add block
  const handleAddBlock = () => {
    if (!selectedBlockType) return;
    
    const blockType = BLOCK_TYPES.find(bt => bt.id === selectedBlockType);
    if (!blockType) return;
    
    handleCreateBlock({
      type: selectedBlockType,
      label: blockType.label,
    });
  };

  // Handle move block up using store
  const handleMoveBlockUp = async (blockId: string) => {
    const blockIndex = blocks.findIndex(b => b.id === blockId);
    if (blockIndex <= 0) return;
    
    const blockToMoveUp = blocks[blockIndex];
    const blockAbove = blocks[blockIndex - 1];
    
    const reorderedBlocks = [
      { id: blockToMoveUp.id, orderIndex: blockAbove.orderIndex },
      { id: blockAbove.id, orderIndex: blockToMoveUp.orderIndex },
    ];
    
    await handleReorderBlocks(reorderedBlocks);
  };

  // Handle move block down using store
  const handleMoveBlockDown = async (blockId: string) => {
    const blockIndex = blocks.findIndex(b => b.id === blockId);
    if (blockIndex >= blocks.length - 1) return;
    
    const blockToMoveDown = blocks[blockIndex];
    const blockBelow = blocks[blockIndex + 1];
    
    const reorderedBlocks = [
      { id: blockToMoveDown.id, orderIndex: blockBelow.orderIndex },
      { id: blockBelow.id, orderIndex: blockToMoveDown.orderIndex },
    ];
    
    await handleReorderBlocks(reorderedBlocks);
  };

  const selectedBlockData = selectedBlock !== null ? blocks.find(b => b.id === selectedBlock) : null;

  // Generate live preview data whenever blocks change - exactly like PDF Report Template Builder
  const previewBlocks = useMemo(() => {
    return [...blocks].sort((a, b) => a.orderIndex - b.orderIndex);
  }, [blocks]);

  if (templateLoading || blocksLoading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-center">
          <div className="text-lg font-medium">Loading template...</div>
        </div>
      </div>
    );
  }

  if (!template) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-center">
          <div className="text-lg font-medium">Template not found</div>
          <Button onClick={() => navigate("/report-data-templates")} className="mt-4" data-testid="button-back">
            Go Back
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col">
      {/* Header */}
      <div className="border-b p-4 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => navigate("/report-data-templates")}
            data-testid="button-back"
          >
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div>
            <h1 className="text-2xl font-bold">{template.name}</h1>
            <p className="text-sm text-muted-foreground">
              {template.description || "Configure how survey findings are formatted"}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="outline">
            {templateReportType?.displayName || "No Report Type"}
          </Badge>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowPreview(!showPreview)}
            data-testid="button-toggle-preview"
          >
            <Eye className="h-4 w-4 mr-2" />
            {showPreview ? "Hide" : "Show"} Preview
          </Button>
        </div>
      </div>

      {/* Main content */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left panel: Block list */}
        <div className="w-80 border-r flex flex-col">
          <div className="p-4 border-b">
            <Button
              onClick={() => setAddBlockDialogOpen(true)}
              className="w-full"
              data-testid="button-add-block"
            >
              <Plus className="h-4 w-4 mr-2" />
              Add Block
            </Button>
          </div>
          
          <ScrollArea className="flex-1">
            <div className="p-4 space-y-2">
              {blocks.length === 0 ? (
                <div className="text-center text-sm text-muted-foreground py-8">
                  No blocks yet. Add your first block to start configuring the template.
                </div>
              ) : (
                blocks.map((block, index) => {
                  const blockType = BLOCK_TYPES.find(bt => bt.id === block.type);
                  const Icon = blockType?.icon || Type;
                  
                  return (
                    <Card
                      key={block.id}
                      className={`cursor-pointer hover-elevate transition-colors ${
                        selectedBlock === block.id ? "ring-2 ring-primary" : ""
                      }`}
                      onClick={() => setSelectedBlock(block.id)}
                      data-testid={`card-block-${block.id}`}
                    >
                      <CardContent className="p-3">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2 flex-1">
                            <GripVertical className="h-4 w-4 text-muted-foreground" />
                            <Icon className="h-4 w-4" />
                            <div className="flex-1 min-w-0">
                              <div className="font-medium text-sm truncate">{block.label}</div>
                              <div className="text-xs text-muted-foreground">{block.type}</div>
                            </div>
                          </div>
                          <div className="flex items-center gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-6 w-6"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleMoveBlockUp(block.id);
                              }}
                              disabled={index === 0}
                              data-testid={`button-move-up-${block.id}`}
                            >
                              ↑
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-6 w-6"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleMoveBlockDown(block.id);
                              }}
                              disabled={index === blocks.length - 1}
                              data-testid={`button-move-down-${block.id}`}
                            >
                              ↓
                            </Button>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })
              )}
            </div>
          </ScrollArea>
        </div>

        {/* Middle panel: Block editor */}
        <div className="flex-1 flex flex-col overflow-hidden">
          <ScrollArea className="flex-1">
            <div className="p-6">
              {selectedBlockData ? (
                <BlockEditor
                  block={selectedBlockData}
                  onUpdate={(settings) => {
                    handleUpdateBlock({
                      blockId: selectedBlockData.id,
                      settings,
                    });
                  }}
                  onDelete={() => {
                    handleDeleteBlock(selectedBlockData.id);
                  }}
                />
              ) : (
                <div className="flex items-center justify-center h-full text-muted-foreground">
                  Select a block to configure its settings
                </div>
              )}
            </div>
          </ScrollArea>
        </div>

        {/* Right panel: Preview */}
        {showPreview && (
          <div className="w-2/5 border-l flex flex-col bg-muted/30">
            <div className="p-4 border-b bg-background">
              <h3 className="font-semibold">Preview</h3>
              <p className="text-xs text-muted-foreground">How findings will appear in reports</p>
            </div>
            <ScrollArea className="flex-1">
              <div className="p-4">
                <PreviewPanel 
                  key={blocks.map(b => `${b.id}-${JSON.stringify(b.settings)}`).join(',')} 
                  blocks={previewBlocks} 
                />
              </div>
            </ScrollArea>
          </div>
        )}
      </div>

      {/* Add Block Dialog */}
      <Dialog open={addBlockDialogOpen} onOpenChange={setAddBlockDialogOpen}>
        <DialogContent data-testid="dialog-add-block">
          <DialogHeader>
            <DialogTitle>Add Block</DialogTitle>
            <DialogDescription>
              Choose a block type to add to your template
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid gap-2">
              {BLOCK_TYPES.map((blockType) => (
                <Card
                  key={blockType.id}
                  className={`cursor-pointer hover-elevate transition-colors ${
                    selectedBlockType === blockType.id ? "ring-2 ring-primary" : ""
                  }`}
                  onClick={() => setSelectedBlockType(blockType.id)}
                  data-testid={`card-block-type-${blockType.id}`}
                >
                  <CardContent className="p-4">
                    <div className="flex items-start gap-3">
                      <blockType.icon className="h-5 w-5 mt-0.5" />
                      <div className="flex-1">
                        <div className="font-medium">{blockType.label}</div>
                        <div className="text-sm text-muted-foreground">
                          {blockType.description}
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => {
                  setAddBlockDialogOpen(false);
                  setSelectedBlockType(null);
                }}
                data-testid="button-cancel-add-block"
              >
                Cancel
              </Button>
              <Button
                onClick={handleAddBlock}
                disabled={!selectedBlockType}
                data-testid="button-confirm-add-block"
              >
                Add Block
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// Block editor component
function BlockEditor({ 
  block, 
  onUpdate, 
  onDelete 
}: { 
  block: ReportDataTemplateBlock; 
  onUpdate: (settings: any) => void; 
  onDelete: () => void;
}) {
  const [settings, setSettings] = useState(block.settings || {});
  
  // Sync local state when block.settings changes (e.g., after refresh)
  useEffect(() => {
    setSettings(block.settings || {});
  }, [block.settings, block.id]);
  
  const handleSettingChange = (key: string, value: any) => {
    const newSettings = { ...settings, [key]: value };
    setSettings(newSettings);
    onUpdate(newSettings);
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle>{block.label}</CardTitle>
            <CardDescription>Configure {block.type} settings</CardDescription>
          </div>
          <Button
            variant="destructive"
            size="sm"
            onClick={onDelete}
            data-testid="button-delete-block"
          >
            <Trash2 className="h-4 w-4 mr-2" />
            Delete
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Render settings based on block type */}
        {block.type === "titleStyle" && (
          <TitleStyleEditor settings={settings} onChange={handleSettingChange} />
        )}
        {block.type === "textBoxStyle" && (
          <TextBoxStyleEditor settings={settings} onChange={handleSettingChange} />
        )}
        {block.type === "photoLayout" && (
          <PhotoLayoutEditor settings={settings} onChange={handleSettingChange} />
        )}
        {block.type === "statisticalSummary" && (
          <StatisticalSummaryEditor settings={settings} onChange={handleSettingChange} />
        )}
        {block.type === "categoryLayout" && (
          <CategoryLayoutEditor settings={settings} onChange={handleSettingChange} />
        )}
        {block.type === "conditionalSection" && (
          <ConditionalSectionEditor settings={settings} onChange={handleSettingChange} />
        )}
        {block.type === "signatureBlock" && (
          <SignatureBlockEditor settings={settings} onChange={handleSettingChange} />
        )}
        {block.type === "findingsDisplay" && (
          <FindingsDisplayEditor settings={settings} onChange={handleSettingChange} />
        )}
      </CardContent>
    </Card>
  );
}

// Title Style Editor
function TitleStyleEditor({ settings, onChange }: { settings: any; onChange: (key: string, value: any) => void }) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label>Font Size</Label>
          <Input
            type="text"
            value={settings.fontSize || "18px"}
            onChange={(e) => onChange("fontSize", e.target.value)}
            data-testid="input-font-size"
          />
        </div>
        <div className="space-y-2">
          <Label>Font Weight</Label>
          <Select
            value={settings.fontWeight || "bold"}
            onValueChange={(value) => onChange("fontWeight", value)}
          >
            <SelectTrigger data-testid="select-font-weight">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="normal">Normal</SelectItem>
              <SelectItem value="bold">Bold</SelectItem>
              <SelectItem value="600">Semi-Bold</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label>Text Align</Label>
          <Select
            value={settings.textAlign || "center"}
            onValueChange={(value) => onChange("textAlign", value)}
          >
            <SelectTrigger data-testid="select-text-align">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="left">Left</SelectItem>
              <SelectItem value="center">Center</SelectItem>
              <SelectItem value="right">Right</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label>Text Decoration</Label>
          <Select
            value={settings.textDecoration || "underline"}
            onValueChange={(value) => onChange("textDecoration", value)}
          >
            <SelectTrigger data-testid="select-text-decoration">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">None</SelectItem>
              <SelectItem value="underline">Underline</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
      <div className="space-y-2">
        <Label>Color</Label>
        <Input
          type="color"
          value={settings.color || "#000000"}
          onChange={(e) => onChange("color", e.target.value)}
          data-testid="input-color"
        />
      </div>
    </div>
  );
}

// Text Box Style Editor
function TextBoxStyleEditor({ settings, onChange }: { settings: any; onChange: (key: string, value: any) => void }) {
  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label>Violation Background Color</Label>
        <Input
          type="color"
          value={settings.violationBgColor || "#fef2f2"}
          onChange={(e) => onChange("violationBgColor", e.target.value)}
          data-testid="input-violation-bg-color"
        />
      </div>
      <div className="space-y-2">
        <Label>Good Practice Background Color</Label>
        <Input
          type="color"
          value={settings.goodPracticeBgColor || "#f0fdf4"}
          onChange={(e) => onChange("goodPracticeBgColor", e.target.value)}
          data-testid="input-good-practice-bg-color"
        />
      </div>
      <div className="space-y-2">
        <Label>Solution Background Color</Label>
        <Input
          type="color"
          value={settings.solutionBgColor || "#dbeafe"}
          onChange={(e) => onChange("solutionBgColor", e.target.value)}
          data-testid="input-solution-bg-color"
        />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label>Border Radius</Label>
          <Input
            type="text"
            value={settings.borderRadius || "4px"}
            onChange={(e) => onChange("borderRadius", e.target.value)}
            data-testid="input-border-radius"
          />
        </div>
        <div className="space-y-2">
          <Label>Padding</Label>
          <Input
            type="text"
            value={settings.padding || "12px"}
            onChange={(e) => onChange("padding", e.target.value)}
            data-testid="input-padding"
          />
        </div>
      </div>
      <div className="flex items-center justify-between">
        <Label>Show Icon</Label>
        <Switch
          checked={settings.showIcon !== false}
          onCheckedChange={(checked) => onChange("showIcon", checked)}
          data-testid="switch-show-icon"
        />
      </div>
      <div className="flex items-center justify-between">
        <Label>Show Solution/Oplossing</Label>
        <Switch
          checked={settings.showSolution !== false}
          onCheckedChange={(checked) => onChange("showSolution", checked)}
          data-testid="switch-show-solution"
        />
      </div>
    </div>
  );
}

// Photo Layout Editor
function PhotoLayoutEditor({ settings, onChange }: { settings: any; onChange: (key: string, value: any) => void }) {
  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label>Width</Label>
        <Input
          type="text"
          value={settings.width || "180px"}
          onChange={(e) => onChange("width", e.target.value)}
          data-testid="input-width"
        />
      </div>
      <div className="space-y-2">
        <Label>Position</Label>
        <Select
          value={settings.position || "right"}
          onValueChange={(value) => onChange("position", value)}
        >
          <SelectTrigger data-testid="select-position">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="left">Left</SelectItem>
            <SelectItem value="right">Right</SelectItem>
            <SelectItem value="inline">Inline</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-2">
        <Label>Spacing</Label>
        <Input
          type="text"
          value={settings.spacing || "12px"}
          onChange={(e) => onChange("spacing", e.target.value)}
          data-testid="input-spacing"
        />
      </div>
      <div className="flex items-center justify-between">
        <Label>Show Caption</Label>
        <Switch
          checked={settings.showCaption !== false}
          onCheckedChange={(checked) => onChange("showCaption", checked)}
          data-testid="switch-show-caption"
        />
      </div>
    </div>
  );
}

// Statistical Summary Editor
function StatisticalSummaryEditor({ settings, onChange }: { settings: any; onChange: (key: string, value: any) => void }) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <Label>Show Total Count</Label>
        <Switch
          checked={settings.showTotalCount !== false}
          onCheckedChange={(checked) => onChange("showTotalCount", checked)}
          data-testid="switch-show-total-count"
        />
      </div>
      <div className="flex items-center justify-between">
        <Label>Show By Severity</Label>
        <Switch
          checked={settings.showBySeverity !== false}
          onCheckedChange={(checked) => onChange("showBySeverity", checked)}
          data-testid="switch-show-by-severity"
        />
      </div>
      <div className="flex items-center justify-between">
        <Label>Show By Category</Label>
        <Switch
          checked={settings.showByCategory !== false}
          onCheckedChange={(checked) => onChange("showByCategory", checked)}
          data-testid="switch-show-by-category"
        />
      </div>
      <div className="space-y-2">
        <Label>Layout</Label>
        <Select
          value={settings.layout || "horizontal"}
          onValueChange={(value) => onChange("layout", value)}
        >
          <SelectTrigger data-testid="select-layout">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="horizontal">Horizontal</SelectItem>
            <SelectItem value="vertical">Vertical</SelectItem>
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}

// Category Layout Editor
function CategoryLayoutEditor({ settings, onChange }: { settings: any; onChange: (key: string, value: any) => void }) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <Label>Show Category Title</Label>
        <Switch
          checked={settings.showCategoryTitle !== false}
          onCheckedChange={(checked) => onChange("showCategoryTitle", checked)}
          data-testid="switch-show-category-title"
        />
      </div>
      <div className="flex items-center justify-between">
        <Label>Group By Category</Label>
        <Switch
          checked={settings.groupByCategory !== false}
          onCheckedChange={(checked) => onChange("groupByCategory", checked)}
          data-testid="switch-group-by-category"
        />
      </div>
    </div>
  );
}

// Conditional Section Editor
function ConditionalSectionEditor({ settings, onChange }: { settings: any; onChange: (key: string, value: any) => void }) {
  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label>Condition</Label>
        <Select
          value={settings.condition || "hasSeverity"}
          onValueChange={(value) => onChange("condition", value)}
        >
          <SelectTrigger data-testid="select-condition">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="hasSeverity">Has Severity</SelectItem>
            <SelectItem value="hasCategory">Has Category</SelectItem>
            <SelectItem value="hasPhotos">Has Photos</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-2">
        <Label>Value</Label>
        <Input
          type="text"
          value={settings.value || ""}
          onChange={(e) => onChange("value", e.target.value)}
          placeholder="e.g., high, medium, low"
          data-testid="input-value"
        />
      </div>
      <div className="flex items-center justify-between">
        <Label>Show When True</Label>
        <Switch
          checked={settings.showWhenTrue !== false}
          onCheckedChange={(checked) => onChange("showWhenTrue", checked)}
          data-testid="switch-show-when-true"
        />
      </div>
    </div>
  );
}

// Signature Block Editor
function SignatureBlockEditor({ settings, onChange }: { settings: any; onChange: (key: string, value: any) => void }) {
  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label>Fields</Label>
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <Switch
              checked={(settings.fields || []).includes("inspector")}
              onCheckedChange={(checked) => {
                const fields = settings.fields || [];
                onChange("fields", checked ? [...fields, "inspector"] : fields.filter((f: string) => f !== "inspector"));
              }}
              data-testid="switch-field-inspector"
            />
            <Label>Inspector</Label>
          </div>
          <div className="flex items-center gap-2">
            <Switch
              checked={(settings.fields || []).includes("client")}
              onCheckedChange={(checked) => {
                const fields = settings.fields || [];
                onChange("fields", checked ? [...fields, "client"] : fields.filter((f: string) => f !== "client"));
              }}
              data-testid="switch-field-client"
            />
            <Label>Client</Label>
          </div>
        </div>
      </div>
      <div className="flex items-center justify-between">
        <Label>Show Date</Label>
        <Switch
          checked={settings.showDate !== false}
          onCheckedChange={(checked) => onChange("showDate", checked)}
          data-testid="switch-show-date"
        />
      </div>
      <div className="space-y-2">
        <Label>Layout</Label>
        <Select
          value={settings.layout || "horizontal"}
          onValueChange={(value) => onChange("layout", value)}
        >
          <SelectTrigger data-testid="select-signature-layout">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="horizontal">Horizontal</SelectItem>
            <SelectItem value="vertical">Vertical</SelectItem>
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}

// Findings Display Editor - Unified block for photo gallery or full details
function FindingsDisplayEditor({ settings, onChange }: { settings: any; onChange: (key: string, value: any) => void }) {
  const displayMode = settings.displayMode || "photoGallery";
  
  return (
    <div className="space-y-4">
      <div className="p-3 bg-muted/50 rounded-md border">
        <p className="text-sm font-medium mb-2">Display Mode</p>
        <p className="text-xs text-muted-foreground">
          Stacked Photos: Title above each photo (vertical layout)<br/>
          Photo Gallery: Shows photos in a grid (title + images)<br/>
          Full Details: Shows all text and photos (comprehensive format)
        </p>
      </div>
      
      <div className="space-y-2">
        <Label>Mode</Label>
        <Select
          value={displayMode}
          onValueChange={(value) => onChange("displayMode", value)}
        >
          <SelectTrigger data-testid="select-display-mode">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="stackedPhotos">Stacked Photos</SelectItem>
            <SelectItem value="photoGallery">Photo Gallery</SelectItem>
            <SelectItem value="fullDetails">Full Details</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <Separator />

      {/* Stacked Photos Mode Settings */}
      {displayMode === "stackedPhotos" && (
        <div className="space-y-4">
          <Label className="text-sm font-semibold">Title Styling</Label>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Font Size</Label>
              <Input
                type="text"
                value={settings.titleFontSize || "18px"}
                onChange={(e) => onChange("titleFontSize", e.target.value)}
                data-testid="input-title-font-size"
              />
            </div>
            <div className="space-y-2">
              <Label>Font Weight</Label>
              <Select
                value={settings.titleFontWeight || "bold"}
                onValueChange={(value) => onChange("titleFontWeight", value)}
              >
                <SelectTrigger data-testid="select-title-font-weight">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="normal">Normal</SelectItem>
                  <SelectItem value="bold">Bold</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Alignment</Label>
              <Select
                value={settings.titleAlign || "center"}
                onValueChange={(value) => onChange("titleAlign", value)}
              >
                <SelectTrigger data-testid="select-title-align">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="left">Left</SelectItem>
                  <SelectItem value="center">Center</SelectItem>
                  <SelectItem value="right">Right</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Bottom Margin</Label>
              <Input
                type="text"
                value={settings.titleMarginBottom || "12px"}
                onChange={(e) => onChange("titleMarginBottom", e.target.value)}
                data-testid="input-title-margin-bottom"
              />
            </div>
          </div>
          
          <Separator />
          
          <Label className="text-sm font-semibold">Photo Settings</Label>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Max Width</Label>
              <Input
                type="text"
                value={settings.photoMaxWidth || "300px"}
                onChange={(e) => onChange("photoMaxWidth", e.target.value)}
                data-testid="input-photo-max-width"
              />
            </div>
            <div className="space-y-2">
              <Label>Alignment</Label>
              <Select
                value={settings.photoAlign || "center"}
                onValueChange={(value) => onChange("photoAlign", value)}
              >
                <SelectTrigger data-testid="select-photo-align">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="left">Left</SelectItem>
                  <SelectItem value="center">Center</SelectItem>
                  <SelectItem value="right">Right</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          
          <div className="space-y-2">
            <Label>Spacing Between Items</Label>
            <Input
              type="text"
              value={settings.itemSpacing || "32px"}
              onChange={(e) => onChange("itemSpacing", e.target.value)}
              data-testid="input-item-spacing"
            />
          </div>
          
          <Separator />
          
          <Label className="text-sm font-semibold">Display Options</Label>
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Label>Show Background</Label>
              <Switch
                checked={settings.showBackground === true}
                onCheckedChange={(checked) => onChange("showBackground", checked)}
                data-testid="switch-show-background"
              />
            </div>
            <div className="flex items-center justify-between">
              <Label>Show Border</Label>
              <Switch
                checked={settings.showBorder === true}
                onCheckedChange={(checked) => onChange("showBorder", checked)}
                data-testid="switch-show-border"
              />
            </div>
            {(settings.showBackground || settings.showBorder) && (
              <>
                <div className="space-y-2">
                  <Label>Border Radius</Label>
                  <Input
                    type="text"
                    value={settings.borderRadius || "8px"}
                    onChange={(e) => onChange("borderRadius", e.target.value)}
                    data-testid="input-stacked-border-radius"
                  />
                </div>
                {settings.showBackground && (
                  <div className="space-y-2">
                    <Label>Padding</Label>
                    <Input
                      type="text"
                      value={settings.padding || "16px"}
                      onChange={(e) => onChange("padding", e.target.value)}
                      data-testid="input-stacked-padding"
                    />
                  </div>
                )}
              </>
            )}
            <div className="flex items-center justify-between">
              <Label>Show Description</Label>
              <Switch
                checked={settings.showDescription === true}
                onCheckedChange={(checked) => onChange("showDescription", checked)}
                data-testid="switch-show-description"
              />
            </div>
            <div className="flex items-center justify-between">
              <Label>Show Photo Caption</Label>
              <Switch
                checked={settings.showPhotoCaption === true}
                onCheckedChange={(checked) => onChange("showPhotoCaption", checked)}
                data-testid="switch-stacked-show-photo-caption"
              />
            </div>
          </div>
        </div>
      )}

      {/* Photo Gallery Mode Settings */}
      {displayMode === "photoGallery" && (
        <div className="space-y-4">
          <Label className="text-sm font-semibold">Photo Settings</Label>
          <div className="space-y-2">
            <Label>Photo Width</Label>
            <Input
              type="text"
              value={settings.photoWidth || "180px"}
              onChange={(e) => onChange("photoWidth", e.target.value)}
              data-testid="input-photo-width"
            />
          </div>
          <div className="space-y-2">
            <Label>Photo Spacing</Label>
            <Input
              type="text"
              value={settings.photoSpacing || "12px"}
              onChange={(e) => onChange("photoSpacing", e.target.value)}
              data-testid="input-photo-spacing"
            />
          </div>
          <div className="flex items-center justify-between">
            <Label>Show Photo Captions</Label>
            <Switch
              checked={settings.showPhotoCaption !== false}
              onCheckedChange={(checked) => onChange("showPhotoCaption", checked)}
              data-testid="switch-show-photo-caption"
            />
          </div>
        </div>
      )}

      {/* Text Settings - only shown in Full Details mode */}
      {displayMode === "fullDetails" && (
        <>
          <Separator />
          <div className="space-y-4">
            <Label className="text-sm font-semibold">Text Box Settings</Label>
            <div className="space-y-2">
              <Label>Border Radius</Label>
              <Input
                type="text"
                value={settings.borderRadius || "8px"}
                onChange={(e) => onChange("borderRadius", e.target.value)}
                data-testid="input-border-radius"
              />
            </div>
            <div className="space-y-2">
              <Label>Padding</Label>
              <Input
                type="text"
                value={settings.padding || "16px"}
                onChange={(e) => onChange("padding", e.target.value)}
                data-testid="input-padding"
              />
            </div>
            <div className="space-y-2">
              <Label>Violation Background</Label>
              <Input
                type="color"
                value={settings.violationBgColor || "#fee2e2"}
                onChange={(e) => onChange("violationBgColor", e.target.value)}
                data-testid="input-violation-bg"
              />
            </div>
            <div className="space-y-2">
              <Label>Good Practice Background</Label>
              <Input
                type="color"
                value={settings.goodPracticeBgColor || "#dcfce7"}
                onChange={(e) => onChange("goodPracticeBgColor", e.target.value)}
                data-testid="input-good-practice-bg"
              />
            </div>
            <div className="flex items-center justify-between">
              <Label>Show Severity Icons</Label>
              <Switch
                checked={settings.showIcons !== false}
                onCheckedChange={(checked) => onChange("showIcons", checked)}
                data-testid="switch-show-icons"
              />
            </div>
            <div className="flex items-center justify-between">
              <Label>Show Solution Text</Label>
              <Switch
                checked={settings.showSolution !== false}
                onCheckedChange={(checked) => onChange("showSolution", checked)}
                data-testid="switch-show-solution"
              />
            </div>
          </div>
        </>
      )}
    </div>
  );
}

// Sample findings data for realistic preview
const SAMPLE_FINDINGS = [
  {
    id: "1",
    category: "Safety Equipment",
    title: "Safety signage missing", // Short title from AI or manual item naming
    description: "Missing safety signage at construction zone entrance. Warning signs are not visible from 50 meters away.", // AI-generated description (only in Full Details mode)
    solution: "Install proper warning signs at 50m intervals approaching the construction zone. Use reflective materials for visibility.",
    isPositive: false,
    severity: "high",
    photoUrl: "https://images.unsplash.com/photo-1581092918056-0c4c3acd3789?w=400",
    photoCaption: "Construction zone entrance without signage"
  },
  {
    id: "2",
    category: "Safety Equipment",
    title: "Proper PPE usage", // Short title from AI or manual item naming
    description: "Proper PPE equipment available and being used by all workers. Hard hats, safety vests, and boots worn correctly.", // AI-generated description (only in Full Details mode)
    isPositive: true,
    severity: "low",
    photoUrl: "https://images.unsplash.com/photo-1504307651254-35680f356dfd?w=400",
    photoCaption: "Workers wearing proper PPE"
  },
  {
    id: "3",
    category: "Site Cleanliness",
    title: "Walkway debris hazard", // Short title from AI or manual item naming
    description: "Loose materials and debris scattered across walkways creating tripping hazards.", // AI-generated description (only in Full Details mode)
    solution: "Clear all walkways immediately. Designate specific storage areas for materials and implement daily cleanup schedule.",
    isPositive: false,
    severity: "medium",
  },
  {
    id: "4",
    category: "Site Cleanliness",
    title: "Well-organized work area", // Short title from AI or manual item naming
    description: "Work area is well-organized with materials properly stored and labeled.", // AI-generated description (only in Full Details mode)
    isPositive: true,
    severity: "low",
  },
];

// Preview Panel - Realistic combined preview like PDF Template Builder
function PreviewPanel({ blocks }: { blocks: ReportDataTemplateBlock[] }) {
  // blocks are already sorted by parent component's useMemo
  const sortedBlocks = blocks;

  // Group findings by category
  const findingsByCategory: Record<string, typeof SAMPLE_FINDINGS> = {};
  SAMPLE_FINDINGS.forEach(finding => {
    if (!findingsByCategory[finding.category]) {
      findingsByCategory[finding.category] = [];
    }
    findingsByCategory[finding.category].push(finding);
  });

  // Get block settings - these will update when blocks prop changes
  const titleSettings = (sortedBlocks.find(b => b.type === "titleStyle")?.settings || {}) as any;
  const textBoxSettings = (sortedBlocks.find(b => b.type === "textBoxStyle")?.settings || {}) as any;
  const photoSettings = (sortedBlocks.find(b => b.type === "photoLayout")?.settings || {}) as any;
  const statsSettings = (sortedBlocks.find(b => b.type === "statisticalSummary")?.settings || {}) as any;
  const categorySettings = (sortedBlocks.find(b => b.type === "categoryLayout")?.settings || {}) as any;
  const signatureSettings = (sortedBlocks.find(b => b.type === "signatureBlock")?.settings || {}) as any;
  const findingsDisplaySettings = (sortedBlocks.find(b => b.type === "findingsDisplay")?.settings || {}) as any;
  
  // Check if we're using the unified findingsDisplay block
  const hasFindingsDisplay = sortedBlocks.some(b => b.type === "findingsDisplay");
  const displayMode = hasFindingsDisplay ? findingsDisplaySettings.displayMode : null;
  const isPhotoGalleryMode = displayMode === "photoGallery";
  const isStackedPhotosMode = displayMode === "stackedPhotos";
  const isFullDetailsMode = displayMode === "fullDetails";

  const violationCount = SAMPLE_FINDINGS.filter(f => !f.isPositive).length;
  const goodPracticeCount = SAMPLE_FINDINGS.filter(f => f.isPositive).length;

  if (blocks.length === 0) {
    return (
      <div className="text-center text-muted-foreground py-12 px-4">
        <BarChart3 className="h-12 w-12 mx-auto mb-3 opacity-50" />
        <p className="font-medium">No blocks added yet</p>
        <p className="text-sm mt-1">Add blocks to see how findings will appear</p>
      </div>
    );
  }

  return (
    <div className="space-y-4 bg-white p-6 rounded-md border-2 border-primary/20">
      <div className="text-xs font-medium text-muted-foreground uppercase mb-4">
        Live Preview
      </div>

      {/* Statistical Summary */}
      {sortedBlocks.some(b => b.type === "statisticalSummary") && (
        <div className={`flex ${statsSettings.layout === "vertical" ? "flex-col" : "flex-row"} gap-3 p-3 bg-muted/50 rounded`}>
          {statsSettings.showTotalCount !== false && (
            <div className="flex items-center gap-2">
              <span className="font-semibold">{SAMPLE_FINDINGS.length}</span>
              <span className="text-sm text-muted-foreground">Total Findings</span>
            </div>
          )}
          {statsSettings.showBySeverity !== false && (
            <div className="flex items-center gap-2">
              <Badge variant="destructive" className="text-xs">{violationCount} Violations</Badge>
              <Badge variant="default" className="text-xs bg-green-500">{goodPracticeCount} Good Practices</Badge>
            </div>
          )}
          {statsSettings.showByCategory !== false && (
            <div className="flex items-center gap-2">
              <span className="text-sm text-muted-foreground">{Object.keys(findingsByCategory).length} Categories</span>
            </div>
          )}
        </div>
      )}

      {/* Findings Display - Unified Block (Photo Gallery or Full Details) */}
      {hasFindingsDisplay ? (
        <>
          {isStackedPhotosMode ? (
            /* Stacked Photos Mode - Vertical layout with title above each photo */
            <div>
              {SAMPLE_FINDINGS.filter(f => f.photoUrl).map((finding, idx, arr) => {
                const containerStyle: React.CSSProperties = {};
                if (findingsDisplaySettings.showBackground) {
                  containerStyle.backgroundColor = finding.isPositive ? "#dcfce7" : "#fee2e2";
                }
                if (findingsDisplaySettings.showBorder) {
                  containerStyle.border = "2px solid";
                  containerStyle.borderColor = finding.isPositive ? "#86efac" : "#fca5a5";
                }
                if (findingsDisplaySettings.showBackground || findingsDisplaySettings.showBorder) {
                  containerStyle.borderRadius = findingsDisplaySettings.borderRadius || "8px";
                }
                if (findingsDisplaySettings.showBackground) {
                  containerStyle.padding = findingsDisplaySettings.padding || "16px";
                }
                
                return (
                  <div 
                    key={finding.id} 
                    style={{
                      ...containerStyle,
                      marginBottom: idx < arr.length - 1 ? (findingsDisplaySettings.itemSpacing || "32px") : "0",
                    }}
                  >
                    {/* Title */}
                    <div
                      style={{
                        fontSize: findingsDisplaySettings.titleFontSize || "18px",
                        fontWeight: findingsDisplaySettings.titleFontWeight || "bold",
                        textAlign: findingsDisplaySettings.titleAlign || "center",
                        marginBottom: findingsDisplaySettings.titleMarginBottom || "12px",
                      }}
                    >
                      {finding.title || finding.category}
                    </div>
                    
                    {/* Photo */}
                    <div
                      style={{
                        display: "flex",
                        justifyContent: findingsDisplaySettings.photoAlign || "center",
                      }}
                    >
                      <img
                        src={finding.photoUrl}
                        alt={finding.photoCaption || "Finding photo"}
                        style={{
                          maxWidth: findingsDisplaySettings.photoMaxWidth || "300px",
                          width: "100%",
                          height: "auto",
                          borderRadius: "4px",
                        }}
                      />
                    </div>
                    
                    {/* Description */}
                    {findingsDisplaySettings.showDescription && finding.description && (
                      <div className="text-sm mt-3">
                        {finding.description}
                      </div>
                    )}
                    
                    {/* Photo Caption */}
                    {findingsDisplaySettings.showPhotoCaption && finding.photoCaption && (
                      <div className="text-xs text-muted-foreground mt-2 text-center">
                        {finding.photoCaption}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : isPhotoGalleryMode ? (
            /* Photo Gallery Mode - Only items with photos, showing title + photo (no AI description text) */
            Object.entries(findingsByCategory).map(([category, findings]) => {
              const findingsWithPhotos = findings.filter(f => f.photoUrl);
              if (findingsWithPhotos.length === 0) return null;
              
              return (
                <div key={category}>
                  {/* Category Title */}
                  <div className="text-lg font-semibold mb-3">{category}</div>
                  
                  {/* Photo Items - Simple title + photo layout (NO AI description text) */}
                  {findingsWithPhotos.map((finding) => (
                    <div key={finding.id} className="mb-6">
                      {/* Short Title (from AI or manual item naming) - NOT the full description */}
                      <div className="text-sm font-medium mb-2">{finding.title}</div>
                      
                      {/* Photo */}
                      <div
                        style={{
                          width: findingsDisplaySettings.photoWidth || "180px",
                          borderRadius: "4px",
                          overflow: "hidden",
                        }}
                      >
                        <img 
                          src={finding.photoUrl} 
                          alt={finding.photoCaption || "Finding photo"} 
                          className="w-full h-auto"
                        />
                        {findingsDisplaySettings.showPhotoCaption !== false && finding.photoCaption && (
                          <div className="text-xs text-muted-foreground mt-1">
                            {finding.photoCaption}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              );
            })
          ) : isFullDetailsMode ? (
            /* Full Details Mode - All text + photos */
            Object.entries(findingsByCategory).map(([category, findings]) => (
              <div key={category}>
                {/* Category Title */}
                <div
                  style={{
                    fontSize: "18px",
                    fontWeight: "bold",
                    textAlign: "center",
                    marginBottom: "12px",
                  }}
                >
                  {category}
                </div>

                {/* Findings with full details */}
                {findings.map((finding) => {
                  const bgColor = finding.isPositive 
                    ? (findingsDisplaySettings.goodPracticeBgColor || "#dcfce7")
                    : (findingsDisplaySettings.violationBgColor || "#fee2e2");

                  return (
                    <div
                      key={finding.id}
                      style={{
                        backgroundColor: bgColor,
                        borderRadius: findingsDisplaySettings.borderRadius || "8px",
                        padding: findingsDisplaySettings.padding || "16px",
                        marginBottom: "12px",
                        position: "relative",
                        overflow: "hidden",
                      }}
                    >
                      {/* Photo (if available) */}
                      {finding.photoUrl && (
                        <div
                          style={{
                            float: "right",
                            width: findingsDisplaySettings.photoWidth || "180px",
                            marginLeft: findingsDisplaySettings.photoSpacing || "12px",
                            borderRadius: "4px",
                            overflow: "hidden",
                          }}
                        >
                          <img 
                            src={finding.photoUrl} 
                            alt={finding.photoCaption || "Finding photo"} 
                            className="w-full h-auto"
                          />
                          {findingsDisplaySettings.showPhotoCaption !== false && finding.photoCaption && (
                            <div className="text-xs text-muted-foreground mt-1">
                              {finding.photoCaption}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Icon */}
                      {findingsDisplaySettings.showIcons !== false && (
                        <span className="inline-block mr-2">
                          {finding.isPositive ? (
                            <CheckCircle2 className="h-4 w-4 inline text-green-600" />
                          ) : (
                            <XCircle className="h-4 w-4 inline text-red-600" />
                          )}
                        </span>
                      )}

                      {/* Description */}
                      <div className="text-sm">
                        <div>{finding.description}</div>
                        
                        {/* Solution */}
                        {findingsDisplaySettings.showSolution !== false && finding.solution && (
                          <div className="mt-2 p-2 rounded text-sm bg-blue-50 dark:bg-blue-900/20">
                            <strong className="text-xs uppercase tracking-wide opacity-75">Oplossing:</strong>
                            <div className="mt-1">{finding.solution}</div>
                          </div>
                        )}
                      </div>
                      
                      <div style={{ clear: "both" }} />
                    </div>
                  );
                })}
              </div>
            ))
          ) : (
            /* Default/Unknown mode */
            <div className="text-center text-muted-foreground py-6">
              <p className="text-sm">Select a display mode to preview findings</p>
            </div>
          )}
        </>
      ) : (
        /* Legacy mode - separate blocks for textBoxStyle, photoLayout, etc. */
        Object.entries(findingsByCategory).map(([category, findings]) => (
          <div key={category}>
            {/* Category Title */}
            {categorySettings.showCategoryTitle !== false && (
              <div
                style={{
                  fontSize: titleSettings.fontSize || "18px",
                  fontWeight: titleSettings.fontWeight || "bold",
                  textAlign: titleSettings.textAlign || "center",
                  textDecoration: titleSettings.textDecoration || "underline",
                  color: titleSettings.color || "#000000",
                  marginBottom: titleSettings.marginBottom || "12px",
                }}
              >
                {category}
              </div>
            )}

            {/* Findings */}
            {findings.map((finding) => {
              const bgColor = finding.isPositive 
                ? (textBoxSettings.goodPracticeBgColor || "#f0fdf4")
                : (textBoxSettings.violationBgColor || "#fef2f2");

              return (
                <div
                  key={finding.id}
                  style={{
                    backgroundColor: bgColor,
                    borderRadius: textBoxSettings.borderRadius || "4px",
                    padding: textBoxSettings.padding || "12px",
                    marginBottom: textBoxSettings.marginBottom || "8px",
                    position: "relative",
                    overflow: "hidden",
                  }}
                  className="group"
                >
                  {/* Photo (if available and photoLayout block exists) */}
                  {finding.photoUrl && sortedBlocks.some(b => b.type === "photoLayout") && (
                    <div
                      style={{
                        float: photoSettings.position === "right" ? "right" : photoSettings.position === "left" ? "left" : "none",
                        width: photoSettings.width || "180px",
                        marginLeft: photoSettings.position === "right" ? photoSettings.spacing || "12px" : "0",
                        marginRight: photoSettings.position === "left" ? photoSettings.spacing || "12px" : "0",
                        marginBottom: photoSettings.position === "inline" ? photoSettings.spacing || "12px" : "0",
                        borderRadius: photoSettings.borderRadius || "4px",
                        overflow: "hidden",
                      }}
                    >
                      <img 
                        src={finding.photoUrl} 
                        alt={finding.photoCaption || "Finding photo"} 
                        className="w-full h-auto"
                      />
                      {photoSettings.showCaption !== false && finding.photoCaption && (
                        <div className="text-xs text-muted-foreground mt-1">
                          {finding.photoCaption}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Icon */}
                  {textBoxSettings.showIcon !== false && (
                    <span className="inline-block mr-2">
                      {finding.isPositive ? (
                        <CheckCircle2 className="h-4 w-4 inline text-green-600" />
                      ) : (
                        <XCircle className="h-4 w-4 inline text-red-600" />
                      )}
                    </span>
                  )}

                  {/* Description */}
                  <div className="text-sm">
                    <div>{finding.description}</div>
                    
                    {/* Solution/Oplossing */}
                    {textBoxSettings.showSolution !== false && finding.solution && (
                      <div 
                        className="mt-2 p-2 rounded text-sm"
                        style={{
                          backgroundColor: textBoxSettings.solutionBgColor || "#dbeafe",
                        }}
                      >
                        <strong className="text-xs uppercase tracking-wide opacity-75">Oplossing:</strong>
                        <div className="mt-1">{finding.solution}</div>
                      </div>
                    )}
                  </div>
                  
                  <div style={{ clear: "both" }} />
                </div>
              );
            })}
          </div>
        ))
      )}

      {/* Signature Block */}
      {sortedBlocks.some(b => b.type === "signatureBlock") && (
        <div 
          className="mt-8 pt-6 border-t"
          style={{
            display: "flex",
            flexDirection: signatureSettings.layout === "vertical" ? "column" : "row",
            gap: signatureSettings.layout === "vertical" ? "24px" : "32px",
          }}
        >
          {(signatureSettings.fields || ["inspector", "client"]).includes("inspector") && (
            <div className="flex-1">
              <div className="border-b border-foreground/30 mb-2 pb-1">
                ___________________________
              </div>
              <div className="text-sm font-medium">Inspector Signature</div>
              {signatureSettings.showDate !== false && (
                <div className="text-xs text-muted-foreground mt-1">Date: __________</div>
              )}
            </div>
          )}
          {(signatureSettings.fields || ["inspector", "client"]).includes("client") && (
            <div className="flex-1">
              <div className="border-b border-foreground/30 mb-2 pb-1">
                ___________________________
              </div>
              <div className="text-sm font-medium">Client Signature</div>
              {signatureSettings.showDate !== false && (
                <div className="text-xs text-muted-foreground mt-1">Date: __________</div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
