import { useState, useRef, useMemo } from "react";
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
import { Camera, Upload, Trash2, Plus, CheckCircle, XCircle, Filter } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import type { AiTraining, ReportType } from "@shared/schema";

// Category definitions per report type
const REPORT_TYPE_CATEGORIES: Record<string, string[]> = {
  "safety-survey": [
    "Persoonlijke Beschermingsmiddelen",
    "Valgevaar",
    "Sleufveiligheid",
    "Elektrische Veiligheid",
    "Orde en Netheid",
    "Gereedschap",
    "Brandveiligheid",
    "Overige",
  ],
  "site-description": [
    "Bouwmaterialen",
    "Bouwfase",
    "Terreincondities",
    "Structurele Elementen",
    "Architectonische Kenmerken",
    "Gereedschap",
    "Overige",
  ],
  "asbestos-inventory": [
    "Dakbedekking",
    "Isolatie",
    "Vloermaterialen",
    "Plafond",
    "Cementproducten",
    "Leidingen",
    "Overige",
  ],
  "photo-report": [
    "Bouwmaterialen",
    "Terreincondities",
    "Structurele Elementen",
    "Overige",
  ],
};

export default function AITrainingPage() {
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  // Form state
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [reportTypeId, setReportTypeId] = useState<string>("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("");
  const [isGoodPractice, setIsGoodPractice] = useState(true);
  const [severity, setSeverity] = useState<string>("");
  const [language, setLanguage] = useState<"nl" | "fr">("nl");

  // Filter state
  const [filterReportTypeId, setFilterReportTypeId] = useState<string>("all");

  // Fetch report types
  const { data: reportTypes, isLoading: reportTypesLoading } = useQuery<ReportType[]>({
    queryKey: ["/api/report-types"],
  });

  // Fetch existing training data
  const { data: trainingData, isLoading } = useQuery<AiTraining[]>({
    queryKey: ["/api/ai-training"],
  });

  // Filter training data by report type
  const filteredTrainingData = useMemo(() => {
    if (!trainingData) return [];
    if (filterReportTypeId === "all") return trainingData;
    return trainingData.filter(t => t.reportTypeId === filterReportTypeId);
  }, [trainingData, filterReportTypeId]);

  // Get categories for selected report type
  const selectedReportType = useMemo(() => {
    return reportTypes?.find(rt => rt.id === reportTypeId);
  }, [reportTypes, reportTypeId]);

  const availableCategories = useMemo(() => {
    if (!selectedReportType) return [];
    return REPORT_TYPE_CATEGORIES[selectedReportType.slug] || [];
  }, [selectedReportType]);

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
    
    if (!photoFile || !title || !description || !category || !reportTypeId) {
      toast({
        title: "Missing Fields",
        description: "Please fill in all required fields including report type",
        variant: "destructive",
      });
      return;
    }

    try {
      // Upload photo first
      const uploadResult = await uploadPhotoMutation.mutateAsync(photoFile);
      
      // Create training example
      await createMutation.mutateAsync({
        reportTypeId,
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
    setReportTypeId("");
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

  return (
    <div className="container mx-auto p-6 space-y-6 overflow-y-auto h-screen">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">AI Training</h1>
          <p className="text-muted-foreground">Teach the AI by providing report type-specific examples</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Upload Form */}
        <Card>
          <CardHeader>
            <CardTitle>Add Training Example</CardTitle>
            <CardDescription>Upload a photo and describe what the AI should learn for a specific report type</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Report Type Selector */}
              <div>
                <Label htmlFor="reportType">Report Type *</Label>
                <Select 
                  value={reportTypeId} 
                  onValueChange={(value) => {
                    setReportTypeId(value);
                    setCategory(""); // Reset category when report type changes
                  }}
                >
                  <SelectTrigger data-testid="select-report-type">
                    <SelectValue placeholder="Select report type" />
                  </SelectTrigger>
                  <SelectContent>
                    {reportTypes?.map((rt) => (
                      <SelectItem key={rt.id} value={rt.id}>
                        {rt.displayName}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {selectedReportType && (
                  <p className="text-xs text-muted-foreground mt-1">
                    {selectedReportType.description}
                  </p>
                )}
              </div>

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
                  placeholder={
                    selectedReportType?.slug === "asbestos-inventory" 
                      ? "e.g., Eterniet golfplaten op dak"
                      : selectedReportType?.slug === "site-description"
                      ? "e.g., Betonnen draagmuren"
                      : "e.g., Proper PPE Usage"
                  }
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
                <Select 
                  value={category} 
                  onValueChange={setCategory}
                  disabled={!reportTypeId}
                >
                  <SelectTrigger data-testid="select-category">
                    <SelectValue placeholder={reportTypeId ? "Select category" : "Select report type first"} />
                  </SelectTrigger>
                  <SelectContent>
                    {availableCategories.map((cat) => (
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
                    {selectedReportType?.slug === "site-description" ? "Observation" : "Good Practice"}
                  </Button>
                  <Button
                    type="button"
                    variant={!isGoodPractice ? "destructive" : "outline"}
                    onClick={() => setIsGoodPractice(false)}
                    className="flex-1"
                    data-testid="button-violation"
                  >
                    <XCircle className="h-4 w-4 mr-2" />
                    {selectedReportType?.slug === "asbestos-inventory" ? "ACM Detected" : "Violation"}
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
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Training Examples ({filteredTrainingData?.length || 0})</CardTitle>
                <CardDescription>Examples the AI has learned from</CardDescription>
              </div>
              <div className="w-48">
                <Select value={filterReportTypeId} onValueChange={setFilterReportTypeId}>
                  <SelectTrigger data-testid="filter-report-type">
                    <SelectValue placeholder="Filter by type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Types</SelectItem>
                    {reportTypes?.map((rt) => (
                      <SelectItem key={rt.id} value={rt.id}>
                        {rt.displayName}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {isLoading && (
              <div className="text-center py-8 text-muted-foreground">
                Loading training examples...
              </div>
            )}

            {!isLoading && filteredTrainingData.length === 0 && (
              <div className="text-center py-8 text-muted-foreground">
                {filterReportTypeId === "all" 
                  ? "No training examples yet. Add your first one!"
                  : "No training examples for this report type yet."
                }
              </div>
            )}

            <div className="space-y-4 max-h-[600px] overflow-y-auto">
              {filteredTrainingData?.map((example) => {
                const exampleReportType = reportTypes?.find(rt => rt.id === example.reportTypeId);
                return (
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
                            {exampleReportType && (
                              <Badge variant="secondary" data-testid="training-report-type">
                                {exampleReportType.displayName}
                              </Badge>
                            )}
                            <Badge variant="outline" data-testid="training-category">
                              {example.category}
                            </Badge>
                            <Badge 
                              variant={example.isGoodPractice ? "default" : "destructive"}
                              data-testid="training-type"
                            >
                              {example.isGoodPractice ? "Good" : "Violation"}
                            </Badge>
                            {!example.isGoodPractice && example.severity && (
                              <Badge variant="outline" data-testid="training-severity">
                                {example.severity}
                              </Badge>
                            )}
                            <Badge variant="outline" data-testid="training-language">
                              {example.language.toUpperCase()}
                            </Badge>
                          </div>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
