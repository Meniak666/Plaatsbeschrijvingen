import { useState, useRef } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Camera, Upload, Trash2, Plus, CheckCircle, XCircle, TrendingUp, AlertCircle, ArrowRight } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import type { AiTraining } from "@shared/schema";
import { Link } from "wouter";

interface DomainAnalytics {
  domainId: string;
  domainName: string;
  total: number;
  confirmations: number;
  corrections: number;
  rejections: number;
  accuracyRate: number;
}

interface FeedbackItem {
  id: string;
  feedbackType: 'confirmation' | 'correction' | 'rejection';
  originalDescription: string;
  correctedDescription: string | null;
  createdAt: string;
}

export default function AITrainingPage() {
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  // Form state
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("");
  const [isGoodPractice, setIsGoodPractice] = useState(true);
  const [severity, setSeverity] = useState<string>("");
  const [language, setLanguage] = useState<"nl" | "fr">("nl");

  // Fetch existing training data
  const { data: trainingData, isLoading } = useQuery<AiTraining[]>({
    queryKey: ["/api/ai-training"],
  });

  // Fetch domain analytics for improvement insights
  const { data: domainAnalytics, isLoading: loadingDomains } = useQuery<DomainAnalytics[]>({
    queryKey: ["/api/ai-feedback/by-domain"],
  });

  // Upload photo mutation
  const uploadPhotoMutation = useMutation({
    mutationFn: async (file: File) => {
      const formData = new FormData();
      formData.append("file", file);
      const response = await fetch("/api/upload", {
        method: "POST",
        body: formData,
      });
      if (!response.ok) throw new Error("Upload failed");
      return response.json();
    },
  });

  // Create training mutation
  const createMutation = useMutation({
    mutationFn: async (data: any) => {
      return await apiRequest("POST", "/api/ai-training", data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/ai-training"] });
      toast({
        title: "Training Example Added",
        description: "AI has learned from this example",
      });
      resetForm();
    },
    onError: (error) => {
      toast({
        title: "Failed to Add Training",
        description: error instanceof Error ? error.message : "Unknown error",
        variant: "destructive",
      });
    },
  });

  // Delete mutation
  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await apiRequest("DELETE", `/api/ai-training/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/ai-training"] });
      toast({
        title: "Training Example Deleted",
      });
    },
  });

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      setPhotoFile(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setPhotoPreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!photoFile || !title || !description || !category) {
      toast({
        title: "Missing Fields",
        description: "Please fill in all required fields",
        variant: "destructive",
      });
      return;
    }

    try {
      // Upload photo first
      const uploadResult = await uploadPhotoMutation.mutateAsync(photoFile);
      
      // Create training example
      await createMutation.mutateAsync({
        photoUrl: uploadResult.url,
        title,
        description,
        category,
        isGoodPractice,
        severity: isGoodPractice ? null : severity,
        language,
        tags: [],
      });
    } catch (error) {
      console.error("Submit error:", error);
    }
  };

  const resetForm = () => {
    setPhotoFile(null);
    setPhotoPreview(null);
    setTitle("");
    setDescription("");
    setCategory("");
    setIsGoodPractice(true);
    setSeverity("");
    setLanguage("nl");
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const categories = [
    "Persoonlijke Beschermingsmiddelen",
    "Valgevaar",
    "Sleufveiligheid",
    "Elektrische Veiligheid",
    "Orde en Netheid",
    "Gereedschap",
    "Brandveiligheid",
    "Overige",
  ];

  return (
    <div className="container mx-auto p-6 space-y-6 overflow-y-auto h-screen">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">AI Training</h1>
          <p className="text-muted-foreground">Teach the AI by providing examples</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Upload Form */}
        <Card>
          <CardHeader>
            <CardTitle>Add Training Example</CardTitle>
            <CardDescription>Upload a photo and describe what the AI should learn</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Photo Upload */}
              <div>
                <Label>Photo *</Label>
                <div className="mt-2">
                  {photoPreview ? (
                    <div className="relative">
                      <img
                        src={photoPreview}
                        alt="Preview"
                        className="w-full h-48 object-cover rounded-lg border"
                      />
                      <Button
                        type="button"
                        variant="destructive"
                        size="icon"
                        className="absolute top-2 right-2"
                        onClick={() => {
                          setPhotoFile(null);
                          setPhotoPreview(null);
                          if (fileInputRef.current) fileInputRef.current.value = "";
                        }}
                        data-testid="button-remove-photo"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  ) : (
                    <div className="border-2 border-dashed rounded-lg p-8 text-center">
                      <Camera className="h-12 w-12 mx-auto text-muted-foreground mb-2" />
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => fileInputRef.current?.click()}
                        data-testid="button-upload-photo"
                      >
                        <Upload className="h-4 w-4 mr-2" />
                        Upload Photo
                      </Button>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={handleFileChange}
                        data-testid="input-photo-file"
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Title */}
              <div>
                <Label htmlFor="title">Title *</Label>
                <Input
                  id="title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Proper PPE Usage"
                  data-testid="input-title"
                />
              </div>

              {/* Description */}
              <div>
                <Label htmlFor="description">Description *</Label>
                <Textarea
                  id="description"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Detailed description of what the AI should recognize..."
                  rows={4}
                  data-testid="textarea-description"
                />
              </div>

              {/* Category */}
              <div>
                <Label htmlFor="category">Category *</Label>
                <Select value={category} onValueChange={setCategory}>
                  <SelectTrigger data-testid="select-category">
                    <SelectValue placeholder="Select category" />
                  </SelectTrigger>
                  <SelectContent>
                    {categories.map((cat) => (
                      <SelectItem key={cat} value={cat}>
                        {cat}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Good Practice Toggle */}
              <div>
                <Label>Type *</Label>
                <div className="flex gap-2 mt-2">
                  <Button
                    type="button"
                    variant={isGoodPractice ? "default" : "outline"}
                    onClick={() => setIsGoodPractice(true)}
                    className="flex-1"
                    data-testid="button-good-practice"
                  >
                    <CheckCircle className="h-4 w-4 mr-2" />
                    Good Practice
                  </Button>
                  <Button
                    type="button"
                    variant={!isGoodPractice ? "destructive" : "outline"}
                    onClick={() => setIsGoodPractice(false)}
                    className="flex-1"
                    data-testid="button-violation"
                  >
                    <XCircle className="h-4 w-4 mr-2" />
                    Violation
                  </Button>
                </div>
              </div>

              {/* Severity (only for violations) */}
              {!isGoodPractice && (
                <div>
                  <Label htmlFor="severity">Severity *</Label>
                  <Select value={severity} onValueChange={setSeverity}>
                    <SelectTrigger data-testid="select-severity">
                      <SelectValue placeholder="Select severity" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="low">Low</SelectItem>
                      <SelectItem value="medium">Medium</SelectItem>
                      <SelectItem value="high">High</SelectItem>
                      <SelectItem value="critical">Critical</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}

              {/* Language */}
              <div>
                <Label htmlFor="language">Language *</Label>
                <Select value={language} onValueChange={(val: "nl" | "fr") => setLanguage(val)}>
                  <SelectTrigger data-testid="select-language">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="nl">Nederlands</SelectItem>
                    <SelectItem value="fr">Français</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* Submit Button */}
              <div className="flex gap-2">
                <Button
                  type="submit"
                  disabled={createMutation.isPending || uploadPhotoMutation.isPending}
                  className="flex-1"
                  data-testid="button-submit-training"
                >
                  <Plus className="h-4 w-4 mr-2" />
                  {createMutation.isPending || uploadPhotoMutation.isPending ? "Adding..." : "Add Training Example"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={resetForm}
                  data-testid="button-reset-form"
                >
                  Reset
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        {/* Training Examples List */}
        <Card>
          <CardHeader>
            <CardTitle>Training Examples ({trainingData?.length || 0})</CardTitle>
            <CardDescription>Examples the AI has learned from</CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading && (
              <div className="text-center py-8 text-muted-foreground">
                Loading training examples...
              </div>
            )}

            {!isLoading && (!trainingData || trainingData.length === 0) && (
              <div className="text-center py-8 text-muted-foreground">
                No training examples yet. Add your first one!
              </div>
            )}

            <div className="space-y-4 max-h-[600px] overflow-y-auto">
              {trainingData?.map((example) => (
                <Card key={example.id} data-testid={`training-example-${example.id}`}>
                  <CardContent className="p-4">
                    <div className="flex gap-4">
                      <img
                        src={example.photoUrl}
                        alt={example.title}
                        className="w-24 h-24 object-cover rounded-lg border flex-shrink-0"
                        data-testid="training-photo"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2 mb-2">
                          <h3 className="font-medium truncate" data-testid="training-title">{example.title}</h3>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => deleteMutation.mutate(example.id)}
                            disabled={deleteMutation.isPending}
                            data-testid="button-delete-training"
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </div>
                        <p className="text-sm text-muted-foreground mb-2 line-clamp-2" data-testid="training-description">
                          {example.description}
                        </p>
                        <div className="flex flex-wrap gap-1">
                          <Badge variant="outline" data-testid="training-category">
                            {example.category}
                          </Badge>
                          <Badge
                            variant={example.isGoodPractice ? "default" : "destructive"}
                            data-testid="training-type"
                          >
                            {example.isGoodPractice ? "Good Practice" : "Violation"}
                          </Badge>
                          {!example.isGoodPractice && example.severity && (
                            <Badge variant="outline" data-testid="training-severity">
                              {example.severity}
                            </Badge>
                          )}
                          <Badge variant="outline" data-testid="training-language">
                            {example.language === "nl" ? "🇳🇱" : "🇫🇷"}
                          </Badge>
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Domain Improvement Insights */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Domain Improvement Insights</CardTitle>
              <CardDescription>Review AI performance by inspection type and improve domain prompts</CardDescription>
            </div>
            <Button 
              variant="outline"
              size="sm"
              asChild
              data-testid="button-view-all-domains"
            >
              <Link href="/ai-management/domains">
                View All Domains
                <ArrowRight className="h-4 w-4 ml-2" />
              </Link>
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {loadingDomains && (
            <div className="text-center py-8 text-muted-foreground">
              Loading domain insights...
            </div>
          )}

          {!loadingDomains && (!domainAnalytics || domainAnalytics.length === 0) && (
            <div className="text-center py-8 text-muted-foreground">
              <AlertCircle className="h-12 w-12 mx-auto mb-2 opacity-50" />
              <p>No domain-specific feedback data available yet.</p>
              <p className="text-sm mt-1">Feedback from surveys with assigned AI domains will appear here.</p>
            </div>
          )}

          {!loadingDomains && domainAnalytics && domainAnalytics.length > 0 && (
            <div className="space-y-4">
              {domainAnalytics
                .sort((a, b) => {
                  // Prioritize domains with lower accuracy or more feedback
                  if (a.accuracyRate !== b.accuracyRate) {
                    return a.accuracyRate - b.accuracyRate; // Lower accuracy first
                  }
                  return b.total - a.total; // More feedback first
                })
                .map((domain) => {
                  const needsAttention = domain.accuracyRate < 75 || domain.corrections > 5 || domain.rejections > 3;
                  const accuracyColor = 
                    domain.accuracyRate >= 75 ? 'text-green-600' :
                    domain.accuracyRate >= 50 ? 'text-yellow-600' :
                    'text-red-600';

                  return (
                    <div 
                      key={domain.domainId}
                      className={`p-4 rounded-lg border ${needsAttention ? 'bg-amber-50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-800' : 'bg-card'}`}
                      data-testid={`domain-insight-${domain.domainId}`}
                    >
                      <div className="flex items-start justify-between gap-4">
                        {/* Domain info */}
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-2">
                            <h4 className="font-semibold" data-testid="domain-name">{domain.domainName}</h4>
                            {needsAttention && (
                              <Badge variant="outline" className="bg-amber-100 dark:bg-amber-950 text-amber-900 dark:text-amber-100 border-amber-300 dark:border-amber-700">
                                <AlertCircle className="h-3 w-3 mr-1" />
                                Needs Attention
                              </Badge>
                            )}
                          </div>

                          {/* Stats */}
                          <div className="flex items-center gap-4 text-sm mb-3">
                            <div>
                              <span className="text-muted-foreground">Accuracy: </span>
                              <span className={`font-semibold ${accuracyColor}`} data-testid="domain-accuracy">
                                {domain.accuracyRate.toFixed(1)}%
                              </span>
                            </div>
                            <div>
                              <span className="text-muted-foreground">Total Feedback: </span>
                              <span className="font-medium" data-testid="domain-total">{domain.total}</span>
                            </div>
                            {domain.corrections > 0 && (
                              <div>
                                <span className="text-muted-foreground">Corrections: </span>
                                <span className="font-medium text-yellow-600" data-testid="domain-corrections">{domain.corrections}</span>
                              </div>
                            )}
                            {domain.rejections > 0 && (
                              <div>
                                <span className="text-muted-foreground">Rejections: </span>
                                <span className="font-medium text-red-600" data-testid="domain-rejections">{domain.rejections}</span>
                              </div>
                            )}
                          </div>

                          {/* Improvement suggestions */}
                          {needsAttention && (
                            <div className="text-sm space-y-1">
                              <p className="font-medium text-amber-900 dark:text-amber-100">Improvement Suggestions:</p>
                              <ul className="list-disc list-inside space-y-1 text-muted-foreground pl-2">
                                {domain.accuracyRate < 75 && (
                                  <li>Review and refine the system prompt to improve AI accuracy</li>
                                )}
                                {domain.corrections > 5 && (
                                  <li>Analyze common corrections to identify missing categories or guidelines</li>
                                )}
                                {domain.rejections > 3 && (
                                  <li>Review rejected findings to reduce false positives</li>
                                )}
                              </ul>
                            </div>
                          )}
                        </div>

                        {/* Action button */}
                        <Button
                          variant="outline"
                          size="sm"
                          asChild
                          data-testid="button-edit-domain"
                        >
                          <Link href="/ai-management/domains">
                            Edit Prompt
                          </Link>
                        </Button>
                      </div>
                    </div>
                  );
                })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
