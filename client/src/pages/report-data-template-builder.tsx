import { useState, useMemo } from "react";
import { useParams, useLocation } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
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
import type { ReportDataTemplate, ReportType } from "@shared/schema";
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

interface Block {
  id: string;
  reportDataTemplateId: string;
  type: string;
  label: string;
  orderIndex: number;
  settings: any;
}

export default function ReportDataTemplateBuilder() {
  const { id } = useParams();
  const [, navigate] = useLocation();
  const { t } = useTranslation();
  const { toast } = useToast();
  const [selectedBlock, setSelectedBlock] = useState<string | null>(null);
  const [addBlockDialogOpen, setAddBlockDialogOpen] = useState(false);
  const [selectedBlockType, setSelectedBlockType] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(true);

  // Fetch template details
  const { data: template, isLoading: templateLoading } = useQuery<ReportDataTemplate>({
    queryKey: ["/api/report-data-templates", id],
    enabled: !!id,
  });

  // Fetch blocks for this template
  const { data: blocks = [], isLoading: blocksLoading } = useQuery<Block[]>({
    queryKey: ["/api/report-data-templates", id, "blocks"],
    enabled: !!id,
  });

  // Fetch report types
  const { data: reportTypes = [] } = useQuery<ReportType[]>({
    queryKey: ["/api/report-types"],
  });

  // Get the report type for this template
  const templateReportType = reportTypes.find(rt => rt.id === template?.reportTypeId);

  // Create block mutation
  const createBlockMutation = useMutation({
    mutationFn: async (data: { type: string; label: string }) => {
      const nextOrderIndex = blocks.length > 0 
        ? Math.max(...blocks.map(b => b.orderIndex)) + 1 
        : 0;
      
      const response = await apiRequest("POST", `/api/report-data-templates/${id}/blocks`, {
        type: data.type,
        label: data.label,
        orderIndex: nextOrderIndex,
        settings: getDefaultSettingsForBlockType(data.type),
      });
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/report-data-templates", id, "blocks"] });
      toast({
        title: "Block Added",
        description: "Block has been added to the template",
      });
      setAddBlockDialogOpen(false);
      setSelectedBlockType(null);
    },
  });

  // Update block mutation
  const updateBlockMutation = useMutation({
    mutationFn: async (data: { blockId: string; label?: string; settings?: any }) => {
      const response = await apiRequest("PATCH", `/api/report-data-template-blocks/${data.blockId}`, {
        ...(data.label !== undefined && { label: data.label }),
        ...(data.settings !== undefined && { settings: data.settings }),
      });
      return response.json();
    },
    onMutate: async (data) => {
      // Cancel outgoing refetches
      await queryClient.cancelQueries({ queryKey: ["/api/report-data-templates", id, "blocks"] });
      
      // Snapshot the previous value
      const previousBlocks = queryClient.getQueryData(["/api/report-data-templates", id, "blocks"]);
      
      // Optimistically update to the new value
      queryClient.setQueryData(["/api/report-data-templates", id, "blocks"], (old: any) => {
        if (!old) return old;
        return old.map((block: any) => 
          block.id === data.blockId 
            ? { 
                ...block, 
                ...(data.label !== undefined && { label: data.label }),
                ...(data.settings !== undefined && { settings: data.settings })
              }
            : block
        );
      });
      
      return { previousBlocks };
    },
    onError: (err, data, context) => {
      // Rollback on error
      if (context?.previousBlocks) {
        queryClient.setQueryData(["/api/report-data-templates", id, "blocks"], context.previousBlocks);
      }
    },
    onSuccess: () => {
      toast({
        title: "Block Updated",
        description: "Block settings have been saved",
      });
    },
  });

  // Delete block mutation
  const deleteBlockMutation = useMutation({
    mutationFn: async (blockId: string) => {
      await apiRequest("DELETE", `/api/report-data-template-blocks/${blockId}`, {});
    },
    onMutate: async (blockId) => {
      // Cancel outgoing refetches
      await queryClient.cancelQueries({ queryKey: ["/api/report-data-templates", id, "blocks"] });
      
      // Snapshot the previous value
      const previousBlocks = queryClient.getQueryData(["/api/report-data-templates", id, "blocks"]);
      
      // Optimistically remove the block
      queryClient.setQueryData(["/api/report-data-templates", id, "blocks"], (old: any) => {
        if (!old) return old;
        return old.filter((block: any) => block.id !== blockId);
      });
      
      return { previousBlocks };
    },
    onError: (err, blockId, context) => {
      // Rollback on error
      if (context?.previousBlocks) {
        queryClient.setQueryData(["/api/report-data-templates", id, "blocks"], context.previousBlocks);
      }
    },
    onSuccess: () => {
      toast({
        title: "Block Removed",
        description: "Block has been removed from the template",
      });
      setSelectedBlock(null);
    },
  });

  // Reorder blocks mutation
  const reorderBlocksMutation = useMutation({
    mutationFn: async (reorderedBlocks: Array<{ id: string; orderIndex: number }>) => {
      const response = await apiRequest("PATCH", `/api/report-data-templates/${id}/blocks/reorder`, {
        blocks: reorderedBlocks,
      });
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/report-data-templates", id, "blocks"] });
    },
  });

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
          displayFormat: "grouped",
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
      default:
        return {};
    }
  }

  // Handle add block
  const handleAddBlock = () => {
    if (!selectedBlockType) return;
    
    const blockType = BLOCK_TYPES.find(bt => bt.id === selectedBlockType);
    if (!blockType) return;
    
    createBlockMutation.mutate({
      type: selectedBlockType,
      label: blockType.label,
    });
  };

  // Handle move block up - with optimistic update
  const handleMoveBlockUp = async (blockId: string) => {
    const blockIndex = blocks.findIndex(b => b.id === blockId);
    if (blockIndex <= 0) return;
    
    const blockToMoveUp = blocks[blockIndex];
    const blockAbove = blocks[blockIndex - 1];
    
    // Cancel outgoing refetches
    await queryClient.cancelQueries({ queryKey: ["/api/report-data-templates", id, "blocks"] });
    
    // Snapshot the previous value
    const previousBlocks = queryClient.getQueryData(["/api/report-data-templates", id, "blocks"]);
    
    // Optimistically swap order indices
    queryClient.setQueryData(["/api/report-data-templates", id, "blocks"], (old: any) => {
      if (!old) return old;
      return old.map((block: any) => {
        if (block.id === blockToMoveUp.id) {
          return { ...block, orderIndex: blockAbove.orderIndex };
        }
        if (block.id === blockAbove.id) {
          return { ...block, orderIndex: blockToMoveUp.orderIndex };
        }
        return block;
      });
    });
    
    try {
      await Promise.all([
        apiRequest("PATCH", `/api/report-data-template-blocks/${blockToMoveUp.id}`, {
          orderIndex: blockAbove.orderIndex,
        }),
        apiRequest("PATCH", `/api/report-data-template-blocks/${blockAbove.id}`, {
          orderIndex: blockToMoveUp.orderIndex,
        }),
      ]);
    } catch (error) {
      // Rollback on error
      queryClient.setQueryData(["/api/report-data-templates", id, "blocks"], previousBlocks);
      console.error("Error moving block up:", error);
      toast({
        title: "Error",
        description: "Failed to move block",
        variant: "destructive",
      });
    }
  };

  // Handle move block down - with optimistic update
  const handleMoveBlockDown = async (blockId: string) => {
    const blockIndex = blocks.findIndex(b => b.id === blockId);
    if (blockIndex >= blocks.length - 1) return;
    
    const blockToMoveDown = blocks[blockIndex];
    const blockBelow = blocks[blockIndex + 1];
    
    // Cancel outgoing refetches
    await queryClient.cancelQueries({ queryKey: ["/api/report-data-templates", id, "blocks"] });
    
    // Snapshot the previous value
    const previousBlocks = queryClient.getQueryData(["/api/report-data-templates", id, "blocks"]);
    
    // Optimistically swap order indices
    queryClient.setQueryData(["/api/report-data-templates", id, "blocks"], (old: any) => {
      if (!old) return old;
      return old.map((block: any) => {
        if (block.id === blockToMoveDown.id) {
          return { ...block, orderIndex: blockBelow.orderIndex };
        }
        if (block.id === blockBelow.id) {
          return { ...block, orderIndex: blockToMoveDown.orderIndex };
        }
        return block;
      });
    });
    
    try {
      await Promise.all([
        apiRequest("PATCH", `/api/report-data-template-blocks/${blockToMoveDown.id}`, {
          orderIndex: blockBelow.orderIndex,
        }),
        apiRequest("PATCH", `/api/report-data-template-blocks/${blockBelow.id}`, {
          orderIndex: blockToMoveDown.orderIndex,
        }),
      ]);
    } catch (error) {
      // Rollback on error
      queryClient.setQueryData(["/api/report-data-templates", id, "blocks"], previousBlocks);
      console.error("Error moving block down:", error);
      toast({
        title: "Error",
        description: "Failed to move block",
        variant: "destructive",
      });
    }
  };

  const selectedBlockData = selectedBlock !== null ? blocks.find(b => b.id === selectedBlock) : null;

  // Generate live preview data whenever blocks change (like PDF Report Template Builder)
  // Use JSON.stringify to trigger on deep changes (settings updates)
  const previewBlocks = useMemo(() => {
    return [...blocks].sort((a, b) => a.orderIndex - b.orderIndex);
  }, [JSON.stringify(blocks)]);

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
                    updateBlockMutation.mutate({
                      blockId: selectedBlockData.id,
                      settings,
                    });
                  }}
                  onDelete={() => {
                    deleteBlockMutation.mutate(selectedBlockData.id);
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
                <PreviewPanel blocks={previewBlocks} />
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
                disabled={!selectedBlockType || createBlockMutation.isPending}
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
  block: Block; 
  onUpdate: (settings: any) => void; 
  onDelete: () => void;
}) {
  const [settings, setSettings] = useState(block.settings || {});
  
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
      <div className="space-y-2">
        <Label>Display Format</Label>
        <Select
          value={settings.displayFormat || "grouped"}
          onValueChange={(value) => onChange("displayFormat", value)}
        >
          <SelectTrigger data-testid="select-display-format">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="grouped">Grouped by Category</SelectItem>
            <SelectItem value="flat">Flat List</SelectItem>
            <SelectItem value="timeline">Timeline</SelectItem>
          </SelectContent>
        </Select>
      </div>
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

// Sample findings data for realistic preview
const SAMPLE_FINDINGS = [
  {
    id: "1",
    category: "Safety Equipment",
    description: "Missing safety signage at construction zone entrance. Warning signs are not visible from 50 meters away.",
    isPositive: false,
    severity: "high",
    photoUrl: "https://images.unsplash.com/photo-1581092918056-0c4c3acd3789?w=400",
    photoCaption: "Construction zone entrance without signage"
  },
  {
    id: "2",
    category: "Safety Equipment",
    description: "Proper PPE equipment available and being used by all workers. Hard hats, safety vests, and boots worn correctly.",
    isPositive: true,
    severity: "low",
    photoUrl: "https://images.unsplash.com/photo-1504307651254-35680f356dfd?w=400",
    photoCaption: "Workers wearing proper PPE"
  },
  {
    id: "3",
    category: "Site Cleanliness",
    description: "Loose materials and debris scattered across walkways creating tripping hazards.",
    isPositive: false,
    severity: "medium",
  },
  {
    id: "4",
    category: "Site Cleanliness",
    description: "Work area is well-organized with materials properly stored and labeled.",
    isPositive: true,
    severity: "low",
  },
];

// Preview Panel - Realistic combined preview like PDF Template Builder
function PreviewPanel({ blocks }: { blocks: Block[] }) {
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
  const titleSettings = sortedBlocks.find(b => b.type === "titleStyle")?.settings || {};
  const textBoxSettings = sortedBlocks.find(b => b.type === "textBoxStyle")?.settings || {};
  const photoSettings = sortedBlocks.find(b => b.type === "photoLayout")?.settings || {};
  const statsSettings = sortedBlocks.find(b => b.type === "statisticalSummary")?.settings || {};
  const categorySettings = sortedBlocks.find(b => b.type === "categoryLayout")?.settings || {};
  const signatureSettings = sortedBlocks.find(b => b.type === "signatureBlock")?.settings || {};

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

      {/* Findings by Category */}
      {Object.entries(findingsByCategory).map(([category, findings]) => (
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
                <span className="text-sm">{finding.description}</span>
                
                <div style={{ clear: "both" }} />
              </div>
            );
          })}
        </div>
      ))}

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
