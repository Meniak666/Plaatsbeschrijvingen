import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { useToast } from "@/hooks/use-toast";
import { Plus, FolderOpen, Trash2, Check, ChevronsUpDown, X } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useLocation } from "wouter";
import { cn } from "@/lib/utils";
import type { LocationSurvey, LocationTemplate, InsertLocationSurvey, Project } from "@shared/schema";

const surveyFormSchema = z.object({
  name: z.string().min(1, "Name is required"),
  templateId: z.string().optional(),
  projectId: z.string().min(1, "Please select a project"),
  locations: z.array(z.string().min(1, "Location name required")).optional(),
});

export default function LocationSurveysPage() {
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [projectPopoverOpen, setProjectPopoverOpen] = useState(false);
  const [newLocationInput, setNewLocationInput] = useState("");

  const { data: surveysResponse, isLoading } = useQuery<{ data: LocationSurvey[], total: number, page: number, totalPages: number }>({
    queryKey: ["/api/location-surveys"],
  });
  
  const surveys = surveysResponse?.data || [];

  const { data: templates = [] } = useQuery<LocationTemplate[]>({
    queryKey: ["/api/location-templates"],
  });

  const { data: projectsResponse } = useQuery<{ data: Project[], total: number }>({
    queryKey: ["/api/projects"],
  });
  
  const projects = projectsResponse?.data || [];

  const createSurveyMutation = useMutation({
    mutationFn: async (data: InsertLocationSurvey): Promise<LocationSurvey> => {
      const response = await apiRequest("POST", "/api/location-surveys", data);
      return response.json();
    },
    onSuccess: (newSurvey: LocationSurvey) => {
      queryClient.invalidateQueries({ queryKey: ["/api/location-surveys"] });
      setCreateDialogOpen(false);
      toast({ title: "Survey created successfully" });
      setLocation(`/location-surveys/${newSurvey.id}`);
    },
  });

  const deleteSurveyMutation = useMutation({
    mutationFn: async (id: string) => {
      return await apiRequest("DELETE", `/api/location-surveys/${id}`, {});
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/location-surveys"] });
      toast({ title: "Survey deleted successfully" });
    },
  });

  const createForm = useForm<z.infer<typeof surveyFormSchema>>({
    resolver: zodResolver(surveyFormSchema),
    defaultValues: { name: "", templateId: "", projectId: "", locations: [] },
  });

  const selectedProjectId = createForm.watch("projectId");
  const selectedProject = projects.find((p) => p.id === selectedProjectId);

  const onCreateSurvey = (data: z.infer<typeof surveyFormSchema>) => {
    // Must have either a template or locations
    if (!data.templateId && (!data.locations || data.locations.length === 0)) {
      toast({ title: "Error", description: "Select a template or add at least one location", variant: "destructive" });
      return;
    }
    // conductedBy will be filled by the backend from authenticated user
    // clientId will be auto-populated from the selected project
    const surveyData = {
      ...data,
      clientId: selectedProject?.clientId,
    };
    createSurveyMutation.mutate(surveyData as InsertLocationSurvey);
  };

  if (isLoading) {
    return <div className="flex items-center justify-center h-full" data-testid="text-loading">Loading surveys...</div>;
  }

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-3xl font-bold" data-testid="text-page-title">Location Surveys</h1>
          <p className="text-muted-foreground" data-testid="text-page-description">
            Conduct surveys with photos and descriptions for each location
          </p>
        </div>
        <Button onClick={() => setCreateDialogOpen(true)} data-testid="button-create-survey">
          <Plus className="h-4 w-4 mr-2" />
          New Survey
        </Button>
      </div>

      {templates.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-16">
            <FolderOpen className="h-16 w-16 text-muted-foreground mb-4" />
            <p className="text-lg font-semibold mb-2" data-testid="text-no-templates">No location templates</p>
            <p className="text-muted-foreground mb-4" data-testid="text-no-templates-description">
              Create a location template first before creating surveys
            </p>
            <Button onClick={() => setLocation("/location-templates")} data-testid="button-go-to-templates">
              Go to Templates
            </Button>
          </CardContent>
        </Card>
      ) : surveys.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-16">
            <FolderOpen className="h-16 w-16 text-muted-foreground mb-4" />
            <p className="text-lg font-semibold mb-2" data-testid="text-no-surveys">No surveys yet</p>
            <p className="text-muted-foreground mb-4" data-testid="text-no-surveys-description">
              Create your first location survey to get started
            </p>
            <Button onClick={() => setCreateDialogOpen(true)} data-testid="button-create-first-survey">
              <Plus className="h-4 w-4 mr-2" />
              Create Survey
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {surveys.map((survey) => (
            <Card
              key={survey.id}
              className="cursor-pointer hover-elevate"
              onClick={() => setLocation(`/location-surveys/${survey.id}`)}
              data-testid={`card-survey-${survey.id}`}
            >
              <CardHeader>
                <CardTitle data-testid={`text-survey-name-${survey.id}`}>{survey.name}</CardTitle>
                <CardDescription data-testid={`text-survey-date-${survey.id}`}>
                  By {survey.conductedBy} • {new Date(survey.createdAt).toLocaleDateString()}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="flex justify-end">
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (confirm(`Delete survey "${survey.name}"?`)) {
                        deleteSurveyMutation.mutate(survey.id);
                      }
                    }}
                    data-testid={`button-delete-survey-${survey.id}`}
                  >
                    <Trash2 className="h-4 w-4 mr-2" />
                    Delete
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle data-testid="text-create-survey-title">Create Location Survey</DialogTitle>
            <DialogDescription data-testid="text-create-survey-description">
              Create a new survey from a template or add locations manually.
            </DialogDescription>
          </DialogHeader>
          <Form {...createForm}>
            <form onSubmit={createForm.handleSubmit(onCreateSurvey)} className="space-y-4">
              <FormField
                control={createForm.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Survey Name</FormLabel>
                    <FormControl>
                      <Input {...field} placeholder="e.g., Office Safety Inspection - Jan 2024" data-testid="input-survey-name" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={createForm.control}
                name="projectId"
                render={({ field }) => (
                  <FormItem className="flex flex-col">
                    <FormLabel>Project</FormLabel>
                    <Popover open={projectPopoverOpen} onOpenChange={setProjectPopoverOpen}>
                      <PopoverTrigger asChild>
                        <FormControl>
                          <Button
                            variant="outline"
                            role="combobox"
                            aria-expanded={projectPopoverOpen}
                            className={cn(
                              "justify-between",
                              !field.value && "text-muted-foreground"
                            )}
                            data-testid="select-project"
                          >
                            {field.value
                              ? projects.find((project) => project.id === field.value)?.name
                              : "Select a project"}
                            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                          </Button>
                        </FormControl>
                      </PopoverTrigger>
                      <PopoverContent className="w-[400px] p-0">
                        <Command>
                          <CommandInput placeholder="Search projects..." data-testid="input-search-project" />
                          <CommandList>
                            <CommandEmpty>No project found.</CommandEmpty>
                            <CommandGroup>
                              {projects.map((project) => (
                                <CommandItem
                                  key={project.id}
                                  value={project.name}
                                  onSelect={() => {
                                    field.onChange(project.id);
                                    setProjectPopoverOpen(false);
                                  }}
                                  data-testid={`option-project-${project.id}`}
                                >
                                  <Check
                                    className={cn(
                                      "mr-2 h-4 w-4",
                                      project.id === field.value ? "opacity-100" : "opacity-0"
                                    )}
                                  />
                                  {project.name}
                                </CommandItem>
                              ))}
                            </CommandGroup>
                          </CommandList>
                        </Command>
                      </PopoverContent>
                    </Popover>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={createForm.control}
                name="templateId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Template (Optional)</FormLabel>
                    <Select onValueChange={field.onChange} defaultValue={field.value || ""}>
                      <FormControl>
                        <SelectTrigger data-testid="select-template">
                          <SelectValue placeholder="Select a template or add locations below" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {templates.map((template) => (
                          <SelectItem key={template.id} value={template.id} data-testid={`option-template-${template.id}`}>
                            {template.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={createForm.control}
                name="locations"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Locations</FormLabel>
                    <div className="space-y-2">
                      <div className="flex gap-2">
                        <Input 
                          placeholder="Add location (e.g., Main Entrance)"
                          value={newLocationInput}
                          onChange={(e) => setNewLocationInput(e.target.value)}
                          onKeyPress={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              if (newLocationInput.trim()) {
                                const current = field.value || [];
                                field.onChange([...current, newLocationInput.trim()]);
                                setNewLocationInput("");
                              }
                            }
                          }}
                          data-testid="input-location-name"
                        />
                        <Button 
                          type="button" 
                          size="sm"
                          onClick={() => {
                            if (newLocationInput.trim()) {
                              const current = field.value || [];
                              field.onChange([...current, newLocationInput.trim()]);
                              setNewLocationInput("");
                            }
                          }}
                          data-testid="button-add-location"
                        >
                          <Plus className="h-4 w-4" />
                        </Button>
                      </div>
                      {field.value && field.value.length > 0 && (
                        <div className="space-y-1">
                          {field.value.map((location, idx) => (
                            <div key={idx} className="flex items-center justify-between bg-muted p-2 rounded text-sm" data-testid={`item-location-${idx}`}>
                              <span>{location}</span>
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() => {
                                  const current = field.value || [];
                                  field.onChange(current.filter((_, i) => i !== idx));
                                }}
                                data-testid={`button-remove-location-${idx}`}
                              >
                                <X className="h-3 w-3" />
                              </Button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <DialogFooter>
                <Button type="submit" disabled={createSurveyMutation.isPending} data-testid="button-submit-create-survey">
                  {createSurveyMutation.isPending ? "Creating..." : "Create Survey"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
