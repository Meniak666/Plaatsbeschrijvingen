import { useState, useRef, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { Camera, ImagePlus, Loader2, WifiOff, Wifi, ThumbsUp, ThumbsDown, Plus, X, ChevronRight, ChevronLeft, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";

type Project = {
  id: string;
  name: string;
  clientId: string;
};

interface AIViolation {
  category: string;
  description: string;
  severity: "low" | "medium" | "high" | "critical";
  confidence: number;
  suggestedText?: string;
  isPositive?: boolean; // True for good practices, false/undefined for violations
}

interface AIAnalysisResult {
  violations: AIViolation[];
  summary: string;
  hasViolations: boolean;
}

interface PhotoData {
  id: string;
  blob: Blob;
  url: string;
  aiAnalyzing: boolean;
  aiViolations: AIViolation[];
  selectedViolationIndices: number[];
  customViolations: string[];
}

interface OverviewData {
  globalPhoto: PhotoData | null;
  contractorPhoto: PhotoData | null;
  aiIntroText: {
    nl: string;
    fr: string;
  } | null;
  analyzing: boolean;
}

export default function ConductSurveyMobileV2() {
  const { toast } = useToast();
  const [location, navigate] = useLocation();
  
  // State
  const [selectedProject, setSelectedProject] = useState<string>("");
  const [currentPage, setCurrentPage] = useState<0 | 1 | 2>(0); // 0 = overview, 1 = site photos, 2 = summary
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [aiLanguage, setAiLanguage] = useState<'nl' | 'fr' | 'both'>('nl');
  
  // Page 1: Overview
  const [overview, setOverview] = useState<OverviewData>({
    globalPhoto: null,
    contractorPhoto: null,
    aiIntroText: null,
    analyzing: false,
  });
  
  // Page 2: Site Photos (up to 10)
  const [sitePhotos, setSitePhotos] = useState<PhotoData[]>([]);
  
  // Learning system: track thumbs-up counts for auto-selection
  const [hazardLearning, setHazardLearning] = useState<Record<string, number>>({});
  
  // Camera state
  const [showCamera, setShowCamera] = useState(false);
  const [cameraTarget, setCameraTarget] = useState<'global' | 'contractor' | 'site' | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { data: projects } = useQuery<Project[]>({
    queryKey: ["/api/projects"],
  });

  // Auto-select project from URL
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const projectId = params.get('projectId');
    
    if (projectId && !selectedProject && projects) {
      const project = projects.find(p => p.id === projectId);
      if (project) {
        setSelectedProject(projectId);
        toast({
          title: "Loading Survey",
          description: `Preparing survey for: ${project.name}`,
        });
      }
    }
  }, [projects, selectedProject, toast]);

  // Online/offline detection
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Camera functions
  async function startCamera(target: 'global' | 'contractor' | 'site') {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment", width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: false,
      });
      
      streamRef.current = stream;
      setCameraTarget(target);
      setShowCamera(true);
    } catch (error: any) {
      console.error("Camera error:", error);
      let description = "Unable to access camera. Please check permissions.";
      
      if (error.name === "NotAllowedError") {
        description = "Camera permission denied. Please allow camera access in your browser settings.";
      } else if (error.name === "NotFoundError") {
        description = "No camera found on this device.";
      }
      
      toast({
        title: "Camera Error",
        description,
        variant: "destructive",
      });
    }
  }

  useEffect(() => {
    if (showCamera && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.play().catch(error => {
        console.error("Video play error:", error);
      });
    }
  }, [showCamera]);

  function stopCamera() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    setShowCamera(false);
    setCameraTarget(null);
  }

  async function capturePhoto() {
    if (!videoRef.current || !canvasRef.current || !cameraTarget) return;
    
    const video = videoRef.current;
    const canvas = canvasRef.current;
    
    if (video.videoWidth === 0 || video.videoHeight === 0) {
      toast({
        title: "Camera Not Ready",
        description: "Please wait for the camera to fully load.",
        variant: "destructive",
      });
      return;
    }
    
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    
    ctx.drawImage(video, 0, 0);
    
    canvas.toBlob(async (blob) => {
      if (!blob) return;
      
      stopCamera();
      
      // Import compression utility
      const { compressImage } = await import("@/lib/image-compression");
      
      try {
        // Compress image
        const compressedBlob = await compressImage(blob, 800, 600, 0.7);
        const photoUrl = URL.createObjectURL(compressedBlob);
        
        const photoData: PhotoData = {
          id: `photo-${Date.now()}`,
          blob: compressedBlob,
          url: photoUrl,
          aiAnalyzing: false,
          aiViolations: [],
          selectedViolationIndices: [],
          customViolations: [],
        };
        
        // Add photo to appropriate location
        if (cameraTarget === 'global') {
          setOverview(prev => ({ ...prev, globalPhoto: photoData }));
        } else if (cameraTarget === 'contractor') {
          setOverview(prev => ({ ...prev, contractorPhoto: photoData }));
        } else if (cameraTarget === 'site') {
          if (sitePhotos.length < 10) {
            setSitePhotos(prev => [...prev, photoData]);
          } else {
            toast({
              title: "Maximum Photos Reached",
              description: "You can take up to 10 site photos.",
              variant: "destructive",
            });
          }
        }
      } catch (error) {
        console.error("Compression error:", error);
        toast({
          title: "Photo Error",
          description: "Failed to process photo. Please try again.",
          variant: "destructive",
        });
      }
    }, "image/jpeg", 0.9);
  }

  // Gallery picker
  function openGallery(target: 'global' | 'contractor' | 'site') {
    setCameraTarget(target);
    fileInputRef.current?.click();
  }

  async function handleFileSelect(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file || !cameraTarget) return;
    
    try {
      const { compressImage } = await import("@/lib/image-compression");
      const compressedBlob = await compressImage(file, 800, 600, 0.7);
      const photoUrl = URL.createObjectURL(compressedBlob);
      
      const photoData: PhotoData = {
        id: `photo-${Date.now()}`,
        blob: compressedBlob,
        url: photoUrl,
        aiAnalyzing: false,
        aiViolations: [],
        selectedViolationIndices: [],
        customViolations: [],
      };
      
      if (cameraTarget === 'global') {
        setOverview(prev => ({ ...prev, globalPhoto: photoData }));
      } else if (cameraTarget === 'contractor') {
        setOverview(prev => ({ ...prev, contractorPhoto: photoData }));
      } else if (cameraTarget === 'site') {
        if (sitePhotos.length < 10) {
          setSitePhotos(prev => [...prev, photoData]);
        }
      }
      
      // Reset file input
      event.target.value = '';
    } catch (error) {
      console.error("File processing error:", error);
      toast({
        title: "Photo Error",
        description: "Failed to process photo. Please try again.",
        variant: "destructive",
      });
    }
  }

  // Render project selection
  if (!selectedProject) {
    return (
      <div className="min-h-screen bg-background p-4">
        <Card>
          <CardHeader>
            <CardTitle>Select Project</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <Select value={selectedProject} onValueChange={setSelectedProject}>
              <SelectTrigger data-testid="select-project">
                <SelectValue placeholder="Choose a project..." />
              </SelectTrigger>
              <SelectContent>
                {projects?.map((project) => (
                  <SelectItem key={project.id} value={project.id}>
                    {project.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </CardContent>
        </Card>
      </div>
    );
  }

  const selectedProjectData = projects?.find(p => p.id === selectedProject);

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <div className="sticky top-0 z-10 bg-background border-b">
        <div className="p-4 flex items-center justify-between">
          <div>
            <h1 className="text-lg font-semibold">{selectedProjectData?.name}</h1>
            <p className="text-sm text-muted-foreground">
              {currentPage === 0 ? "Site Overview" : `Site Photos (${sitePhotos.length}/10)`}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {isOnline ? (
              <Wifi className="h-4 w-4 text-green-600" />
            ) : (
              <WifiOff className="h-4 w-4 text-destructive" />
            )}
            <Select value={aiLanguage} onValueChange={(val) => setAiLanguage(val as 'nl' | 'fr' | 'both')}>
              <SelectTrigger className="w-24">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="nl">NL</SelectItem>
                <SelectItem value="fr">FR</SelectItem>
                <SelectItem value="both">Both</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="p-4 pb-24">
        {currentPage === 0 ? (
          <Card>
            <CardHeader>
              <CardTitle>Take Global Picture and Picture Name Contractor</CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Global Photo */}
              <div>
                <p className="text-sm font-medium mb-2">Global Site Photo</p>
                {overview.globalPhoto ? (
                  <div className="space-y-2">
                    <img src={overview.globalPhoto.url} alt="Global" className="w-full rounded-lg" />
                    <div className="flex gap-2">
                      <Button variant="outline" size="sm" onClick={() => startCamera('global')} className="flex-1">
                        <Camera className="h-4 w-4 mr-2" />
                        Retake
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => openGallery('global')} className="flex-1">
                        <ImagePlus className="h-4 w-4 mr-2" />
                        Choose
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <Button onClick={() => startCamera('global')} className="flex-1 h-32">
                      <Camera className="h-8 w-8 mr-2" />
                      Take Photo
                    </Button>
                    <Button variant="outline" onClick={() => openGallery('global')} className="flex-1 h-32">
                      <ImagePlus className="h-8 w-8 mr-2" />
                      Add Photo
                    </Button>
                  </div>
                )}
              </div>

              {/* Contractor Photo */}
              <div>
                <p className="text-sm font-medium mb-2">Contractor Name Board</p>
                {overview.contractorPhoto ? (
                  <div className="space-y-2">
                    <img src={overview.contractorPhoto.url} alt="Contractor" className="w-full rounded-lg" />
                    <div className="flex gap-2">
                      <Button variant="outline" size="sm" onClick={() => startCamera('contractor')} className="flex-1">
                        <Camera className="h-4 w-4 mr-2" />
                        Retake
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => openGallery('contractor')} className="flex-1">
                        <ImagePlus className="h-4 w-4 mr-2" />
                        Choose
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <Button onClick={() => startCamera('contractor')} className="flex-1 h-32">
                      <Camera className="h-8 w-8 mr-2" />
                      Take Photo
                    </Button>
                    <Button variant="outline" onClick={() => openGallery('contractor')} className="flex-1 h-32">
                      <ImagePlus className="h-8 w-8 mr-2" />
                      Add Photo
                    </Button>
                  </div>
                )}
              </div>

              {/* AI Intro Text Placeholder */}
              {overview.aiIntroText && (
                <div className="p-4 rounded-lg bg-blue-50 dark:bg-blue-950/20 border">
                  <p className="text-sm font-medium mb-2">AI Generated Introduction</p>
                  {(aiLanguage === 'nl' || aiLanguage === 'both') && (
                    <p className="text-sm mb-2">🇳🇱 {overview.aiIntroText.nl}</p>
                  )}
                  {(aiLanguage === 'fr' || aiLanguage === 'both') && (
                    <p className="text-sm">🇫🇷 {overview.aiIntroText.fr}</p>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardHeader>
              <CardTitle>Take 10 Photos of the Site</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Add Photo Buttons */}
              {sitePhotos.length < 10 && (
                <div className="flex gap-2">
                  <Button onClick={() => startCamera('site')} className="flex-1 h-24">
                    <Camera className="h-6 w-6 mr-2" />
                    Take Photo
                  </Button>
                  <Button variant="outline" onClick={() => openGallery('site')} className="flex-1 h-24">
                    <ImagePlus className="h-6 w-6 mr-2" />
                    Add Photo
                  </Button>
                </div>
              )}

              {/* Photo List Placeholder */}
              {sitePhotos.map((photo, index) => (
                <div key={photo.id} className="border rounded-lg p-4">
                  <p className="text-sm font-medium mb-2">Photo {index + 1}</p>
                  <img src={photo.url} alt={`Site ${index + 1}`} className="w-full rounded-lg" />
                  {/* AI hazards will go here */}
                </div>
              ))}
            </CardContent>
          </Card>
        )}
      </div>

      {/* Navigation Footer */}
      <div className="fixed bottom-0 left-0 right-0 bg-background border-t p-4">
        <div className="flex gap-2">
          {currentPage === 1 && (
            <Button variant="outline" onClick={() => setCurrentPage(0)}>
              <ChevronLeft className="h-4 w-4 mr-2" />
              Back
            </Button>
          )}
          {currentPage === 0 && overview.globalPhoto && overview.contractorPhoto && (
            <Button onClick={() => setCurrentPage(1)} className="flex-1">
              Next
              <ChevronRight className="h-4 w-4 ml-2" />
            </Button>
          )}
          {currentPage === 1 && sitePhotos.length > 0 && (
            <Button onClick={() => {}} className="flex-1">
              <Check className="h-4 w-4 mr-2" />
              Submit Survey
            </Button>
          )}
        </div>
      </div>

      {/* Camera Modal */}
      {showCamera && (
        <div className="fixed inset-0 z-50 bg-black flex flex-col">
          <div className="flex-1 relative">
            <video
              ref={videoRef}
              className="w-full h-full object-cover"
              playsInline
              autoPlay
              muted
            />
          </div>
          <div className="p-6 bg-gradient-to-t from-black/80 to-transparent">
            <div className="flex items-center justify-center gap-4">
              <Button size="lg" variant="destructive" onClick={stopCamera} className="w-16 h-16 rounded-full">
                <X className="h-6 w-6" />
              </Button>
              <Button size="lg" onClick={capturePhoto} className="w-20 h-20 rounded-full bg-white hover:bg-gray-200">
                <div className="w-16 h-16 rounded-full border-4 border-black" />
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Hidden canvas for photo capture */}
      <canvas ref={canvasRef} className="hidden" />
      
      {/* Hidden file input for gallery */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleFileSelect}
      />
    </div>
  );
}
