import { useState, useRef } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Plus, Users, Mail, Phone, Briefcase, Edit, Trash2, Building2, Upload, Download, CheckCircle2, XCircle, AlertCircle } from "lucide-react";
import Papa from "papaparse";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { insertContactSchema, type Contact, type InsertContact, type Client } from "@shared/schema";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Skeleton } from "@/components/ui/skeleton";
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
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";

type ContactWithClient = Contact & { client?: Client };

type ParsedContact = {
  name: string;
  email: string;
  phone: string;
  role: string;
  clientId?: string;
  clientName?: string;
  errors: string[];
  isValid: boolean;
};

export default function Contacts() {
  const [open, setOpen] = useState(false);
  const [editingContact, setEditingContact] = useState<Contact | null>(null);
  const [deleteContact, setDeleteContact] = useState<Contact | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [parsedContacts, setParsedContacts] = useState<ParsedContact[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  const { data: contacts, isLoading } = useQuery<ContactWithClient[]>({
    queryKey: ["/api/contacts"],
  });

  const { data: clients } = useQuery<Client[]>({
    queryKey: ["/api/clients"],
  });

  const form = useForm<InsertContact>({
    resolver: zodResolver(insertContactSchema),
    defaultValues: {
      clientId: "",
      name: "",
      email: "",
      phone: "",
      role: "",
    },
  });

  const createMutation = useMutation({
    mutationFn: (data: InsertContact) => apiRequest("POST", "/api/contacts", data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/contacts"] });
      toast({ title: "Contact created successfully" });
      setOpen(false);
      setEditingContact(null);
      form.reset();
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: InsertContact }) =>
      apiRequest("PATCH", `/api/contacts/${id}`, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/contacts"] });
      toast({ title: "Contact updated successfully" });
      setOpen(false);
      setEditingContact(null);
      form.reset();
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiRequest("DELETE", `/api/contacts/${id}`, {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/contacts"] });
      toast({ title: "Contact deleted successfully" });
      setDeleteContact(null);
    },
  });

  const importMutation = useMutation({
    mutationFn: async (contacts: ParsedContact[]) => {
      const response = await apiRequest("POST", "/api/contacts/import", { contacts });
      return response.json();
    },
    onSuccess: (result: { imported: number; failed: number; errors: string[] }) => {
      queryClient.invalidateQueries({ queryKey: ["/api/contacts"] });
      toast({
        title: "Import completed",
        description: `${result.imported} contacts imported successfully${result.failed > 0 ? `, ${result.failed} failed` : ""}`,
      });
      setImportOpen(false);
      setParsedContacts([]);
    },
    onError: async (error: any) => {
      // Extract detailed error information from the response
      let errorDetails = "There was an error importing contacts";
      
      try {
        // apiRequest throws an Error with message format: "STATUS: RESPONSE_TEXT"
        if (error && error.message) {
          const message = error.message;
          // Try to parse the response text which should be JSON
          const jsonStart = message.indexOf('{');
          if (jsonStart !== -1) {
            const jsonText = message.substring(jsonStart);
            const parsed = JSON.parse(jsonText);
            
            // Check if it's our expected error format from backend
            if (parsed.imported !== undefined && parsed.failed !== undefined && parsed.errors) {
              const errorList = parsed.errors || [];
              if (errorList.length > 0) {
                errorDetails = errorList.join(". ");
              }
            } else if (parsed.error) {
              errorDetails = typeof parsed.error === 'string' ? parsed.error : JSON.stringify(parsed.error);
            }
          } else {
            // Fallback to the full error message
            errorDetails = message;
          }
        }
      } catch (e) {
        // Fallback to generic error if parsing fails
        if (error && error.message) {
          errorDetails = error.message;
        }
      }
      
      toast({
        title: "Import failed",
        description: errorDetails,
        variant: "destructive",
      });
    },
  });

  const onSubmit = (data: InsertContact) => {
    if (editingContact) {
      updateMutation.mutate({ id: editingContact.id, data });
    } else {
      createMutation.mutate(data);
    }
  };

  const handleEdit = (contact: Contact) => {
    setEditingContact(contact);
    form.reset({
      clientId: contact.clientId || "",
      name: contact.name,
      email: contact.email || "",
      phone: contact.phone || "",
      role: contact.role || "",
    });
    setOpen(true);
  };

  const handleNew = () => {
    setEditingContact(null);
    form.reset();
    setOpen(true);
  };

  const getInitials = (name: string) => {
    return name
      .split(" ")
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .slice(0, 2);
  };

  const validateEmail = (email: string): boolean => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  };

  const validateContact = (contact: any, index: number): ParsedContact => {
    const errors: string[] = [];
    
    if (!contact.name?.trim()) {
      errors.push("Name is required");
    }
    
    if (!contact.email?.trim()) {
      errors.push("Email is required");
    } else if (!validateEmail(contact.email)) {
      errors.push("Invalid email format");
    }
    
    // Check for client ID or client name
    const hasClientId = contact.clientId?.trim();
    const hasClientName = contact.clientName?.trim();
    
    if (!hasClientId && !hasClientName) {
      errors.push("Either clientId or clientName is required");
    }
    
    // If client name is provided, try to find matching client
    let resolvedClientId = contact.clientId;
    if (hasClientName && clients) {
      const matchingClient = clients.find(
        (c) => c.name.toLowerCase() === contact.clientName.toLowerCase()
      );
      if (matchingClient) {
        resolvedClientId = matchingClient.id;
      } else {
        errors.push(`No client found with name "${contact.clientName}"`);
      }
    }
    
    return {
      name: contact.name || "",
      email: contact.email || "",
      phone: contact.phone || "",
      role: contact.role || "",
      clientId: resolvedClientId,
      clientName: contact.clientName,
      errors,
      isValid: errors.length === 0,
    };
  };

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        const validated = results.data.map((contact, index) => 
          validateContact(contact, index)
        );
        
        // Check for duplicates within CSV only
        // Backend will handle checking against existing database contacts
        const emailCounts = new Map<string, number[]>();
        validated.forEach((contact, index) => {
          if (contact.email) {
            const email = contact.email.toLowerCase();
            if (!emailCounts.has(email)) {
              emailCounts.set(email, []);
            }
            emailCounts.get(email)!.push(index);
          }
        });
        
        // Mark duplicates within CSV
        emailCounts.forEach((indices, email) => {
          if (indices.length > 1) {
            indices.forEach((index) => {
              validated[index].errors.push(`Duplicate email in CSV (appears ${indices.length} times)`);
              validated[index].isValid = false;
            });
          }
        });
        
        setParsedContacts(validated);
      },
      error: () => {
        toast({
          title: "Parse error",
          description: "Failed to parse CSV file",
          variant: "destructive",
        });
      },
    });
    
    // Reset file input
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const downloadTemplate = () => {
    const template = [
      ["name", "email", "phone", "role", "clientName"],
      ["John Doe", "john@example.com", "555-0100", "Safety Officer", "Acme Corp"],
      ["Jane Smith", "jane@example.com", "555-0101", "Manager", "Tech Solutions"],
    ];
    
    const csv = Papa.unparse(template);
    const blob = new Blob([csv], { type: "text/csv" });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "contacts_template.csv";
    link.click();
    window.URL.revokeObjectURL(url);
  };

  const handleImport = () => {
    const validContacts = parsedContacts.filter((c) => c.isValid);
    if (validContacts.length === 0) {
      toast({
        title: "No valid contacts",
        description: "Please fix validation errors before importing",
        variant: "destructive",
      });
      return;
    }
    
    importMutation.mutate(validContacts);
  };

  return (
    <div className="flex-1 overflow-auto">
      <div className="max-w-7xl mx-auto p-6 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-4xl font-semibold" data-testid="text-page-title">
              Contacts
            </h1>
            <p className="text-muted-foreground mt-2">
              Manage contacts across all clients
            </p>
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={() => setImportOpen(true)}
              data-testid="button-import-csv"
            >
              <Upload className="h-4 w-4 mr-2" />
              Import CSV
            </Button>
            <Dialog open={open} onOpenChange={setOpen}>
              <DialogTrigger asChild>
                <Button onClick={handleNew} data-testid="button-new-contact">
                  <Plus className="h-4 w-4 mr-2" />
                  Add Contact
                </Button>
              </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>
                  {editingContact ? "Edit Contact" : "Add New Contact"}
                </DialogTitle>
                <DialogDescription>
                  {editingContact
                    ? "Update the contact information"
                    : "Create a new contact person"}
                </DialogDescription>
              </DialogHeader>
              <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                  <FormField
                    control={form.control}
                    name="clientId"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Client</FormLabel>
                        <Select onValueChange={field.onChange} value={field.value || ""}>
                          <FormControl>
                            <SelectTrigger data-testid="select-client">
                              <SelectValue placeholder="Select a client" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {clients?.map((client) => (
                              <SelectItem key={client.id} value={client.id}>
                                {client.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="name"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Name</FormLabel>
                        <FormControl>
                          <Input
                            placeholder="John Doe"
                            {...field}
                            data-testid="input-contact-name"
                          />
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
                          <Input
                            type="email"
                            placeholder="john@example.com"
                            {...field}
                            value={field.value || ""}
                            data-testid="input-contact-email"
                          />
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
                          <Input
                            placeholder="(555) 123-4567"
                            {...field}
                            value={field.value || ""}
                            data-testid="input-contact-phone"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="role"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Role</FormLabel>
                        <FormControl>
                          <Input
                            placeholder="Safety Manager"
                            {...field}
                            value={field.value || ""}
                            data-testid="input-contact-role"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <DialogFooter>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setOpen(false);
                        setEditingContact(null);
                        form.reset();
                      }}
                      data-testid="button-cancel"
                    >
                      Cancel
                    </Button>
                    <Button
                      type="submit"
                      disabled={createMutation.isPending || updateMutation.isPending}
                      data-testid="button-save-contact"
                    >
                      {createMutation.isPending || updateMutation.isPending
                        ? "Saving..."
                        : editingContact
                        ? "Update Contact"
                        : "Create Contact"}
                    </Button>
                  </DialogFooter>
                </form>
              </Form>
            </DialogContent>
          </Dialog>
          </div>
        </div>

        {isLoading ? (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {[...Array(6)].map((_, i) => (
              <Card key={i}>
                <CardHeader className="flex flex-row items-center gap-4">
                  <Skeleton className="h-12 w-12 rounded-full" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-5 w-3/4" />
                    <Skeleton className="h-4 w-1/2" />
                  </div>
                </CardHeader>
              </Card>
            ))}
          </div>
        ) : contacts?.length === 0 ? (
          <Card className="p-12 text-center">
            <Users className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
            <h3 className="text-xl font-semibold mb-2">No contacts yet</h3>
            <p className="text-muted-foreground mb-6">
              Get started by adding your first contact person
            </p>
            <Button onClick={handleNew}>
              <Plus className="h-4 w-4 mr-2" />
              Add Contact
            </Button>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {contacts?.map((contact) => (
              <Card key={contact.id} className="hover-elevate" data-testid={`card-contact-${contact.id}`}>
                <CardHeader>
                  <div className="flex items-start gap-4">
                    <Avatar className="h-12 w-12">
                      <AvatarFallback className="bg-primary text-primary-foreground font-semibold">
                        {getInitials(contact.name)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <CardTitle className="text-base mb-1">{contact.name}</CardTitle>
                      {contact.role && (
                        <div className="flex items-center gap-2 text-sm text-muted-foreground mb-2">
                          <Briefcase className="h-3 w-3" />
                          <span className="truncate">{contact.role}</span>
                        </div>
                      )}
                      {contact.client && (
                        <Badge variant="secondary" className="text-xs">
                          <Building2 className="h-3 w-3 mr-1" />
                          {contact.client.name}
                        </Badge>
                      )}
                    </div>
                    <div className="flex gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleEdit(contact)}
                        className="h-8 w-8"
                        data-testid={`button-edit-${contact.id}`}
                      >
                        <Edit className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setDeleteContact(contact)}
                        className="h-8 w-8"
                        data-testid={`button-delete-${contact.id}`}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-2 text-sm">
                  {contact.email && (
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <Mail className="h-4 w-4 flex-shrink-0" />
                      <span className="truncate">{contact.email}</span>
                    </div>
                  )}
                  {contact.phone && (
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <Phone className="h-4 w-4 flex-shrink-0" />
                      <span>{contact.phone}</span>
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        <AlertDialog
          open={!!deleteContact}
          onOpenChange={() => setDeleteContact(null)}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete Contact</AlertDialogTitle>
              <AlertDialogDescription>
                Are you sure you want to delete {deleteContact?.name}? This action
                cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel data-testid="button-cancel-delete">
                Cancel
              </AlertDialogCancel>
              <AlertDialogAction
                onClick={() => deleteContact && deleteMutation.mutate(deleteContact.id)}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                data-testid="button-confirm-delete"
              >
                Delete
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        <Dialog open={importOpen} onOpenChange={setImportOpen}>
          <DialogContent className="max-w-4xl max-h-[90vh] flex flex-col">
            <DialogHeader>
              <DialogTitle>Import Contacts from CSV</DialogTitle>
              <DialogDescription>
                Upload a CSV file to import multiple contacts at once
              </DialogDescription>
            </DialogHeader>
            
            <div className="flex gap-2 mb-4">
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv"
                onChange={handleFileUpload}
                className="hidden"
                data-testid="input-csv-file"
              />
              <Button
                onClick={() => fileInputRef.current?.click()}
                variant="outline"
                data-testid="button-upload-csv"
              >
                <Upload className="h-4 w-4 mr-2" />
                Upload CSV
              </Button>
              <Button
                onClick={downloadTemplate}
                variant="outline"
                data-testid="button-download-template"
              >
                <Download className="h-4 w-4 mr-2" />
                Download Template
              </Button>
            </div>

            {parsedContacts.length > 0 && (
              <>
                <div className="flex-1 overflow-auto border rounded-md">
                  <table className="w-full text-sm">
                    <thead className="bg-muted sticky top-0">
                      <tr>
                        <th className="p-2 text-left font-medium">Status</th>
                        <th className="p-2 text-left font-medium">Name</th>
                        <th className="p-2 text-left font-medium">Email</th>
                        <th className="p-2 text-left font-medium">Phone</th>
                        <th className="p-2 text-left font-medium">Role</th>
                        <th className="p-2 text-left font-medium">Client</th>
                      </tr>
                    </thead>
                    <tbody>
                      {parsedContacts.map((contact, index) => (
                        <tr 
                          key={index} 
                          className={contact.isValid ? "" : "bg-destructive/10"}
                          data-testid={`row-parsed-contact-${index}`}
                        >
                          <td className="p-2">
                            {contact.isValid ? (
                              <CheckCircle2 className="h-4 w-4 text-success" data-testid={`icon-valid-${index}`} />
                            ) : (
                              <XCircle className="h-4 w-4 text-destructive" data-testid={`icon-invalid-${index}`} />
                            )}
                          </td>
                          <td className="p-2">{contact.name}</td>
                          <td className="p-2">{contact.email}</td>
                          <td className="p-2">{contact.phone}</td>
                          <td className="p-2">{contact.role}</td>
                          <td className="p-2">
                            {contact.clientId ? (
                              clients?.find((c) => c.id === contact.clientId)?.name ||
                              contact.clientName ||
                              "Unknown"
                            ) : (
                              <span className="text-muted-foreground">-</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                
                {parsedContacts.some((c) => !c.isValid) && (
                  <div className="flex items-start gap-2 p-3 bg-destructive/10 border border-destructive/20 rounded-md text-sm">
                    <AlertCircle className="h-4 w-4 text-destructive flex-shrink-0 mt-0.5" />
                    <div className="flex-1">
                      <p className="font-medium text-destructive mb-1">Validation Errors:</p>
                      <ul className="list-disc list-inside space-y-1 text-muted-foreground">
                        {parsedContacts
                          .filter((c) => !c.isValid)
                          .flatMap((c, idx) =>
                            c.errors.map((error, errIdx) => (
                              <li key={`${idx}-${errIdx}`}>
                                Row {parsedContacts.indexOf(c) + 1}: {error}
                              </li>
                            ))
                          )}
                      </ul>
                    </div>
                  </div>
                )}
                
                <div className="flex items-center justify-between pt-4 border-t">
                  <div className="text-sm text-muted-foreground">
                    {parsedContacts.filter((c) => c.isValid).length} of{" "}
                    {parsedContacts.length} contacts ready to import
                  </div>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      onClick={() => {
                        setImportOpen(false);
                        setParsedContacts([]);
                      }}
                      data-testid="button-cancel-import"
                    >
                      Cancel
                    </Button>
                    <Button
                      onClick={handleImport}
                      disabled={
                        importMutation.isPending ||
                        parsedContacts.filter((c) => c.isValid).length === 0
                      }
                      data-testid="button-confirm-import"
                    >
                      {importMutation.isPending
                        ? "Importing..."
                        : `Import ${parsedContacts.filter((c) => c.isValid).length} Contacts`}
                    </Button>
                  </div>
                </div>
              </>
            )}
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
}
