import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useTranslation } from "react-i18next";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { UserPlus, Mail, Trash2, Shield, LogOut, Upload, X } from "lucide-react";
import type { User, InsertUser } from "@shared/schema";

type UserFormData = {
  email: string;
  name: string;
  address?: string;
  canManageClients: boolean;
  canManageContacts: boolean;
  canManageTemplates: boolean;
  canConductSurveys: boolean;
  canManageDocuments: boolean;
  canManageUsers: boolean;
  canViewReports: boolean;
  canScheduleSurveys: boolean;
};

export default function Settings() {
  const { t, i18n } = useTranslation();

  const userFormSchema = z.object({
    email: z.string().email(t('errors.invalidEmail')),
    name: z.string().min(1, t('errors.requiredField')),
    address: z.string().optional(),
    canManageClients: z.boolean(),
    canManageContacts: z.boolean(),
    canManageTemplates: z.boolean(),
    canConductSurveys: z.boolean(),
    canManageDocuments: z.boolean(),
    canManageUsers: z.boolean(),
    canViewReports: z.boolean(),
    canScheduleSurveys: z.boolean(),
  });
  const { toast } = useToast();
  const [addUserOpen, setAddUserOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [deleteUserId, setDeleteUserId] = useState<string | null>(null);
  const [signatureFile, setSignatureFile] = useState<File | null>(null);
  const [signaturePreview, setSignaturePreview] = useState<string | null>(null);

  const { data: users, isLoading } = useQuery<User[]>({
    queryKey: ["/api/users"],
  });

  const form = useForm<UserFormData>({
    resolver: zodResolver(userFormSchema),
    defaultValues: {
      email: "",
      name: "",
      address: "",
      canManageClients: false,
      canManageContacts: false,
      canManageTemplates: false,
      canConductSurveys: true,
      canManageDocuments: false,
      canManageUsers: false,
      canViewReports: true,
      canScheduleSurveys: false,
    },
  });

  const createUserMutation = useMutation({
    mutationFn: async (data: UserFormData) => {
      const insertData: InsertUser = {
        ...data,
        invitationStatus: "pending",
      };
      await apiRequest("POST", "/api/users", insertData);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/users"] });
      toast({
        title: t('settings.users.addedTitle'),
        description: t('settings.users.addedDescription'),
      });
      setAddUserOpen(false);
      form.reset();
    },
    onError: (error: any) => {
      let errorMessage = t('settings.users.addError');
      if (error.message && error.message.includes("409")) {
        errorMessage = t('settings.users.emailExistsError');
      } else if (error.message) {
        errorMessage = error.message;
      }
      toast({
        title: t('common.error'),
        description: errorMessage,
        variant: "destructive",
      });
    },
  });

  const updateUserMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: Partial<UserFormData> }) => {
      await apiRequest("PATCH", `/api/users/${id}`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/users"] });
      toast({
        title: t('settings.users.updatedTitle'),
        description: t('settings.users.updatedDescription'),
      });
      setEditingUser(null);
    },
    onError: () => {
      toast({
        title: t('common.error'),
        description: t('settings.users.updateError'),
        variant: "destructive",
      });
    },
  });

  const deleteUserMutation = useMutation({
    mutationFn: async (id: string) => {
      await apiRequest("DELETE", `/api/users/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/users"] });
      toast({
        title: t('settings.users.deletedTitle'),
        description: t('settings.users.deletedDescription'),
      });
      setDeleteUserId(null);
    },
    onError: () => {
      toast({
        title: t('common.error'),
        description: t('settings.users.deleteError'),
        variant: "destructive",
      });
    },
  });

  const sendInviteMutation = useMutation({
    mutationFn: async (userId: string) => {
      await apiRequest("POST", `/api/users/${userId}/send-invitation`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/users"] });
      toast({
        title: t('settings.users.inviteSentTitle'),
        description: t('settings.users.inviteSentDescription'),
      });
    },
    onError: (error: any) => {
      let errorDetails = t('settings.users.inviteSendError');
      let errorSuggestion = '';
      
      try {
        const errorData = JSON.parse(error.message);
        if (errorData && errorData.message) {
          errorDetails = errorData.message;
        }
        if (errorData && errorData.suggestion) {
          errorSuggestion = errorData.suggestion || '';
        }
      } catch (parseError) {
        errorDetails = error.message || errorDetails;
      }
      
      toast({
        title: t('common.error'),
        description: errorSuggestion 
          ? `${errorDetails}\n\n${errorSuggestion}`
          : errorDetails,
        variant: "destructive",
      });
    },
  });

  const logoutMutation = useMutation({
    mutationFn: async () => {
      await apiRequest("POST", "/api/auth/logout");
    },
    onSuccess: () => {
      queryClient.clear();
      window.location.href = "/login";
    },
    onError: () => {
      toast({
        title: t('common.error'),
        description: t('settings.account.logoutError'),
        variant: "destructive",
      });
    },
  });

  const uploadSignatureMutation = useMutation({
    mutationFn: async ({ userId, file }: { userId: string; file: File }) => {
      const formData = new FormData();
      formData.append('signature', file);
      const response = await fetch(`/api/users/${userId}/signature`, {
        method: 'POST',
        body: formData,
      });
      if (!response.ok) {
        throw new Error('Failed to upload signature');
      }
      return response.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["/api/users"] });
      toast({
        title: "Signature uploaded",
        description: "Expert signature has been uploaded successfully",
      });
      setSignatureFile(null);
      setSignaturePreview(null);
      
      if (editingUser && data.signatureUrl) {
        setEditingUser({
          ...editingUser,
          signatureUrl: data.signatureUrl
        });
      }
    },
    onError: () => {
      toast({
        title: t('common.error'),
        description: "Failed to upload signature. Please try again.",
        variant: "destructive",
      });
    },
  });

  const onSubmit = (data: UserFormData) => {
    if (editingUser) {
      updateUserMutation.mutate({ id: editingUser.id, data });
    } else {
      createUserMutation.mutate(data);
    }
  };

  const handleEditUser = (user: User) => {
    setEditingUser(user);
    form.reset({
      email: user.email,
      name: user.name,
      address: user.address || "",
      canManageClients: user.canManageClients,
      canManageContacts: user.canManageContacts,
      canManageTemplates: user.canManageTemplates,
      canConductSurveys: user.canConductSurveys,
      canManageDocuments: user.canManageDocuments,
      canManageUsers: user.canManageUsers,
      canViewReports: user.canViewReports,
      canScheduleSurveys: user.canScheduleSurveys,
    });
    setAddUserOpen(true);
  };

  const handleCloseDialog = () => {
    setAddUserOpen(false);
    setEditingUser(null);
    form.reset();
    setSignatureFile(null);
    setSignaturePreview(null);
  };

  const handleSignatureChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (!file.type.startsWith('image/')) {
        toast({
          title: t('common.error'),
          description: "Please select an image file",
          variant: "destructive",
        });
        return;
      }
      setSignatureFile(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setSignaturePreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSignatureUpload = () => {
    if (editingUser && signatureFile) {
      uploadSignatureMutation.mutate({ userId: editingUser.id, file: signatureFile });
    }
  };

  const handleSignatureRemove = () => {
    setSignatureFile(null);
    setSignaturePreview(null);
  };

  const permissionLabels = [
    { key: "canManageClients" as const, labelKey: "settings.permissions.manageClients", descriptionKey: "settings.permissions.manageClientsDesc" },
    { key: "canManageContacts" as const, labelKey: "settings.permissions.manageContacts", descriptionKey: "settings.permissions.manageContactsDesc" },
    { key: "canManageTemplates" as const, labelKey: "settings.permissions.manageTemplates", descriptionKey: "settings.permissions.manageTemplatesDesc" },
    { key: "canConductSurveys" as const, labelKey: "settings.permissions.conductSurveys", descriptionKey: "settings.permissions.conductSurveysDesc" },
    { key: "canManageDocuments" as const, labelKey: "settings.permissions.manageDocuments", descriptionKey: "settings.permissions.manageDocumentsDesc" },
    { key: "canViewReports" as const, labelKey: "settings.permissions.viewReports", descriptionKey: "settings.permissions.viewReportsDesc" },
    { key: "canScheduleSurveys" as const, labelKey: "settings.permissions.scheduleSurveys", descriptionKey: "settings.permissions.scheduleSurveysDesc" },
    { key: "canManageUsers" as const, labelKey: "settings.permissions.manageUsers", descriptionKey: "settings.permissions.manageUsersDesc" },
  ];

  const changeLanguage = (lng: string) => {
    i18n.changeLanguage(lng);
    const langName = lng === 'en' ? t('settings.language.english') : lng === 'fr' ? t('settings.language.french') : t('settings.language.dutch');
    toast({
      title: t('settings.language.changed'),
      description: t('settings.language.changedTo', { language: langName }),
    });
  };

  return (
    <div className="h-full overflow-auto bg-background">
      <div className="container mx-auto p-6 space-y-6">
        <div>
          <h1 className="text-3xl font-semibold">{t('settings.title')}</h1>
          <p className="text-muted-foreground mt-1">{t('settings.description')}</p>
        </div>

        <Card data-testid="card-language-settings">
          <CardHeader>
            <CardTitle>{t('settings.language.title')}</CardTitle>
            <CardDescription>{t('settings.language.description')}</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-4">
              <Label htmlFor="language-select" className="min-w-24">
                {t('settings.language.title')}
              </Label>
              <Select value={i18n.language} onValueChange={changeLanguage}>
                <SelectTrigger id="language-select" className="w-64" data-testid="select-language">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="en" data-testid="option-english">
                    {t('settings.language.english')}
                  </SelectItem>
                  <SelectItem value="fr" data-testid="option-french">
                    {t('settings.language.french')}
                  </SelectItem>
                  <SelectItem value="nl" data-testid="option-dutch">
                    {t('settings.language.dutch')}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        <Card data-testid="card-account-settings">
          <CardHeader>
            <CardTitle>Account</CardTitle>
            <CardDescription>Manage your account settings and security</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-medium">Logout</h3>
                <p className="text-sm text-muted-foreground">Sign out of your account</p>
              </div>
              <Button 
                variant="destructive"
                onClick={() => logoutMutation.mutate()}
                disabled={logoutMutation.isPending}
                data-testid="button-logout"
              >
                <LogOut className="h-4 w-4 mr-2" />
                {logoutMutation.isPending ? "Logging out..." : "Logout"}
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card data-testid="card-users">
          <CardHeader className="flex flex-row items-center justify-between gap-4 space-y-0 pb-2">
            <div className="space-y-1.5">
              <CardTitle>{t('settings.users.title')}</CardTitle>
              <CardDescription>{t('settings.users.description')}</CardDescription>
            </div>
            <Dialog open={addUserOpen} onOpenChange={(open) => {
              if (!open) handleCloseDialog();
              else setAddUserOpen(true);
            }}>
              <DialogTrigger asChild>
                <Button data-testid="button-add-user">
                  <UserPlus className="h-4 w-4 mr-2" />
                  {t('settings.users.addUser')}
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-2xl max-h-[90vh] flex flex-col">
                <DialogHeader>
                  <DialogTitle>{editingUser ? t('settings.users.editUser') : t('settings.users.addNewUser')}</DialogTitle>
                  <DialogDescription>
                    {editingUser ? t('settings.users.editUserDescription') : t('settings.users.addUserDescription')}
                  </DialogDescription>
                </DialogHeader>
                <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col overflow-hidden flex-1">
                  <div className="overflow-y-auto flex-1 space-y-6 pr-2 -mr-2">
                    <div className="space-y-4">
                      <div>
                        <Label htmlFor="email">{t('common.email')}</Label>
                        <Input
                          id="email"
                          type="email"
                          placeholder="user@example.com"
                          data-testid="input-email"
                          disabled={!!editingUser}
                          {...form.register("email")}
                        />
                        {form.formState.errors.email && (
                          <p className="text-sm text-destructive mt-1">{form.formState.errors.email.message}</p>
                        )}
                      </div>
                      <div>
                        <Label htmlFor="name">{t('common.name')}</Label>
                        <Input
                          id="name"
                          placeholder="John Doe"
                          data-testid="input-name"
                          {...form.register("name")}
                        />
                        {form.formState.errors.name && (
                          <p className="text-sm text-destructive mt-1">{form.formState.errors.name.message}</p>
                        )}
                      </div>
                      <div>
                        <Label htmlFor="address">Address</Label>
                        <Input
                          id="address"
                          placeholder="123 Main St, City, Country"
                          data-testid="input-address"
                          {...form.register("address")}
                        />
                        {form.formState.errors.address && (
                          <p className="text-sm text-destructive mt-1">{form.formState.errors.address.message}</p>
                        )}
                      </div>

                      {editingUser && (
                        <div className="space-y-3 pt-2 border-t">
                          <div>
                            <Label>Expert Signature</Label>
                            <p className="text-sm text-muted-foreground mb-3">
                              Upload a signature image to use in PDF reports when this user is assigned as an expert
                            </p>
                          </div>
                          
                          {editingUser.signatureUrl && !signaturePreview && (
                            <div className="space-y-2">
                              <p className="text-sm font-medium">Current Signature:</p>
                              <div className="relative inline-block border rounded-md p-2 bg-muted">
                                <img 
                                  src={editingUser.signatureUrl} 
                                  alt="Current signature" 
                                  className="max-h-24 max-w-full object-contain"
                                  data-testid="img-current-signature"
                                />
                              </div>
                            </div>
                          )}

                          {signaturePreview && (
                            <div className="space-y-2">
                              <p className="text-sm font-medium">New Signature Preview:</p>
                              <div className="relative inline-block">
                                <div className="border rounded-md p-2 bg-muted">
                                  <img 
                                    src={signaturePreview} 
                                    alt="Signature preview" 
                                    className="max-h-24 max-w-full object-contain"
                                    data-testid="img-signature-preview"
                                  />
                                </div>
                                <Button
                                  type="button"
                                  size="icon"
                                  variant="destructive"
                                  className="absolute -top-2 -right-2 h-6 w-6 rounded-full"
                                  onClick={handleSignatureRemove}
                                  data-testid="button-remove-signature-preview"
                                >
                                  <X className="h-3 w-3" />
                                </Button>
                              </div>
                              <Button
                                type="button"
                                onClick={handleSignatureUpload}
                                disabled={uploadSignatureMutation.isPending}
                                data-testid="button-upload-signature"
                              >
                                <Upload className="h-4 w-4 mr-2" />
                                {uploadSignatureMutation.isPending ? "Uploading..." : "Upload Signature"}
                              </Button>
                            </div>
                          )}

                          {!signaturePreview && (
                            <div>
                              <Input
                                type="file"
                                accept="image/*"
                                onChange={handleSignatureChange}
                                data-testid="input-signature-file"
                                className="cursor-pointer"
                              />
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="space-y-3">
                      <div className="flex items-center gap-2">
                        <Shield className="h-4 w-4 text-muted-foreground" />
                        <Label className="text-base font-semibold">{t('settings.permissions.title')}</Label>
                      </div>
                      <div className="space-y-4 pl-6">
                        {permissionLabels.map((permission) => (
                          <div key={permission.key} className="flex items-start justify-between gap-4">
                            <div className="flex-1">
                              <Label htmlFor={permission.key} className="font-medium cursor-pointer">
                                {t(permission.labelKey)}
                              </Label>
                              <p className="text-sm text-muted-foreground">{t(permission.descriptionKey)}</p>
                            </div>
                            <Switch
                              id={permission.key}
                              checked={form.watch(permission.key)}
                              onCheckedChange={(checked) => form.setValue(permission.key, checked)}
                              data-testid={`switch-${permission.key}`}
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  <DialogFooter className="mt-4 flex-shrink-0">
                    <Button type="button" variant="outline" onClick={handleCloseDialog} data-testid="button-cancel">
                      {t('common.cancel')}
                    </Button>
                    <Button type="submit" disabled={createUserMutation.isPending || updateUserMutation.isPending} data-testid="button-submit">
                      {(createUserMutation.isPending || updateUserMutation.isPending) ? t('common.saving') : (editingUser ? t('settings.users.updateUserButton') : t('settings.users.addUserButton'))}
                    </Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="text-center py-8 text-muted-foreground">{t('settings.users.loading')}</div>
            ) : !users || users.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                {t('settings.users.empty')}
              </div>
            ) : (
              <div className="space-y-4">
                {users.map((user) => (
                  <div
                    key={user.id}
                    className="flex items-center justify-between p-4 border rounded-lg hover-elevate"
                    data-testid={`user-card-${user.id}`}
                  >
                    <div className="flex-1">
                      <div className="flex items-center gap-3">
                        <div>
                          <h3 className="font-medium" data-testid={`text-user-name-${user.id}`}>{user.name}</h3>
                          <p className="text-sm text-muted-foreground" data-testid={`text-user-email-${user.id}`}>{user.email}</p>
                        </div>
                        {user.invitationStatus === "pending" && (
                          <span className="text-xs bg-amber-100 dark:bg-amber-900/30 text-amber-800 dark:text-amber-200 px-2 py-1 rounded">
                            {t('settings.users.invitationPending')}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1 mt-2">
                        {user.canManageClients && <span className="text-xs bg-muted px-2 py-0.5 rounded">{t('settings.permissions.manageClients')}</span>}
                        {user.canManageContacts && <span className="text-xs bg-muted px-2 py-0.5 rounded">{t('settings.permissions.manageContacts')}</span>}
                        {user.canManageTemplates && <span className="text-xs bg-muted px-2 py-0.5 rounded">{t('settings.permissions.manageTemplates')}</span>}
                        {user.canConductSurveys && <span className="text-xs bg-muted px-2 py-0.5 rounded">{t('settings.permissions.conductSurveys')}</span>}
                        {user.canManageDocuments && <span className="text-xs bg-muted px-2 py-0.5 rounded">{t('settings.permissions.manageDocuments')}</span>}
                        {user.canViewReports && <span className="text-xs bg-muted px-2 py-0.5 rounded">{t('settings.permissions.viewReports')}</span>}
                        {user.canScheduleSurveys && <span className="text-xs bg-muted px-2 py-0.5 rounded">{t('settings.permissions.scheduleSurveys')}</span>}
                        {user.canManageUsers && <span className="text-xs bg-muted px-2 py-0.5 rounded">{t('settings.permissions.manageUsers')}</span>}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {user.invitationStatus === "pending" && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => sendInviteMutation.mutate(user.id)}
                          disabled={sendInviteMutation.isPending}
                          data-testid={`button-send-invite-${user.id}`}
                        >
                          <Mail className="h-4 w-4 mr-2" />
                          {t('settings.users.sendInvite')}
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleEditUser(user)}
                        data-testid={`button-edit-user-${user.id}`}
                      >
                        {t('common.edit')}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setDeleteUserId(user.id)}
                        data-testid={`button-delete-user-${user.id}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <AlertDialog open={!!deleteUserId} onOpenChange={(open) => !open && setDeleteUserId(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{t('settings.users.deleteTitle')}</AlertDialogTitle>
              <AlertDialogDescription>
                {t('settings.users.deleteConfirmation')}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel data-testid="button-cancel-delete">{t('common.cancel')}</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => deleteUserId && deleteUserMutation.mutate(deleteUserId)}
                className="bg-destructive hover:bg-destructive/90"
                data-testid="button-confirm-delete"
              >
                {t('common.delete')}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </div>
  );
}
