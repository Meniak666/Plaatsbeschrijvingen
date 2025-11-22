import { useState, useRef, useEffect } from "react";
import { useParams } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { Upload, X, GripVertical, Save, Check, Edit2, Plus, Download, Loader2 } from "lucide-react";
import type { LocationSurvey, LocationSurveyItem, LocationSurveyPhoto, ReportTemplate } from "@shared/schema";

type SurveyWithItems = LocationSurvey & {
  items: (LocationSurveyItem & {
    photos: LocationSurveyPhoto[];
  })[];
};

export default function ConductLocationSurveyPage() {
  const { id } = useParams<{ id: string }>();
  const { toast } = useToast();
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [description, setDescription] = useState("");
  const [editingTitle, setEditingTitle] = useState(false);
  const [editedTitle, setEditedTitle] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [newLocationTitle, setNewLocationTitle] = useState("");
  const [downloadDialogOpen, setDownloadDialogOpen] = useState(false);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>("");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const globalPhotoInputRef = useRef<HTMLInputElement>(null);

  const { data: survey, isLoading } = useQuery<SurveyWithItems>({
    queryKey: ["/api/location-surveys", id],
    enabled: !!id,
  });

  const { data: reportTemplates = [] } = useQuery<ReportTemplate[]>({
    queryKey: ["/api/report-templates"],
  });

  // Auto-select first location on load
  useEffect(() => {
    if (survey && survey.items.length > 0 && !selectedItemId) {
      const firstItem = survey.items[0];
      setSelectedItemId(firstItem.id);
      setDescription(firstItem.description || "");
    }
  }, [survey, selectedItemId]);

  const selectedItem = survey?.items.find((item) => item.id === selectedItemId);

  // Update description and title when selection changes
  useEffect(() => {
    if (selectedItem) {
      setDescription(selectedItem.description || "");
      setEditedTitle(selectedItem.title);
      setEditingTitle(false);
    }
  }, [selectedItemId]);

  // Window-level drag-and-drop handlers for bulk photo uploads anywhere
  useEffect(() => {
    if (!selectedItemId) return;

    const handleWindowDragOver = (e: DragEvent) => {
      e.preventDefault();
      setIsDragging(true);
    };

    const handleWindowDragLeave = (e: DragEvent) => {
      if (e.target === document.body) {
        setIsDragging(false);
      }
    };

    const handleWindowDrop = (e: DragEvent) => {
      e.preventDefault();
      setIsDragging(false);
      
      if (e.dataTransfer?.files) {
        handleFileSelect(e.dataTransfer.files);
      }
    };

    window.addEventListener("dragover", handleWindowDragOver);
    window.addEventListener("dragleave", handleWindowDragLeave);
    window.addEventListener("drop", handleWindowDrop);

    return () => {
      window.removeEventListener("dragover", handleWindowDragOver);
      window.removeEventListener("dragleave", handleWindowDragLeave);
      window.removeEventListener("drop", handleWindowDrop);
    };
  }, [selectedItemId]);

  const updateItemMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: { description?: string; title?: string } }) => {
      return await apiRequest("PUT", `/api/location-survey-items/${id}`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/location-surveys", id] });
      toast({ title: "Saved successfully" });
    },
  });

  const uploadPhotosMutation = useMutation({
    mutationFn: async (formData: FormData) => {
      setUploadProgress(0);
      const response = await fetch("/api/location-survey-photos/bulk", {
        method: "POST",
        body: formData,
        credentials: "include",
      });
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || "Upload failed");
      }
      return response.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["/api/location-surveys", id] });
      setUploadProgress(null);
      toast({ 
        title: `${data.count} ${data.count === 1 ? 'photo' : 'photos'} uploaded successfully` 
      });
    },
    onError: (error: Error) => {
      setUploadProgress(null);
      toast({ 
        title: "Upload failed", 
        description: error.message,
        variant: "destructive" 
      });
    },
  });

  const deletePhotoMutation = useMutation({
    mutationFn: async (photoId: string) => {
      return await apiRequest("DELETE", `/api/location-survey-photos/${photoId}`, {});
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/location-surveys", id] });
      toast({ title: "Photo deleted" });
    },
  });

  const uploadGlobalPhotoMutation = useMutation({
    mutationFn: async (file: File) => {
      const formData = new FormData();
      formData.append("photo", file);
      formData.append("surveyId", id!);
      
      const response = await fetch("/api/location-surveys/global-photo", {
        method: "POST",
        body: formData,
        credentials: "include",
      });
      
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || "Upload failed");
      }
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/location-surveys", id] });
      toast({ title: "Global photo uploaded successfully" });
    },
    onError: (error: Error) => {
      toast({ 
        title: "Upload failed", 
        description: error.message,
        variant: "destructive" 
      });
    },
  });

  const deleteGlobalPhotoMutation = useMutation({
    mutationFn: async () => {
      return await apiRequest("DELETE", `/api/location-surveys/${id}/global-photo`, {});
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/location-surveys", id] });
      toast({ title: "Global photo removed" });
    },
  });

  const downloadReportMutation = useMutation({
    mutationFn: async (templateId: string) => {
      const response = await fetch(`/api/location-surveys/${id}/download-report`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ templateId }),
      });
      
      if (!response.ok) {
        throw new Error("Failed to generate PDF");
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      const timestamp = new Date().toISOString().split("T")[0];
      link.download = `${survey?.name}_Report_${timestamp}.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
    },
    onSuccess: () => {
      toast({ title: "PDF downloaded successfully" });
      setDownloadDialogOpen(false);
      setSelectedTemplateId("");
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to download PDF report",
        variant: "destructive",
      });
    },
  });

  const createLocationItemMutation = useMutation({
    mutationFn: async (title: string) => {
      const order = survey?.items.length || 0;
      return await apiRequest("POST", "/api/location-survey-items", {
        surveyId: id,
        title,
        description: null,
        order,
      });
    },
    onSuccess: (newItem) => {
      queryClient.invalidateQueries({ queryKey: ["/api/location-surveys", id] });
      toast({ title: "Location added successfully" });
      setNewLocationTitle("");
      setSelectedItemId(newItem.id);
    },
    onError: () => {
      toast({ 
        title: "Error", 
        description: "Failed to add location",
        variant: "destructive" 
      });
    },
  });

  const handleGlobalPhotoSelect = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    
    // Validate file type
    if (!file.type.startsWith("image/")) {
      toast({
        title: "Invalid file type",
        description: "Please select an image file",
        variant: "destructive",
      });
      return;
    }
    
    uploadGlobalPhotoMutation.mutate(file);
  };

  const handleFileSelect = (files: FileList | null) => {
    if (!files || files.length === 0 || !selectedItemId) return;

    // Warn if too many files selected (browser may freeze)
    const MAX_FILES_WARNING = 100;
    if (files.length > MAX_FILES_WARNING) {
      const confirmed = window.confirm(
        `You selected ${files.length} photos. For best performance, we recommend uploading in batches of ${MAX_FILES_WARNING} photos or fewer.\n\n` +
        `Uploading too many photos at once may cause the browser to freeze.\n\n` +
        `Do you want to continue anyway?`
      );
      if (!confirmed) return;
    }

    // Show progress immediately for large batches
    if (files.length > 20) {
      setUploadProgress(0);
    }

    const formData = new FormData();
    formData.append("surveyItemId", selectedItemId);
    
    Array.from(files).forEach((file) => {
      formData.append("photos", file);
    });

    uploadPhotosMutation.mutate(formData);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    
    if (e.dataTransfer.files) {
      handleFileSelect(e.dataTransfer.files);
    }
  };

  const saveDescription = () => {
    if (selectedItemId && selectedItem) {
      updateItemMutation.mutate({ 
        id: selectedItemId, 
        data: { description } 
      });
    }
  };

  const saveTitle = () => {
    if (selectedItemId && selectedItem && editedTitle.trim()) {
      updateItemMutation.mutate({ 
        id: selectedItemId, 
        data: { title: editedTitle.trim() } 
      });
      setEditingTitle(false);
    }
  };

  const cancelTitleEdit = () => {
    setEditedTitle(selectedItem?.title || "");
    setEditingTitle(false);
  };

  if (isLoading) {
    return <div className="flex items-center justify-center h-full" data-testid="text-loading">Loading survey...</div>;
  }

  if (!survey) {
    return <div className="flex items-center justify-center h-full" data-testid="text-not-found">Survey not found</div>;
  }

  return (
    <div className="flex h-screen">
      <div className="w-80 border-r overflow-auto">
        <div className="p-6 border-b sticky top-0 bg-background z-10 space-y-3">
          <div>
            <h2 className="text-lg font-semibold mb-1" data-testid="text-survey-name">{survey.name}</h2>
            <p className="text-sm text-muted-foreground" data-testid="text-locations-count">
              {survey.items.length} locations
            </p>
          </div>
          <Button
            onClick={() => setDownloadDialogOpen(true)}
            className="w-full"
            size="sm"
            data-testid="button-download-report"
          >
            <Download className="h-3 w-3 mr-2" />
            Download PDF Report
          </Button>
        </div>

        {/* Global Photo Section */}
        <div className="p-4 border-b">
          <h3 className="text-sm font-semibold mb-2" data-testid="text-global-photo-heading">Global Site Photo</h3>
          <p className="text-xs text-muted-foreground mb-3">
            Optional photo that appears in the Site Image block of PDF reports
          </p>
          {survey.globalPhotoUrl ? (
            <div className="space-y-2">
              <img 
                src={survey.globalPhotoUrl} 
                alt="Global site photo" 
                className="w-full rounded-md border"
                data-testid="img-global-photo"
              />
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="flex-1"
                  onClick={() => globalPhotoInputRef.current?.click()}
                  disabled={uploadGlobalPhotoMutation.isPending}
                  data-testid="button-change-global-photo"
                >
                  {uploadGlobalPhotoMutation.isPending ? "Uploading..." : "Change"}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => deleteGlobalPhotoMutation.mutate()}
                  disabled={deleteGlobalPhotoMutation.isPending}
                  data-testid="button-remove-global-photo"
                >
                  <X className="h-3 w-3" />
                </Button>
              </div>
            </div>
          ) : (
            <Button
              variant="outline"
              size="sm"
              className="w-full"
              onClick={() => globalPhotoInputRef.current?.click()}
              disabled={uploadGlobalPhotoMutation.isPending}
              data-testid="button-add-global-photo"
            >
              <Upload className="h-3 w-3 mr-2" />
              {uploadGlobalPhotoMutation.isPending ? "Uploading..." : "Add Photo"}
            </Button>
          )}
          <input
            ref={globalPhotoInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => handleGlobalPhotoSelect(e.target.files)}
            data-testid="input-global-photo"
          />
        </div>

        <div className="p-4 space-y-2">
          {survey.items.map((item) => {
            const photoCount = item.photos?.length || 0;
            const hasDescription = item.description && item.description.trim().length > 0;
            const isComplete = photoCount > 0 && hasDescription;

            return (
              <Card
                key={item.id}
                className={`cursor-pointer hover-elevate ${selectedItemId === item.id ? "bg-accent" : ""}`}
                onClick={() => {
                  setSelectedItemId(item.id);
                  setDescription(item.description || "");
                }}
                data-testid={`card-location-${item.id}`}
              >
                <CardContent className="p-4">
                  <div className="flex items-start gap-3">
                    <GripVertical className="h-4 w-4 text-muted-foreground mt-1 flex-shrink-0" />
                    <div className="flex-1 min-w-0">
                      <h3 className="font-medium text-sm mb-1" data-testid={`text-location-title-${item.id}`}>
                        {item.title}
                      </h3>
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <span data-testid={`text-photo-count-${item.id}`}>
                          {photoCount} {photoCount === 1 ? "photo" : "photos"}
                        </span>
                        {isComplete && (
                          <Check className="h-3 w-3 text-green-600" data-testid={`icon-complete-${item.id}`} />
                        )}
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
          <div className="flex gap-2">
            <Input
              placeholder="Add new location"
              value={newLocationTitle}
              onChange={(e) => setNewLocationTitle(e.target.value)}
              onKeyPress={(e) => {
                if (e.key === "Enter" && newLocationTitle.trim()) {
                  e.preventDefault();
                  createLocationItemMutation.mutate(newLocationTitle.trim());
                }
              }}
              disabled={createLocationItemMutation.isPending}
              data-testid="input-add-location"
            />
            <Button
              size="sm"
              onClick={() => {
                if (newLocationTitle.trim()) {
                  createLocationItemMutation.mutate(newLocationTitle.trim());
                }
              }}
              disabled={createLocationItemMutation.isPending || !newLocationTitle.trim()}
              data-testid="button-add-location"
            >
              <Plus className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-auto">
        {selectedItem ? (
          <div className="p-6">
            <div className="mb-6">
              {editingTitle ? (
                <div className="flex items-center gap-2">
                  <Input
                    value={editedTitle}
                    onChange={(e) => setEditedTitle(e.target.value)}
                    className="text-2xl font-bold h-auto py-1"
                    autoFocus
                    onKeyDown={(e) => {
                      if (e.key === "Enter") saveTitle();
                      if (e.key === "Escape") cancelTitleEdit();
                    }}
                    data-testid="input-edit-title"
                  />
                  <Button onClick={saveTitle} size="sm" disabled={!editedTitle.trim()} data-testid="button-save-title">
                    <Check className="h-4 w-4" />
                  </Button>
                  <Button onClick={cancelTitleEdit} size="sm" variant="ghost" data-testid="button-cancel-title">
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              ) : (
                <div className="flex items-center gap-2 group">
                  <h1 className="text-2xl font-bold" data-testid="text-selected-location-title">{selectedItem.title}</h1>
                  <Button 
                    onClick={() => setEditingTitle(true)} 
                    size="sm" 
                    variant="ghost"
                    className="opacity-0 group-hover:opacity-100 transition-opacity"
                    data-testid="button-edit-title"
                  >
                    <Edit2 className="h-4 w-4" />
                  </Button>
                </div>
              )}
              <p className="text-muted-foreground mt-2" data-testid="text-selected-location-photos">
                {selectedItem.photos?.length || 0} photos uploaded
              </p>
            </div>

            <div className="space-y-6">
              <Card>
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <CardTitle data-testid="text-description-section-title">Description</CardTitle>
                    <Button
                      size="sm"
                      onClick={saveDescription}
                      disabled={updateItemMutation.isPending}
                      data-testid="button-save-description"
                    >
                      <Save className="h-4 w-4 mr-2" />
                      {updateItemMutation.isPending ? "Saving..." : "Save"}
                    </Button>
                  </div>
                </CardHeader>
                <CardContent>
                  <Textarea
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Enter detailed description of this location..."
                    className="min-h-[200px] resize-y"
                    data-testid="textarea-description"
                  />
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle data-testid="text-photos-section-title">Photos</CardTitle>
                </CardHeader>
                <CardContent>
                  <div
                    className={`border-2 border-dashed rounded-lg p-8 text-center transition-colors ${
                      isDragging ? "border-primary bg-primary/10" : "border-muted-foreground/25"
                    }`}
                    onDragOver={handleDragOver}
                    onDragLeave={handleDragLeave}
                    onDrop={handleDrop}
                    data-testid="dropzone-photos"
                  >
                    <Upload className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
                    <p className="text-lg font-medium mb-2" data-testid="text-upload-title">
                      Drag and drop photos here
                    </p>
                    <p className="text-sm text-muted-foreground mb-4" data-testid="text-upload-description">
                      or click to browse (supports up to 250 photos)
                    </p>
                    <Button 
                      onClick={() => fileInputRef.current?.click()}
                      disabled={uploadPhotosMutation.isPending}
                      data-testid="button-browse-photos"
                    >
                      <Upload className="h-4 w-4 mr-2" />
                      {uploadPhotosMutation.isPending ? "Uploading..." : "Browse Files"}
                    </Button>
                    <input
                      ref={fileInputRef}
                      type="file"
                      multiple
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleFileSelect(e.target.files)}
                      data-testid="input-file-photos"
                    />
                  </div>

                  {uploadPhotosMutation.isPending && (
                    <div className="mt-4 p-4 border rounded-md bg-muted/50">
                      <div className="flex items-center gap-3">
                        <div className="animate-spin h-5 w-5 border-2 border-primary border-t-transparent rounded-full" data-testid="spinner-upload"></div>
                        <span className="text-sm font-medium">Uploading photos...</span>
                      </div>
                    </div>
                  )}

                  {selectedItem.photos && selectedItem.photos.length > 0 && (
                    <div className="grid grid-cols-3 gap-4 mt-6" data-testid="grid-photos">
                      {selectedItem.photos.map((photo) => (
                        <div
                          key={photo.id}
                          className="relative group aspect-square rounded-lg overflow-hidden border"
                          data-testid={`photo-${photo.id}`}
                        >
                          <img
                            src={photo.url}
                            alt={photo.caption || "Survey photo"}
                            className="w-full h-full object-cover"
                            data-testid={`img-photo-${photo.id}`}
                          />
                          <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                            <Button
                              variant="destructive"
                              size="sm"
                              onClick={() => deletePhotoMutation.mutate(photo.id)}
                              data-testid={`button-delete-photo-${photo.id}`}
                            >
                              <X className="h-4 w-4 mr-1" />
                              Delete
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-center h-full text-muted-foreground" data-testid="text-select-location">
            Select a location from the list to begin
          </div>
        )}
      </div>

      <Dialog open={downloadDialogOpen} onOpenChange={setDownloadDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle data-testid="text-download-dialog-title">Download PDF Report</DialogTitle>
            <DialogDescription data-testid="text-download-dialog-description">
              Select a report template to generate and download your PDF
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <label className="text-sm font-medium" htmlFor="template-select">
                Report Template
              </label>
              <Select value={selectedTemplateId} onValueChange={setSelectedTemplateId} disabled={downloadReportMutation.isPending}>
                <SelectTrigger id="template-select" data-testid="select-report-template">
                  <SelectValue placeholder="Select a template..." />
                </SelectTrigger>
                <SelectContent>
                  {reportTemplates.length === 0 ? (
                    <div className="p-2 text-sm text-muted-foreground text-center">
                      No templates available. Create one first.
                    </div>
                  ) : (
                    reportTemplates.map((template) => (
                      <SelectItem key={template.id} value={template.id} data-testid={`option-template-${template.id}`}>
                        {template.name}
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
            </div>
            {downloadReportMutation.isPending && (
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-sm">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Generating PDF...</span>
                </div>
                <div className="w-full bg-muted rounded-full h-2 overflow-hidden">
                  <div 
                    className="h-full bg-primary rounded-full"
                    style={{
                      width: '100%',
                      background: 'linear-gradient(90deg, hsl(var(--primary)), hsl(var(--primary) / 0.3), hsl(var(--primary)))',
                      backgroundSize: '200% 100%',
                      animation: 'shimmer 2s infinite',
                    }}
                    data-testid="progress-pdf-generation"
                  />
                </div>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDownloadDialogOpen(false)}
              disabled={downloadReportMutation.isPending}
              data-testid="button-cancel-download"
            >
              Cancel
            </Button>
            <Button
              onClick={() => selectedTemplateId && downloadReportMutation.mutate(selectedTemplateId)}
              disabled={!selectedTemplateId || downloadReportMutation.isPending}
              data-testid="button-download-pdf"
            >
              {downloadReportMutation.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Generating...
                </>
              ) : (
                "Download PDF"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
