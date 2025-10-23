import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Plus, Trash2, GripVertical, AlertCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { ScoringConfig, ScoringSubject } from "@shared/schema";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface ScoringConfigEditorProps {
  value: ScoringConfig | null;
  onChange: (config: ScoringConfig | null) => void;
}

export function ScoringConfigEditor({ value, onChange }: ScoringConfigEditorProps) {
  const [enabled, setEnabled] = useState(!!value);
  const [subjects, setSubjects] = useState<ScoringSubject[]>(value?.subjects || []);
  const [passThreshold, setPassThreshold] = useState(value?.passThreshold || 70);
  const [categories, setCategories] = useState<string[]>([]);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);

  // Sync with parent form value changes (e.g., when editing different clients)
  useEffect(() => {
    setEnabled(!!value);
    setSubjects(value?.subjects || []);
    setPassThreshold(value?.passThreshold || 70);
  }, [value]);

  // Fetch available categories from surveys
  useEffect(() => {
    fetch('/api/surveys-v2/categories')
      .then(res => res.json())
      .then(data => setCategories(data))
      .catch(err => console.error('Failed to fetch categories:', err));
  }, []);

  // Update parent when configuration changes
  useEffect(() => {
    if (enabled && subjects.length > 0) {
      onChange({
        subjects,
        scoreMethod: "deductive",
        startScore: 100,
        passThreshold,
      });
    } else if (!enabled) {
      onChange(null);
    }
  }, [enabled, subjects, passThreshold, onChange]);

  const addSubject = () => {
    const newSubject: ScoringSubject = {
      id: `cat-${Date.now()}`,
      name: {
        nl: "",
        fr: "",
      },
      weight: 10,
      priority: subjects.length + 1,
    };
    setSubjects([...subjects, newSubject]);
  };

  const updateSubject = (id: string, field: keyof ScoringSubject, value: any) => {
    setSubjects(subjects.map(s => 
      s.id === id ? { ...s, [field]: value } : s
    ));
  };

  const deleteSubject = (id: string) => {
    setSubjects(subjects.filter(s => s.id !== id));
  };

  const handleToggleEnabled = () => {
    if (enabled && subjects.length > 0) {
      // Show confirmation dialog when disabling
      setShowDeleteDialog(true);
    } else {
      setEnabled(!enabled);
    }
  };

  const confirmDisable = () => {
    setEnabled(false);
    setSubjects([]);
    setShowDeleteDialog(false);
  };

  const totalWeight = subjects.reduce((sum, s) => sum + s.weight, 0);

  return (
    <div className="space-y-4" data-testid="scoring-config-editor">
      <div className="flex items-center justify-between">
        <div>
          <Label className="text-base font-semibold">Safety Violation Scoring</Label>
          <p className="text-sm text-muted-foreground mt-1">
            Configure category-based deductive scoring for this client's surveys
          </p>
        </div>
        <Button
          type="button"
          variant={enabled ? "default" : "outline"}
          onClick={handleToggleEnabled}
          data-testid="button-toggle-scoring"
        >
          {enabled ? "Enabled" : "Enable Scoring"}
        </Button>
      </div>

      {enabled && (
        <>
          <Separator />

          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <Label className="text-sm font-medium">Safety Categories</Label>
                <p className="text-xs text-muted-foreground mt-1">
                  Categories are discovered from AI findings. Weight = % score deduction per violation.
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={addSubject}
                data-testid="button-add-category"
              >
                <Plus className="h-4 w-4 mr-1" />
                Add Category
              </Button>
            </div>

            {subjects.length === 0 ? (
              <Card className="p-8 text-center border-dashed">
                <AlertCircle className="h-8 w-8 mx-auto text-muted-foreground mb-2" />
                <p className="text-sm text-muted-foreground">
                  No categories configured. Add categories to enable scoring.
                </p>
              </Card>
            ) : (
              <div className="space-y-3">
                {subjects.map((subject, index) => (
                  <Card key={subject.id} data-testid={`category-item-${index}`}>
                    <CardContent className="p-4">
                      <div className="flex gap-3 items-start">
                        <GripVertical className="h-5 w-5 text-muted-foreground mt-2" />
                        
                        <div className="flex-1 grid grid-cols-2 gap-3">
                          <div>
                            <Label className="text-xs text-muted-foreground">Category (Dutch)</Label>
                            <Input
                              value={subject.name.nl}
                              onChange={(e) => updateSubject(subject.id, "name", { ...subject.name, nl: e.target.value })}
                              placeholder="e.g., PBM"
                              className="mt-1"
                              data-testid={`input-category-nl-${index}`}
                            />
                          </div>
                          <div>
                            <Label className="text-xs text-muted-foreground">Category (French)</Label>
                            <Input
                              value={subject.name.fr}
                              onChange={(e) => updateSubject(subject.id, "name", { ...subject.name, fr: e.target.value })}
                              placeholder="e.g., EPI"
                              className="mt-1"
                              data-testid={`input-category-fr-${index}`}
                            />
                          </div>
                          <div>
                            <Label className="text-xs text-muted-foreground">Weight (%)</Label>
                            <Input
                              type="number"
                              min="0"
                              max="100"
                              value={subject.weight}
                              onChange={(e) => updateSubject(subject.id, "weight", Number(e.target.value))}
                              className="mt-1"
                              data-testid={`input-weight-${index}`}
                            />
                          </div>
                          <div>
                            <Label className="text-xs text-muted-foreground">Priority (1=highest)</Label>
                            <Input
                              type="number"
                              min="1"
                              value={subject.priority}
                              onChange={(e) => updateSubject(subject.id, "priority", Number(e.target.value))}
                              className="mt-1"
                              data-testid={`input-priority-${index}`}
                            />
                          </div>
                        </div>

                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => deleteSubject(subject.id)}
                          data-testid={`button-delete-category-${index}`}
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}

            {subjects.length > 0 && (
              <div className="flex items-center justify-between p-3 bg-muted rounded-md">
                <div>
                  <Label className="text-sm">Total Weight</Label>
                  <p className="text-xs text-muted-foreground mt-1">
                    Sum of all category weights (typically 100% for full coverage)
                  </p>
                </div>
                <Badge variant={totalWeight === 100 ? "default" : "secondary"} data-testid="badge-total-weight">
                  {totalWeight}%
                </Badge>
              </div>
            )}

            <div>
              <Label className="text-sm">Pass Threshold (%)</Label>
              <p className="text-xs text-muted-foreground mt-1">
                Minimum score required to pass the safety inspection
              </p>
              <Input
                type="number"
                min="0"
                max="100"
                value={passThreshold}
                onChange={(e) => setPassThreshold(Number(e.target.value))}
                className="mt-2 max-w-xs"
                data-testid="input-pass-threshold"
              />
            </div>

            {categories.length > 0 && (
              <Card className="border-dashed">
                <CardHeader>
                  <CardTitle className="text-sm">Available Categories from Surveys</CardTitle>
                  <CardDescription className="text-xs">
                    These categories have been detected in your AI findings
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="flex flex-wrap gap-2">
                    {categories.map(cat => (
                      <Badge key={cat} variant="outline" className="text-xs">
                        {cat}
                      </Badge>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        </>
      )}

      <AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Disable Scoring Configuration?</AlertDialogTitle>
            <AlertDialogDescription>
              This will remove all configured categories and weights. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDisable} data-testid="button-confirm-disable">
              Disable Scoring
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
