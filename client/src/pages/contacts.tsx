import { useState, useRef, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Plus, Users, Mail, Phone, Briefcase, Edit, Trash2, Building2, Upload, Download, CheckCircle2, XCircle, AlertCircle, Eye } from "lucide-react";
import Papa from "papaparse";
import { useTranslation } from "react-i18next";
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

type DuplicateMatch = {
  contact: Contact;
  matchType: 'name' | 'email' | 'phone';
  similarity: number;
};

export default function Contacts() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [editingContact, setEditingContact] = useState<Contact | null>(null);
  const [deleteContact, setDeleteContact] = useState<Contact | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [parsedContacts, setParsedContacts] = useState<ParsedContact[]>([]);
  const [duplicates, setDuplicates] = useState<DuplicateMatch[]>([]);
  const [checkingDuplicates, setCheckingDuplicates] = useState(false);
  const [viewingContact, setViewingContact] = useState<Contact | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  const { data: contactsResponse, isLoading } = useQuery<{ data: ContactWithClient[], total: number, page: number, limit: number, totalPages: number }>({
    queryKey: ["/api/contacts"],
  });

  const contacts = contactsResponse?.data;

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
      toast({ title: t("contacts.contactCreated") });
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
      toast({ title: t("contacts.contactUpdated") });
      setOpen(false);
      setEditingContact(null);
      form.reset();
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiRequest("DELETE", `/api/contacts/${id}`, {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/contacts"] });
      toast({ title: t("contacts.contactDeleted") });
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
        title: t("contacts.importCompleted"),
        description: `${result.imported} ${t("contacts.contactsImported")}${result.failed > 0 ? `, ${result.failed} ${t("contacts.failed")}` : ""}`,
      });
      setImportOpen(false);
      setParsedContacts([]);
    },
    onError: async (error: any) => {
      // Extract detailed error information from the response
      let errorDetails = t("contacts.importError");
      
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
        title: t("contacts.importFailed"),
        description: errorDetails,
        variant: "destructive",
      });
    },
  });

  // Check for duplicates with debouncing
  useEffect(() => {
    const name = form.watch("name");
    const email = form.watch("email");
    const phone = form.watch("phone");

    // Check if there's any meaningful input to check
    const hasName = name && name.trim().length >= 3;
    const hasEmail = email && email.trim().length > 0;
    const hasPhone = phone && phone.trim().length > 0;

    // Only check if at least one field has meaningful input
    if (!hasName && !hasEmail && !hasPhone) {
      setDuplicates([]);
      return;
    }

    const timeoutId = setTimeout(async () => {
      setCheckingDuplicates(true);
      try {
        const response = await apiRequest("POST", "/api/contacts/check-duplicates", {
          name: hasName ? name.trim() : undefined,
          email: hasEmail ? email.trim() : undefined,
          phone: hasPhone ? phone.trim() : undefined,
          excludeId: editingContact?.id || undefined,
        });
        const matches = await response.json();
        setDuplicates(matches);
      } catch (error) {
        console.error("Failed to check duplicates:", error);
        setDuplicates([]);
        toast({
          title: "Duplicate Check Failed",
          description: "Unable to check for duplicate contacts. Please try again.",
          variant: "destructive",
        });
      } finally {
        setCheckingDuplicates(false);
      }
    }, 500); // 500ms debounce

    return () => clearTimeout(timeoutId);
  }, [form.watch("name"), form.watch("email"), form.watch("phone"), editingContact?.id, toast]);

  const onSubmit = (data: InsertContact) => {
    // Convert empty strings to undefined for optional fields
    const cleanedData = {
      ...data,
      clientId: data.clientId || undefined,
      email: data.email || undefined,
      phone: data.phone || undefined,
      role: data.role || undefined,
    };
    
    if (editingContact) {
      updateMutation.mutate({ id: editingContact.id, data: cleanedData });
    } else {
      createMutation.mutate(cleanedData);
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
      errors.push(t("contacts.nameRequired"));
    }
    
    if (!contact.email?.trim()) {
      errors.push(t("contacts.emailRequired"));
    } else if (!validateEmail(contact.email)) {
      errors.push(t("contacts.invalidEmail"));
    }
    
    // Check for client ID or client name
    const hasClientId = contact.clientId?.trim();
    const hasClientName = contact.clientName?.trim();
    
    if (!hasClientId && !hasClientName) {
      errors.push(t("contacts.clientRequired"));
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
        errors.push(`${t("contacts.noClientFound")} "${contact.clientName}"`);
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
              validated[index].errors.push(`${t("contacts.duplicateEmail")} (${t("contacts.appears")} ${indices.length} ${t("contacts.times")})`);
              validated[index].isValid = false;
            });
          }
        });
        
        setParsedContacts(validated);
      },
      error: () => {
        toast({
          title: t("contacts.parseError"),
          description: t("contacts.parseErrorDesc"),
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
        title: t("contacts.noValidContacts"),
        description: t("contacts.fixErrors"),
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
              {t("contacts.title")}
            </h1>
            <p className="text-muted-foreground mt-2">
              {t("contacts.description")}
            </p>
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={() => setImportOpen(true)}
              data-testid="button-import-csv"
            >
              <Upload className="h-4 w-4 mr-2" />
              {t("contacts.importCSV")}
            </Button>
            <Dialog open={open} onOpenChange={setOpen}>
              <DialogTrigger asChild>
                <Button onClick={handleNew} data-testid="button-new-contact">
                  <Plus className="h-4 w-4 mr-2" />
                  {t("contacts.addContact")}
                </Button>
              </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>
                  {editingContact ? t("contacts.editContact") : t("contacts.newContact")}
                </DialogTitle>
                <DialogDescription>
                  {editingContact
                    ? t("contacts.updateDesc")
                    : t("contacts.createDesc")}
                </DialogDescription>
              </DialogHeader>
              <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                  <FormField
                    control={form.control}
                    name="clientId"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t("contacts.client")}</FormLabel>
                        <Select onValueChange={field.onChange} value={field.value || ""}>
                          <FormControl>
                            <SelectTrigger data-testid="select-client">
                              <SelectValue placeholder={t("contacts.selectClient")} />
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
                        <FormLabel>{t("common.name")}</FormLabel>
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
                        <FormLabel>{t("common.email")}</FormLabel>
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
                        <FormLabel>{t("common.phone")}</FormLabel>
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
                        <FormLabel>{t("contacts.role")}</FormLabel>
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
                  
                  {/* Duplicate Warning */}
                  {(checkingDuplicates || duplicates.length > 0) && (
                    <Card className="border-amber-500 bg-amber-50 dark:bg-amber-950/20" data-testid="card-duplicate-warning">
                      <CardHeader className="pb-3">
                        <div className="flex items-center gap-2">
                          <AlertCircle className="h-5 w-5 text-amber-600" />
                          <CardTitle className="text-base">
                            {checkingDuplicates 
                              ? "Checking for duplicates..." 
                              : `${duplicates.length} Similar Contact${duplicates.length > 1 ? 's' : ''} Found`}
                          </CardTitle>
                        </div>
                      </CardHeader>
                      {duplicates.length > 0 && (
                        <CardContent className="space-y-2">
                          {duplicates.map((match, idx) => (
                            <div 
                              key={match.contact.id} 
                              className="flex items-start justify-between p-3 bg-white dark:bg-gray-900 rounded-md border"
                              data-testid={`duplicate-match-${idx}`}
                            >
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2 mb-1">
                                  <span className="font-medium">{match.contact.name}</span>
                                  <Badge variant={match.matchType === 'email' || match.matchType === 'phone' ? 'destructive' : 'secondary'} className="text-xs">
                                    {match.matchType === 'email' && 'Same Email'}
                                    {match.matchType === 'phone' && 'Same Phone'}
                                    {match.matchType === 'name' && `${match.similarity}% match`}
                                  </Badge>
                                </div>
                                <div className="text-sm text-muted-foreground space-y-1">
                                  {match.contact.role && (
                                    <div className="flex items-center gap-1">
                                      <Briefcase className="h-3 w-3" />
                                      {match.contact.role}
                                    </div>
                                  )}
                                  {match.contact.email && (
                                    <div className="flex items-center gap-1">
                                      <Mail className="h-3 w-3" />
                                      {match.contact.email}
                                    </div>
                                  )}
                                  {match.contact.phone && (
                                    <div className="flex items-center gap-1">
                                      <Phone className="h-3 w-3" />
                                      {match.contact.phone}
                                    </div>
                                  )}
                                </div>
                              </div>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => setViewingContact(match.contact)}
                                data-testid={`button-view-duplicate-${idx}`}
                              >
                                <Eye className="h-4 w-4 mr-1" />
                                View
                              </Button>
                            </div>
                          ))}
                          <p className="text-xs text-muted-foreground pt-2">
                            If this is a different person, you can continue creating this contact. Otherwise, consider using the existing contact.
                          </p>
                        </CardContent>
                      )}
                    </Card>
                  )}
                  
                  <DialogFooter>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setOpen(false);
                        setEditingContact(null);
                        setDuplicates([]);
                        form.reset();
                      }}
                      data-testid="button-cancel"
                    >
                      {t("common.cancel")}
                    </Button>
                    <Button
                      type="submit"
                      disabled={createMutation.isPending || updateMutation.isPending}
                      data-testid="button-save-contact"
                    >
                      {createMutation.isPending || updateMutation.isPending
                        ? t("common.saving")
                        : (duplicates.length > 0 ? "Create Anyway" : t("common.save"))}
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
            <h3 className="text-xl font-semibold mb-2">{t("contacts.noContacts")}</h3>
            <p className="text-muted-foreground">
              {t("contacts.noContactsDesc")}
            </p>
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
              <AlertDialogTitle>{t("contacts.deleteContact")}</AlertDialogTitle>
              <AlertDialogDescription>
                {t("contacts.deleteConfirm")} {deleteContact?.name}? {t("contacts.deleteConfirmDesc")}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel data-testid="button-cancel-delete">
                {t("common.cancel")}
              </AlertDialogCancel>
              <AlertDialogAction
                onClick={() => deleteContact && deleteMutation.mutate(deleteContact.id)}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                data-testid="button-confirm-delete"
              >
                {t("common.delete")}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        <Dialog open={importOpen} onOpenChange={setImportOpen}>
          <DialogContent className="max-w-4xl max-h-[90vh] flex flex-col">
            <DialogHeader>
              <DialogTitle>{t("contacts.importTitle")}</DialogTitle>
              <DialogDescription>
                {t("contacts.importDesc")}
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
                {t("contacts.uploadCSV")}
              </Button>
              <Button
                onClick={downloadTemplate}
                variant="outline"
                data-testid="button-download-template"
              >
                <Download className="h-4 w-4 mr-2" />
                {t("contacts.downloadTemplate")}
              </Button>
            </div>

            {parsedContacts.length > 0 && (
              <>
                <div className="flex-1 overflow-auto border rounded-md">
                  <table className="w-full text-sm">
                    <thead className="bg-muted sticky top-0">
                      <tr>
                        <th className="p-2 text-left font-medium">{t("contacts.status")}</th>
                        <th className="p-2 text-left font-medium">{t("common.name")}</th>
                        <th className="p-2 text-left font-medium">{t("common.email")}</th>
                        <th className="p-2 text-left font-medium">{t("common.phone")}</th>
                        <th className="p-2 text-left font-medium">{t("contacts.role")}</th>
                        <th className="p-2 text-left font-medium">{t("contacts.client")}</th>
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
                      <p className="font-medium text-destructive mb-1">{t("contacts.validationErrors")}:</p>
                      <ul className="list-disc list-inside space-y-1 text-muted-foreground">
                        {parsedContacts
                          .filter((c) => !c.isValid)
                          .flatMap((c, idx) =>
                            c.errors.map((error, errIdx) => (
                              <li key={`${idx}-${errIdx}`}>
                                {t("contacts.row")} {parsedContacts.indexOf(c) + 1}: {error}
                              </li>
                            ))
                          )}
                      </ul>
                    </div>
                  </div>
                )}
                
                <div className="flex items-center justify-between pt-4 border-t">
                  <div className="text-sm text-muted-foreground">
                    {parsedContacts.filter((c) => c.isValid).length} {t("contacts.of")}{" "}
                    {parsedContacts.length} {t("contacts.readyToImport")}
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
                      {t("common.cancel")}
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
                        ? t("contacts.importing")
                        : `${t("contacts.import")} ${parsedContacts.filter((c) => c.isValid).length} ${t("contacts.contacts")}`}
                    </Button>
                  </div>
                </div>
              </>
            )}
          </DialogContent>
        </Dialog>

        {/* View Existing Contact Dialog */}
        <Dialog open={!!viewingContact} onOpenChange={() => setViewingContact(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Existing Contact Details</DialogTitle>
              <DialogDescription>
                This contact already exists in the system.
              </DialogDescription>
            </DialogHeader>
            {viewingContact && (
              <div className="space-y-4">
                <div className="flex items-center gap-4">
                  <Avatar className="h-16 w-16">
                    <AvatarFallback className="bg-primary text-primary-foreground font-semibold text-lg">
                      {getInitials(viewingContact.name)}
                    </AvatarFallback>
                  </Avatar>
                  <div>
                    <h3 className="text-lg font-semibold">{viewingContact.name}</h3>
                    {viewingContact.role && (
                      <p className="text-sm text-muted-foreground">{viewingContact.role}</p>
                    )}
                  </div>
                </div>
                <div className="space-y-3 pt-2">
                  {viewingContact.email && (
                    <div className="flex items-center gap-3">
                      <Mail className="h-4 w-4 text-muted-foreground" />
                      <span>{viewingContact.email}</span>
                    </div>
                  )}
                  {viewingContact.phone && (
                    <div className="flex items-center gap-3">
                      <Phone className="h-4 w-4 text-muted-foreground" />
                      <span>{viewingContact.phone}</span>
                    </div>
                  )}
                  {viewingContact.clientId && (
                    <div className="flex items-center gap-3">
                      <Building2 className="h-4 w-4 text-muted-foreground" />
                      <span>{clients?.find(c => c.id === viewingContact.clientId)?.name || 'Unknown Client'}</span>
                    </div>
                  )}
                </div>
              </div>
            )}
            <DialogFooter>
              <Button onClick={() => setViewingContact(null)} data-testid="button-close-view-contact">
                Close
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
}
