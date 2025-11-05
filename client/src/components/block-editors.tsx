import { useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Separator } from "@/components/ui/separator";
import { validateVariables } from "@/lib/utils";
import { AlertCircle, ImageIcon, Bold, Italic, Underline, AlignLeft, AlignCenter, AlignRight, AlignJustify, IndentIncrease, List, Minus, ListOrdered } from "lucide-react";
import { AssetLibrary } from "@/components/asset-library";
import { useParams } from "wouter";
import { useRef } from "react";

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

interface BlockEditorProps {
  block: Block;
  onUpdate: (blockId: string, settings: any, content: any, alignment?: "left" | "center" | "right") => void;
  isPending: boolean;
  allowedVariables: string[];
}

// Variable Picker Component
function VariablePicker({ variables, onInsert }: { variables: string[]; onInsert?: (variable: string) => void }) {
  if (!variables || variables.length === 0) {
    return null;
  }

  const handleClick = (variable: string) => {
    const formatted = `{{${variable}}}`;
    navigator.clipboard.writeText(formatted);
    if (onInsert) {
      onInsert(formatted);
    }
  };

  return (
    <div className="p-3 bg-muted rounded-md">
      <Label className="text-xs font-semibold mb-2 block">Available Variables</Label>
      <div className="flex flex-wrap gap-1">
        {variables.map((variable) => (
          <Badge 
            key={variable} 
            variant="outline" 
            className="text-xs cursor-pointer hover-elevate active-elevate-2"
            onClick={() => handleClick(variable)}
            title="Click to copy to clipboard"
          >
            {"{{"}{variable}{"}}"}
          </Badge>
        ))}
      </div>
      <p className="text-xs text-muted-foreground mt-2">
        Click to copy to clipboard
      </p>
    </div>
  );
}

// Variable Validation Alert Component
function VariableValidationAlert({ invalidVariables }: { invalidVariables: string[] }) {
  if (!invalidVariables || invalidVariables.length === 0) {
    return null;
  }

  return (
    <div className="flex gap-2 p-3 bg-destructive/10 border border-destructive/20 rounded-md" data-testid="alert-invalid-variables">
      <AlertCircle className="h-4 w-4 text-destructive shrink-0 mt-0.5" />
      <div className="flex-1">
        <p className="text-sm font-semibold text-destructive">Invalid Variables Detected</p>
        <p className="text-xs text-destructive/80 mt-1">
          The following variables are not allowed: {invalidVariables.map(v => `{{${v}}}`).join(", ")}
        </p>
        <p className="text-xs text-destructive/70 mt-1">
          Please use only the allowed variables shown above.
        </p>
      </div>
    </div>
  );
}

// Rich Text Formatting Toolbar Component
function RichTextToolbar({ 
  textAreaRef, 
  onFormat 
}: { 
  textAreaRef: React.RefObject<HTMLTextAreaElement>; 
  onFormat: (value: string) => void;
}) {
  const wrapSelection = (tag: string) => {
    const textarea = textAreaRef.current;
    if (!textarea) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const selectedText = textarea.value.substring(start, end);
    
    if (selectedText) {
      const before = textarea.value.substring(0, start);
      const after = textarea.value.substring(end);
      const newValue = `${before}<${tag}>${selectedText}</${tag}>${after}`;
      onFormat(newValue);
      
      setTimeout(() => {
        textarea.focus();
        const newCursorPos = start + tag.length + 2 + selectedText.length;
        textarea.setSelectionRange(newCursorPos + tag.length + 3, newCursorPos + tag.length + 3);
      }, 0);
    }
  };
  
  const wrapSelectionWithMarker = (marker: string) => {
    const textarea = textAreaRef.current;
    if (!textarea) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const selectedText = textarea.value.substring(start, end);
    
    if (selectedText) {
      const before = textarea.value.substring(0, start);
      const after = textarea.value.substring(end);
      const newValue = `${before}[${marker}]${selectedText}[/${marker}]${after}`;
      onFormat(newValue);
      
      setTimeout(() => {
        textarea.focus();
        const newCursorPos = start + marker.length + 2 + selectedText.length;
        textarea.setSelectionRange(newCursorPos + marker.length + 3, newCursorPos + marker.length + 3);
      }, 0);
    }
  };

  const addLinePrefix = (prefix: string) => {
    const textarea = textAreaRef.current;
    if (!textarea) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const selectedText = textarea.value.substring(start, end);
    
    if (selectedText) {
      const before = textarea.value.substring(0, start);
      const after = textarea.value.substring(end);
      const newValue = `${before}${prefix}${selectedText}${after}`;
      onFormat(newValue);
      
      setTimeout(() => {
        textarea.focus();
        const newCursorPos = start + prefix.length + selectedText.length;
        textarea.setSelectionRange(newCursorPos, newCursorPos);
      }, 0);
    }
  };

  return (
    <div className="flex gap-1 p-2 bg-muted rounded-md border flex-wrap">
      <div className="flex gap-1">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => wrapSelection('b')}
          title="Bold"
          data-testid="button-format-bold"
        >
          <Bold className="h-4 w-4" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => wrapSelection('i')}
          title="Italic"
          data-testid="button-format-italic"
        >
          <Italic className="h-4 w-4" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => wrapSelection('u')}
          title="Underline"
          data-testid="button-format-underline"
        >
          <Underline className="h-4 w-4" />
        </Button>
      </div>
      <Separator orientation="vertical" className="h-6 my-auto" />
      <div className="flex gap-1">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => wrapSelectionWithMarker('INDENT')}
          title="Indent Level 1 (1rem)"
          data-testid="button-format-indent"
        >
          <IndentIncrease className="h-4 w-4" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => wrapSelectionWithMarker('INDENT2')}
          title="Indent Level 2 (2rem)"
          data-testid="button-format-indent2"
        >
          <IndentIncrease className="h-4 w-4" />
          <IndentIncrease className="h-4 w-4 -ml-2" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => wrapSelectionWithMarker('INDENT3')}
          title="Indent Level 3 (3rem)"
          data-testid="button-format-indent3"
        >
          <IndentIncrease className="h-4 w-4" />
          <IndentIncrease className="h-4 w-4 -ml-2" />
          <IndentIncrease className="h-4 w-4 -ml-2" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => addLinePrefix('• ')}
          title="Add bullet point"
          data-testid="button-format-bullet"
        >
          <List className="h-4 w-4" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => addLinePrefix('– ')}
          title="Add dash"
          data-testid="button-format-dash"
        >
          <Minus className="h-4 w-4" />
        </Button>
      </div>
      <Separator orientation="vertical" className="h-6 my-auto" />
      <div className="flex gap-1">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => wrapSelectionWithMarker('HANGING')}
          title="Hanging indent (for numbered lists)"
          data-testid="button-format-hanging"
        >
          <ListOrdered className="h-4 w-4" />
        </Button>
      </div>
      <Separator orientation="vertical" className="h-6 my-auto" />
      <div className="text-xs text-muted-foreground flex items-center px-2">
        Select text, then click formatting buttons
      </div>
    </div>
  );
}

