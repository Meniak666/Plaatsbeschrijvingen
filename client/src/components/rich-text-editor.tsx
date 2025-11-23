import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Bold } from "lucide-react";

interface RichTextEditorProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}

export function RichTextEditor({ value, onChange, placeholder }: RichTextEditorProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const handleBold = () => {
    if (!textareaRef.current) return;

    const start = textareaRef.current.selectionStart;
    const end = textareaRef.current.selectionEnd;
    const selectedText = value.substring(start, end);

    if (selectedText) {
      const newValue = value.substring(0, start) + `**${selectedText}**` + value.substring(end);
      onChange(newValue);
      
      // Restore selection after update
      setTimeout(() => {
        if (textareaRef.current) {
          textareaRef.current.selectionStart = start;
          textareaRef.current.selectionEnd = start + selectedText.length + 4;
        }
      }, 0);
    }
  };

  return (
    <div className="space-y-2 flex-1">
      <div className="flex gap-1">
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={handleBold}
          title="Make selected text bold (Ctrl+B)"
          className="h-8 w-8 p-0"
          data-testid="button-bold"
        >
          <Bold className="h-4 w-4" />
        </Button>
      </div>
      <Textarea
        ref={textareaRef}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder || "Enter value (use **text** for bold)"}
        className="min-h-24 resize-none overflow-y-auto"
        data-testid="textarea-rich-text"
      />
      <p className="text-xs text-muted-foreground">
        Use <code className="bg-muted px-1 py-0.5 rounded">**text**</code> for bold formatting
      </p>
    </div>
  );
}