// Block Alignment Control Component
function BlockAlignmentControl({ 
  block, 
  onUpdate, 
  isPending 
}: { 
  block: Block; 
  onUpdate: (blockId: string, settings: any, content: any, alignment?: "left" | "center" | "right") => void;
  isPending: boolean;
}) {
  const handleAlignmentChange = (newAlignment: "left" | "center" | "right") => {
    onUpdate(block.id, block.settings, block.content, newAlignment);
  };

  return (
    <div className="space-y-2">
      <Label>Block Alignment</Label>
      <Select 
        value={block.alignment || "left"} 
        onValueChange={handleAlignmentChange}
        disabled={isPending}
      >
        <SelectTrigger data-testid="select-block-alignment">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="left">Left</SelectItem>
          <SelectItem value="center">Center</SelectItem>
          <SelectItem value="right">Right</SelectItem>
        </SelectContent>
      </Select>
      <p className="text-xs text-muted-foreground">
        Controls horizontal positioning within the zone
      </p>
    </div>
  );
}

// Logo Block Editor
const logoSettingsSchema = z.object({
  size: z.enum(["small", "medium", "large"]).default("medium"),
  alignment: z.enum(["left", "center", "right"]).default("left"),
  altText: z.string().optional(),
});

const logoContentSchema = z.object({
  assetId: z.string().optional(),
  url: z.string().optional(),
});

export function LogoBlockEditor({ block, onUpdate, isPending }: BlockEditorProps) {
  const { id: templateId } = useParams<{ id: string }>();
  const [assetLibraryOpen, setAssetLibraryOpen] = useState(false);
  const [selectedImageUrl, setSelectedImageUrl] = useState<string | null>(
    block.content?.logoUrl || null
  );

  const form = useForm({
    resolver: zodResolver(logoSettingsSchema),
    defaultValues: {
      size: block.settings?.size || "medium",
      alignment: block.settings?.alignment || "left",
      altText: block.settings?.altText || "",
    },
  });

  const handleSelectAsset = (asset: any) => {
    setSelectedImageUrl(asset.url);
    onUpdate(block.id, block.settings || {}, { logoUrl: asset.url });
    setAssetLibraryOpen(false);
  };

  const onSubmit = (data: z.infer<typeof logoSettingsSchema>) => {
    onUpdate(block.id, data, { logoUrl: selectedImageUrl || "" });
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        {/* Image Selection */}
        <div className="space-y-2">
          <Label>Logo Image</Label>
          {selectedImageUrl ? (
            <div className="border rounded-md p-4 bg-muted/30">
              <img 
                src={selectedImageUrl} 
                alt="Selected logo" 
                className="max-h-32 mx-auto mb-3 object-contain"
              />
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="flex-1"
                  onClick={() => setAssetLibraryOpen(true)}
                  data-testid="button-change-logo"
                >
                  Change Image
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setSelectedImageUrl(null);
                    onUpdate(block.id, block.settings || {}, { logoUrl: "" });
                  }}
                  data-testid="button-remove-logo"
                >
                  Remove
                </Button>
              </div>
            </div>
          ) : (
            <Button
              type="button"
              variant="outline"
              className="w-full"
              onClick={() => setAssetLibraryOpen(true)}
              data-testid="button-browse-logo"
            >
              <ImageIcon className="h-4 w-4 mr-2" />
              Browse Images
            </Button>
          )}
        </div>
        
        <Separator />
        <FormField
          control={form.control}
          name="size"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Size</FormLabel>
              <Select onValueChange={field.onChange} defaultValue={field.value}>
                <FormControl>
                  <SelectTrigger data-testid="select-logo-size">
                    <SelectValue placeholder="Select size" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  <SelectItem value="small">Small</SelectItem>
                  <SelectItem value="medium">Medium</SelectItem>
                  <SelectItem value="large">Large</SelectItem>
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="alignment"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Alignment</FormLabel>
              <Select onValueChange={field.onChange} defaultValue={field.value}>
                <FormControl>
                  <SelectTrigger data-testid="select-logo-alignment">
                    <SelectValue placeholder="Select alignment" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  <SelectItem value="left">Left</SelectItem>
                  <SelectItem value="center">Center</SelectItem>
                  <SelectItem value="right">Right</SelectItem>
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="altText"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Alt Text</FormLabel>
              <FormControl>
                <Input {...field} placeholder="Logo description" data-testid="input-logo-alttext" />
              </FormControl>
              <FormDescription>Accessible description for the logo</FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />

        <Separator />

        <BlockAlignmentControl block={block} onUpdate={onUpdate} isPending={isPending} />

        <Button type="submit" disabled={isPending} data-testid="button-save-logo">
          Save Changes
        </Button>
      </form>

      {/* Asset Library Dialog */}
      {templateId && (
        <AssetLibrary
          templateId={templateId}
          onSelectAsset={handleSelectAsset}
          open={assetLibraryOpen}
          onOpenChange={setAssetLibraryOpen}
        />
      )}
    </Form>
  );
}

// Text Block Editor
const textSettingsSchema = z.object({
  fontSize: z.enum(["small", "medium", "large"]).default("medium"),
  alignment: z.enum(["left", "center", "right", "justify"]).default("left"),
  fontWeight: z.enum(["normal", "bold"]).default("normal"),
  fullWidth: z.boolean().default(false),
  pageBreakAfter: z.boolean().default(false),
  showBorder: z.boolean().default(false),
  indentation: z.enum(["none", "small", "medium", "large"]).default("none"),
  listStyle: z.enum(["none", "bullet", "dash"]).default("none"),
});

const textContentSchema = z.object({
  text: z.string().min(1, "Text content is required"),
});

export function TextBlockEditor({ block, onUpdate, isPending, allowedVariables }: BlockEditorProps) {
  const textAreaRef = useRef<HTMLTextAreaElement>(null);
  
  const form = useForm({
    resolver: zodResolver(textSettingsSchema.merge(textContentSchema)),
    defaultValues: {
      fontSize: block.settings?.fontSize || "medium",
      alignment: block.settings?.alignment || "left",
      fontWeight: block.settings?.fontWeight || "normal",
      fullWidth: block.settings?.fullWidth || false,
      pageBreakAfter: block.settings?.pageBreakAfter || false,
      showBorder: block.settings?.showBorder || false,
      indentation: block.settings?.indentation || "none",
      listStyle: block.settings?.listStyle || "none",
      text: block.content?.text || "",
    },
  });

  const textValue = form.watch("text");
  const validation = validateVariables(textValue || "", allowedVariables);

  const onSubmit = (data: z.infer<typeof textSettingsSchema & typeof textContentSchema>) => {
    if (!validation.isValid) {
      return;
    }
    const { text, ...settings } = data;
    onUpdate(block.id, settings, { text });
  };

  const handleFormat = (newValue: string) => {
    form.setValue("text", newValue);
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        <VariablePicker variables={allowedVariables} />
        
        <FormField
          control={form.control}
          name="text"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Content</FormLabel>
              <RichTextToolbar textAreaRef={textAreaRef} onFormat={handleFormat} />
              <FormControl>
                <Textarea
                  {...field}
                  ref={textAreaRef}
                  placeholder="Enter text content (use {{variableName}} for dynamic values)"
                  rows={8}
                  data-testid="textarea-text-content"
                />
              </FormControl>
              <FormDescription className="space-y-1">
                <div className="font-semibold">How to use:</div>
                <ul className="list-disc list-inside space-y-0.5 text-xs">
                  <li><strong>Rich Text Formatting:</strong> Select text and click Bold/Italic/Underline buttons above</li>
                  <li><strong>Variables:</strong> Type {"{{"}variable.name{"}}"}  or click variable badges to copy</li>
                  <li><strong>Custom Fields:</strong> Use {"{{"}project.FIELDNAME{"}}"}  for any custom field added to your projects (e.g., {"{{"}project.EXPERT{"}}"})</li>
                </ul>
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />

        <VariableValidationAlert invalidVariables={validation.invalidVariables} />

        <Separator />

        <FormField
          control={form.control}
          name="fontSize"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Font Size</FormLabel>
              <Select onValueChange={field.onChange} defaultValue={field.value}>
                <FormControl>
                  <SelectTrigger data-testid="select-text-fontsize">
                    <SelectValue />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  <SelectItem value="small">Small</SelectItem>
                  <SelectItem value="medium">Medium</SelectItem>
                  <SelectItem value="large">Large</SelectItem>
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="alignment"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Alignment</FormLabel>
              <Select onValueChange={field.onChange} defaultValue={field.value}>
                <FormControl>
                  <SelectTrigger data-testid="select-text-alignment">
                    <SelectValue />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  <SelectItem value="left">Left</SelectItem>
                  <SelectItem value="center">Center</SelectItem>
                  <SelectItem value="right">Right</SelectItem>
                  <SelectItem value="justify">Justify</SelectItem>
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="fontWeight"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Font Weight</FormLabel>
              <Select onValueChange={field.onChange} defaultValue={field.value}>
                <FormControl>
                  <SelectTrigger data-testid="select-text-fontweight">
                    <SelectValue />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  <SelectItem value="normal">Normal</SelectItem>
                  <SelectItem value="bold">Bold</SelectItem>
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="fullWidth"
          render={({ field }) => (
            <FormItem className="flex items-center gap-2">
              <FormControl>
                <Checkbox
                  checked={field.value}
                  onCheckedChange={field.onChange}
                  data-testid="checkbox-text-fullwidth"
                />
              </FormControl>
              <div className="space-y-1 leading-none">
                <FormLabel className="!mt-0">Full Width</FormLabel>
                <FormDescription className="text-xs">
                  Make this text block span the complete width of the page
                </FormDescription>
              </div>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="pageBreakAfter"
          render={({ field }) => (
            <FormItem className="flex items-center gap-2">
              <FormControl>
                <Checkbox
                  checked={field.value}
                  onCheckedChange={field.onChange}
                  data-testid="checkbox-text-pagebreak"
                />
              </FormControl>
              <div className="space-y-1 leading-none">
                <FormLabel className="!mt-0">Page Break After</FormLabel>
                <FormDescription className="text-xs">
                  Start a new page after this text block in PDF reports
                </FormDescription>
              </div>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="showBorder"
          render={({ field }) => (
            <FormItem className="flex items-center gap-2">
              <FormControl>
                <Checkbox
                  checked={field.value}
                  onCheckedChange={field.onChange}
                  data-testid="checkbox-text-showborder"
                />
              </FormControl>
              <div className="space-y-1 leading-none">
                <FormLabel className="!mt-0">Show Border</FormLabel>
                <FormDescription className="text-xs">
                  Add a border around this text block
                </FormDescription>
              </div>
              <FormMessage />
            </FormItem>
          )}
        />

        <Separator />

        <BlockAlignmentControl block={block} onUpdate={onUpdate} isPending={isPending} />

        <Button 
          type="submit" 
          disabled={isPending || !validation.isValid} 
          data-testid="button-save-text"
        >
          Save Changes
        </Button>
      </form>
    </Form>
  );
}

// Report Header Block Editor
const reportHeaderContentSchema = z.object({
  title: z.string().min(1, "Title is required"),
  subtitle: z.string().optional(),
  showDate: z.boolean().default(true),
  showReportNumber: z.boolean().default(true),
});

export function ReportHeaderBlockEditor({ block, onUpdate, isPending, allowedVariables }: BlockEditorProps) {
  const form = useForm({
    resolver: zodResolver(reportHeaderContentSchema),
    defaultValues: {
      title: block.content?.title || "",
      subtitle: block.content?.subtitle || "",
      showDate: block.content?.showDate ?? true,
      showReportNumber: block.content?.showReportNumber ?? true,
    },
  });

  const titleValue = form.watch("title");
  const subtitleValue = form.watch("subtitle");
  
  const titleValidation = validateVariables(titleValue || "", allowedVariables);
  const subtitleValidation = validateVariables(subtitleValue || "", allowedVariables);
  
  const allInvalidVariables = [
    ...titleValidation.invalidVariables,
    ...subtitleValidation.invalidVariables
  ];
  const hasInvalidVariables = allInvalidVariables.length > 0;

  const onSubmit = (data: z.infer<typeof reportHeaderContentSchema>) => {
    if (hasInvalidVariables) {
      return;
    }
    onUpdate(block.id, block.settings || {}, data);
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        <VariablePicker variables={allowedVariables} />

        <FormField
          control={form.control}
          name="title"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Report Title</FormLabel>
              <FormControl>
                <Input {...field} placeholder="e.g., Safety Inspection Report" data-testid="input-header-title" />
              </FormControl>
              <FormDescription>
                Use variables from the list above for dynamic content
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="subtitle"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Subtitle (Optional)</FormLabel>
              <FormControl>
                <Input {...field} placeholder="e.g., {{address}}" data-testid="input-header-subtitle" />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <VariableValidationAlert invalidVariables={allInvalidVariables} />

        <div className="space-y-3">
          <FormField
            control={form.control}
            name="showDate"
            render={({ field }) => (
              <FormItem className="flex items-center gap-2">
                <FormControl>
                  <Checkbox
                    checked={field.value}
                    onCheckedChange={field.onChange}
                    data-testid="checkbox-header-showdate"
                  />
                </FormControl>
                <FormLabel className="!mt-0">Show Date</FormLabel>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="showReportNumber"
            render={({ field }) => (
              <FormItem className="flex items-center gap-2">
                <FormControl>
                  <Checkbox
                    checked={field.value}
                    onCheckedChange={field.onChange}
                    data-testid="checkbox-header-shownumber"
                  />
                </FormControl>
                <FormLabel className="!mt-0">Show Report Number</FormLabel>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <Separator />

        <BlockAlignmentControl block={block} onUpdate={onUpdate} isPending={isPending} />

        <Button 
          type="submit" 
          disabled={isPending || hasInvalidVariables} 
          data-testid="button-save-header"
        >
          Save Changes
        </Button>
      </form>
    </Form>
  );
}

// Company Info Block Editor
const companyInfoContentSchema = z.object({
  companyName: z.string().optional(),
  address: z.string().optional(),
  phone: z.string().optional(),
  email: z.string().optional(),
  website: z.string().optional(),
});

export function CompanyInfoBlockEditor({ block, onUpdate, isPending, allowedVariables }: BlockEditorProps) {
  const form = useForm({
    resolver: zodResolver(companyInfoContentSchema),
    defaultValues: {
      companyName: block.content?.companyName || "",
      address: block.content?.address || "",
      phone: block.content?.phone || "",
      email: block.content?.email || "",
      website: block.content?.website || "",
    },
  });

  const companyNameValue = form.watch("companyName");
  const addressValue = form.watch("address");
  const phoneValue = form.watch("phone");
  const emailValue = form.watch("email");
  const websiteValue = form.watch("website");
  
  const allFieldsText = [companyNameValue, addressValue, phoneValue, emailValue, websiteValue]
    .filter(Boolean)
    .join(" ");
  const validation = validateVariables(allFieldsText, allowedVariables);

  const onSubmit = (data: z.infer<typeof companyInfoContentSchema>) => {
    if (!validation.isValid) {
      return;
    }
    onUpdate(block.id, block.settings || {}, data);
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        <VariablePicker variables={allowedVariables} />
        
        <p className="text-sm text-muted-foreground">
          Enter company details or use variables from the list above for dynamic content
        </p>

        <FormField
          control={form.control}
          name="companyName"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Company Name</FormLabel>
              <FormControl>
                <Input {...field} placeholder="SafetyPro Inc." data-testid="input-company-name" />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="address"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Address</FormLabel>
              <FormControl>
                <Textarea {...field} placeholder="123 Safety Street" rows={2} data-testid="textarea-company-address" />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="phone"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Phone</FormLabel>
              <FormControl>
                <Input {...field} placeholder="+1 234 567 8900" data-testid="input-company-phone" />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="email"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Email</FormLabel>
              <FormControl>
                <Input {...field} type="email" placeholder="contact@safetypro.com" data-testid="input-company-email" />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="website"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Website</FormLabel>
              <FormControl>
                <Input {...field} placeholder="www.safetypro.com" data-testid="input-company-website" />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <VariableValidationAlert invalidVariables={validation.invalidVariables} />

        <Separator />

        <BlockAlignmentControl block={block} onUpdate={onUpdate} isPending={isPending} />

        <Button 
          type="submit" 
          disabled={isPending || !validation.isValid} 
          data-testid="button-save-company"
        >
          Save Changes
        </Button>
      </form>
    </Form>
  );
}

// Site Image Block Editor
const siteImageSettingsSchema = z.object({
  size: z.enum(["small", "medium", "large", "full"]).default("medium"),
  caption: z.string().optional(),
  showBorder: z.boolean().default(false),
  pageBreakAfter: z.boolean().default(false),
});

export function SiteImageBlockEditor({ block, onUpdate, isPending }: BlockEditorProps) {
  const { id: templateId } = useParams<{ id: string }>();
  const [assetLibraryOpen, setAssetLibraryOpen] = useState(false);
  const [selectedImageUrl, setSelectedImageUrl] = useState<string | null>(
    block.content?.imageUrl || null
  );

  const form = useForm({
    resolver: zodResolver(siteImageSettingsSchema),
    defaultValues: {
      size: block.settings?.size || "medium",
      caption: block.settings?.caption || "",
      showBorder: block.settings?.showBorder ?? false,
      pageBreakAfter: block.settings?.pageBreakAfter ?? false,
    },
  });

  const handleSelectAsset = (asset: any) => {
    setSelectedImageUrl(asset.url);
    onUpdate(block.id, block.settings || {}, { imageUrl: asset.url });
    setAssetLibraryOpen(false);
  };

  const onSubmit = (data: z.infer<typeof siteImageSettingsSchema>) => {
    onUpdate(block.id, data, { imageUrl: selectedImageUrl || "" });
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        {/* Image Selection */}
        <div className="space-y-2">
          <Label>Site Image</Label>
          {selectedImageUrl ? (
            <div className="border rounded-md p-4 bg-muted/30">
              <img 
                src={selectedImageUrl} 
                alt="Selected site image" 
                className="max-h-48 w-full object-cover rounded mb-3"
              />
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="flex-1"
                  onClick={() => setAssetLibraryOpen(true)}
                  data-testid="button-change-siteimage"
                >
                  Change Image
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setSelectedImageUrl(null);
                    onUpdate(block.id, block.settings || {}, { imageUrl: "" });
                  }}
                  data-testid="button-remove-siteimage"
                >
                  Remove
                </Button>
              </div>
            </div>
          ) : (
            <Button
              type="button"
              variant="outline"
              className="w-full"
              onClick={() => setAssetLibraryOpen(true)}
              data-testid="button-browse-siteimage"
            >
              <ImageIcon className="h-4 w-4 mr-2" />
              Browse Images
            </Button>
          )}
        </div>

        <Separator />

        <FormField
          control={form.control}
          name="size"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Image Size</FormLabel>
              <Select onValueChange={field.onChange} defaultValue={field.value}>
                <FormControl>
                  <SelectTrigger data-testid="select-siteimage-size">
                    <SelectValue />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  <SelectItem value="small">Small</SelectItem>
                  <SelectItem value="medium">Medium</SelectItem>
                  <SelectItem value="large">Large</SelectItem>
                  <SelectItem value="full">Full Width</SelectItem>
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="caption"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Caption Template</FormLabel>
              <FormControl>
                <Input {...field} placeholder="Photo taken at {{address}}" data-testid="input-siteimage-caption" />
              </FormControl>
              <FormDescription>Optional caption with variable support</FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="showBorder"
          render={({ field }) => (
            <FormItem className="flex items-center justify-between rounded-md border p-3">
              <div className="space-y-0.5">
                <FormLabel>Show Border</FormLabel>
                <FormDescription>Add a border around the image</FormDescription>
              </div>
              <FormControl>
                <Switch
                  checked={field.value}
                  onCheckedChange={field.onChange}
                  data-testid="switch-siteimage-border"
                />
              </FormControl>
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="pageBreakAfter"
          render={({ field }) => (
            <FormItem className="flex items-center gap-2">
              <FormControl>
                <Checkbox
                  checked={field.value}
                  onCheckedChange={field.onChange}
                  data-testid="checkbox-siteimage-pagebreak"
                />
              </FormControl>
              <div className="space-y-1 leading-none">
                <FormLabel className="!mt-0">Page Break After</FormLabel>
                <FormDescription className="text-xs">
                  Start a new page after this image in PDF reports
                </FormDescription>
              </div>
              <FormMessage />
            </FormItem>
          )}
        />

        <Separator />

        <BlockAlignmentControl block={block} onUpdate={onUpdate} isPending={isPending} />

        <Button type="submit" disabled={isPending} data-testid="button-save-siteimage">
          Save Changes
        </Button>
      </form>

      {/* Asset Library Dialog */}
      {templateId && (
        <AssetLibrary
          templateId={templateId}
          onSelectAsset={handleSelectAsset}
          open={assetLibraryOpen}
          onOpenChange={setAssetLibraryOpen}
        />
      )}
    </Form>
  );
}

// Contacts Block Editor
const contactsSettingsSchema = z.object({
  displayFormat: z.enum(["table", "list", "cards"]).default("table"),
  layout: z.enum(["default", "compact"]).default("default"),
  showName: z.boolean().default(true),
  showEmail: z.boolean().default(true),
  showPhone: z.boolean().default(true),
  showRole: z.boolean().default(true),
});

export function ContactsBlockEditor({ block, onUpdate, isPending, allowedVariables }: BlockEditorProps) {
  const form = useForm({
    resolver: zodResolver(contactsSettingsSchema),
    defaultValues: {
      displayFormat: block.settings?.displayFormat || "table",
      layout: block.settings?.layout || "default",
      showName: block.settings?.showName ?? true,
      showEmail: block.settings?.showEmail ?? true,
      showPhone: block.settings?.showPhone ?? true,
      showRole: block.settings?.showRole ?? true,
    },
  });

  const onSubmit = (data: z.infer<typeof contactsSettingsSchema>) => {
    onUpdate(block.id, data, block.content || {});
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        <p className="text-sm text-muted-foreground">
          Contact list will display all contacts associated with the project
        </p>

        <FormField
          control={form.control}
          name="displayFormat"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Display Format</FormLabel>
              <Select onValueChange={field.onChange} defaultValue={field.value}>
                <FormControl>
                  <SelectTrigger data-testid="select-contacts-format">
                    <SelectValue />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  <SelectItem value="table">Table</SelectItem>
                  <SelectItem value="list">List</SelectItem>
                  <SelectItem value="cards">Cards</SelectItem>
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="layout"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Layout</FormLabel>
              <Select onValueChange={field.onChange} defaultValue={field.value}>
                <FormControl>
                  <SelectTrigger data-testid="select-contacts-layout">
                    <SelectValue />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  <SelectItem value="default">Default (stacked)</SelectItem>
                  <SelectItem value="compact">Compact (horizontal)</SelectItem>
                </SelectContent>
              </Select>
              <FormDescription>Compact layout displays role, email, and phone on the same line</FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />

        <div className="space-y-3">
          <Label>Fields to Display</Label>
          <FormField
            control={form.control}
            name="showName"
            render={({ field }) => (
              <FormItem className="flex items-center gap-2">
                <FormControl>
                  <Checkbox
                    checked={field.value}
                    onCheckedChange={field.onChange}
                    data-testid="checkbox-contacts-showname"
                  />
                </FormControl>
                <FormLabel className="!mt-0">Show Name</FormLabel>
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="showRole"
            render={({ field }) => (
              <FormItem className="flex items-center gap-2">
                <FormControl>
                  <Checkbox
                    checked={field.value}
                    onCheckedChange={field.onChange}
                    data-testid="checkbox-contacts-showrole"
                  />
                </FormControl>
                <FormLabel className="!mt-0">Show Role</FormLabel>
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="showEmail"
            render={({ field }) => (
              <FormItem className="flex items-center gap-2">
                <FormControl>
                  <Checkbox
                    checked={field.value}
                    onCheckedChange={field.onChange}
                    data-testid="checkbox-contacts-showemail"
                  />
                </FormControl>
                <FormLabel className="!mt-0">Show Email</FormLabel>
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="showPhone"
            render={({ field }) => (
              <FormItem className="flex items-center gap-2">
                <FormControl>
                  <Checkbox
                    checked={field.value}
                    onCheckedChange={field.onChange}
                    data-testid="checkbox-contacts-showphone"
                  />
                </FormControl>
                <FormLabel className="!mt-0">Show Phone</FormLabel>
              </FormItem>
            )}
          />
        </div>

        <Separator />

        <BlockAlignmentControl block={block} onUpdate={onUpdate} isPending={isPending} />

        <Button type="submit" disabled={isPending} data-testid="button-save-contacts">
          Save Changes
        </Button>
      </form>
    </Form>
  );
}

// Report Data Block Editor
const reportDataSettingsSchema = z.object({
  dataType: z.enum(["scores", "responses", "summary", "all"]).default("all"),
  includePhotos: z.boolean().default(true),
  showIntroText: z.boolean().default(true),
  displayFormat: z.enum(["table", "sections", "detailed", "categoryLayout"]).default("sections"),
  categoryFilter: z.string().optional(),
  categoryDisplayMode: z.enum(["auto", "custom"]).default("auto"),
  customCategoryOrder: z.array(z.string()).optional(),
});

export function ReportDataBlockEditor({ block, onUpdate, isPending, allowedVariables }: BlockEditorProps) {
  const [categories, setCategories] = useState<string[]>([]);

  const form = useForm({
    resolver: zodResolver(reportDataSettingsSchema),
    defaultValues: {
      dataType: block.settings?.dataType || "all",
      includePhotos: block.settings?.includePhotos ?? true,
      showIntroText: block.settings?.showIntroText ?? true,
      displayFormat: block.settings?.displayFormat || "sections",
      categoryFilter: block.settings?.categoryFilter || "__all__",
      categoryDisplayMode: block.settings?.categoryDisplayMode || "auto",
      customCategoryOrder: block.settings?.customCategoryOrder || [],
    },
  });

  // Fetch categories
  useEffect(() => {
    fetch('/api/surveys-v2/categories')
      .then(res => res.json())
      .then(data => setCategories(data))
      .catch(err => console.error('Failed to fetch categories:', err));
  }, []);

  const onSubmit = (data: z.infer<typeof reportDataSettingsSchema>) => {
    onUpdate(block.id, data, block.content || {});
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        <p className="text-sm text-muted-foreground">
          Configure how survey results and data are displayed in the report
        </p>

        <FormField
          control={form.control}
          name="dataType"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Data to Include</FormLabel>
              <Select onValueChange={field.onChange} defaultValue={field.value}>
                <FormControl>
                  <SelectTrigger data-testid="select-reportdata-datatype">
                    <SelectValue />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  <SelectItem value="scores">Scores Only</SelectItem>
                  <SelectItem value="responses">Responses Only</SelectItem>
                  <SelectItem value="summary">Summary</SelectItem>
                  <SelectItem value="all">All Data</SelectItem>
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="displayFormat"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Display Format</FormLabel>
              <Select onValueChange={field.onChange} defaultValue={field.value}>
                <FormControl>
                  <SelectTrigger data-testid="select-reportdata-format">
                    <SelectValue />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  <SelectItem value="table">Table View</SelectItem>
                  <SelectItem value="sections">Sections</SelectItem>
                  <SelectItem value="detailed">Detailed</SelectItem>
                  <SelectItem value="categoryLayout">Category Layout (with colored backgrounds)</SelectItem>
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="categoryFilter"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Filter by Category (Optional)</FormLabel>
              <Select onValueChange={field.onChange} defaultValue={field.value}>
                <FormControl>
                  <SelectTrigger data-testid="select-category-filter">
                    <SelectValue placeholder="Show all categories" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  <SelectItem value="__all__">All Categories</SelectItem>
                  {categories.map(cat => (
                    <SelectItem key={cat} value={cat}>{cat}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FormDescription>
                Leave empty to show all findings, or select a specific category
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="categoryDisplayMode"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Category Ordering Mode</FormLabel>
              <Select onValueChange={field.onChange} defaultValue={field.value}>
                <FormControl>
                  <SelectTrigger data-testid="select-category-display-mode">
                    <SelectValue placeholder="Choose ordering mode" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  <SelectItem value="auto">Auto (Use client scoring weights)</SelectItem>
                  <SelectItem value="custom">Custom (Manual category ordering)</SelectItem>
                </SelectContent>
              </Select>
              <FormDescription>
                Auto mode orders categories by client scoring configuration. Custom mode lets you manually order and add categories.
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="includePhotos"
          render={({ field }) => (
            <FormItem className="flex items-center gap-2">
              <FormControl>
                <Checkbox
                  checked={field.value}
                  onCheckedChange={field.onChange}
                  data-testid="checkbox-reportdata-photos"
                />
              </FormControl>
              <FormLabel className="!mt-0">Include Photos from Survey</FormLabel>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="showIntroText"
          render={({ field }) => (
            <FormItem className="flex items-center gap-2">
              <FormControl>
                <Checkbox
                  checked={field.value}
                  onCheckedChange={field.onChange}
                  data-testid="checkbox-reportdata-introtext"
                />
              </FormControl>
              <FormLabel className="!mt-0">Show AI Introduction Text</FormLabel>
              <FormMessage />
            </FormItem>
          )}
        />

        <Separator />

        <BlockAlignmentControl block={block} onUpdate={onUpdate} isPending={isPending} />

        <Button type="submit" disabled={isPending} data-testid="button-save-reportdata">
          Save Changes
        </Button>
      </form>
    </Form>
  );
}

// Title Block Editor
const titleBlockSettingsSchema = z.object({
  text: z.string().min(1, "Title text is required"),
  backgroundColor: z.string().default("#1E40AF"),
  textColor: z.string().default("#FFFFFF"),
  fontSize: z.enum(["small", "medium", "large"]).default("medium"),
  padding: z.enum(["small", "medium", "large"]).default("medium"),
  textAlignment: z.enum(["left", "center", "right"]).default("left"),
});

export function TitleBlockEditor({ block, onUpdate, isPending, allowedVariables }: BlockEditorProps) {
  const form = useForm({
    resolver: zodResolver(titleBlockSettingsSchema),
    defaultValues: {
      text: block.settings?.text || block.content?.text || "",
      backgroundColor: block.settings?.backgroundColor || "#1E40AF",
      textColor: block.settings?.textColor || "#FFFFFF",
      fontSize: block.settings?.fontSize || "medium",
      padding: block.settings?.padding || "medium",
      textAlignment: block.settings?.textAlignment || "left",
    },
  });

  const watchBackgroundColor = form.watch("backgroundColor");
  const watchTextColor = form.watch("textColor");
  const watchFontSize = form.watch("fontSize");
  const watchPadding = form.watch("padding");
  const watchText = form.watch("text");

  // Validation for UI display (updates reactively)
  const validation = validateVariables(watchText || "", allowedVariables);

  function onSubmit(values: z.infer<typeof titleBlockSettingsSchema>) {
    // Re-validate with latest form values at submission time
    const submitValidation = validateVariables(values.text || "", allowedVariables);
    if (!submitValidation.isValid) {
      return;
    }
    onUpdate(block.id, values, { text: values.text });
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        <FormField
          control={form.control}
          name="text"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Title Text</FormLabel>
              <FormControl>
                <Input {...field} placeholder="Section Title or {{variableName}}" data-testid="input-titleblock-text" />
              </FormControl>
              <FormDescription>The title text to display. Use variables like {"{{"} variableName {"}}"} for dynamic content.</FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />

        {allowedVariables && allowedVariables.length > 0 && (
          <VariablePicker variables={allowedVariables} />
        )}

        <VariableValidationAlert invalidVariables={validation.invalidVariables} />

        <Separator />

        <FormField
          control={form.control}
          name="fontSize"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Text Size</FormLabel>
              <Select onValueChange={field.onChange} value={field.value}>
                <FormControl>
                  <SelectTrigger data-testid="select-titleblock-fontsize">
                    <SelectValue placeholder="Select size" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  <SelectItem value="small">Small (18px)</SelectItem>
                  <SelectItem value="medium">Medium (24px)</SelectItem>
                  <SelectItem value="large">Large (32px)</SelectItem>
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="padding"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Padding</FormLabel>
              <Select onValueChange={field.onChange} value={field.value}>
                <FormControl>
                  <SelectTrigger data-testid="select-titleblock-padding">
                    <SelectValue placeholder="Select padding" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  <SelectItem value="small">Small</SelectItem>
                  <SelectItem value="medium">Medium</SelectItem>
                  <SelectItem value="large">Large</SelectItem>
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="textAlignment"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Text Alignment</FormLabel>
              <Select onValueChange={field.onChange} value={field.value}>
                <FormControl>
                  <SelectTrigger data-testid="select-titleblock-textalignment">
                    <SelectValue placeholder="Select alignment" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  <SelectItem value="left">Left</SelectItem>
                  <SelectItem value="center">Center</SelectItem>
                  <SelectItem value="right">Right</SelectItem>
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />

        <Separator />

        <FormField
          control={form.control}
          name="backgroundColor"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Background Color</FormLabel>
              <div className="flex items-center gap-2">
                <FormControl>
                  <Input 
                    {...field} 
                    type="color" 
                    className="w-20 h-10 p-1 cursor-pointer" 
                    data-testid="input-titleblock-bgcolor"
                  />
                </FormControl>
                <Input 
                  {...field} 
                  type="text" 
                  placeholder="#1E40AF" 
                  className="flex-1"
                  data-testid="input-titleblock-bgcolor-text"
                />
              </div>
              <FormDescription>Background color for the title block</FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="textColor"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Text Color</FormLabel>
              <div className="flex items-center gap-2">
                <FormControl>
                  <Input 
                    {...field} 
                    type="color" 
                    className="w-20 h-10 p-1 cursor-pointer" 
                    data-testid="input-titleblock-textcolor"
                  />
                </FormControl>
                <Input 
                  {...field} 
                  type="text" 
                  placeholder="#FFFFFF" 
                  className="flex-1"
                  data-testid="input-titleblock-textcolor-text"
                />
              </div>
              <FormDescription>Text color for the title</FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />

        <Separator />

        <div className="p-4 border rounded-md">
          <Label className="text-sm font-semibold mb-2 block">Preview</Label>
          <div 
            style={{
              backgroundColor: watchBackgroundColor,
              color: watchTextColor,
              fontSize: watchFontSize === "large" ? "32px" : watchFontSize === "medium" ? "24px" : "18px",
              padding: watchPadding === "large" ? "24px" : watchPadding === "medium" ? "16px" : "12px",
              fontWeight: "bold",
            }}
          >
            {watchText || "Section Title"}
          </div>
        </div>

        <Separator />

        <BlockAlignmentControl block={block} onUpdate={onUpdate} isPending={isPending} />

        <Button type="submit" disabled={isPending} data-testid="button-save-titleblock">
          Save Changes
        </Button>
      </form>
    </Form>
  );
}

// Main Block Editor Component
interface BlockEditorWrapperProps {
  block: Block | null;
  onUpdate: (blockId: string, settings: any, content: any, alignment?: "left" | "center" | "right") => void;
  isPending: boolean;
  allowedVariables: string[];
}

export function BlockEditorWrapper({ block, onUpdate, isPending, allowedVariables }: BlockEditorWrapperProps) {
  if (!block) {
    return (
      <div className="text-center py-12 text-muted-foreground">
        <p>Select a block to edit its properties</p>
      </div>
    );
  }

  const editorProps = {
    block,
    onUpdate,
    isPending,
    allowedVariables,
  };

  switch (block.type) {
    case "logo":
      return <LogoBlockEditor {...editorProps} />;
    case "text":
      return <TextBlockEditor {...editorProps} />;
    case "reportHeader":
      return <ReportHeaderBlockEditor {...editorProps} />;
    case "companyInfo":
      return <CompanyInfoBlockEditor {...editorProps} />;
    case "titleBlock":
      return <TitleBlockEditor {...editorProps} />;
    case "siteImage":
      return <SiteImageBlockEditor {...editorProps} />;
    case "contacts":
      return <ContactsBlockEditor {...editorProps} />;
    case "reportData":
      return <ReportDataBlockEditor {...editorProps} />;
    default:
      return (
        <div className="text-center py-12 text-muted-foreground">
          <p>Unknown block type: {block.type}</p>
        </div>
      );
  }
}
