import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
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
import { UserPlus, Mail, Trash2, Shield } from "lucide-react";
import type { User, InsertUser } from "@shared/schema";

const userFormSchema = z.object({
  email: z.string().email("Invalid email address"),
  name: z.string().min(1, "Name is required"),
  canManageClients: z.boolean(),
  canManageContacts: z.boolean(),
  canManageTemplates: z.boolean(),
  canConductSurveys: z.boolean(),
  canManageDocuments: z.boolean(),
  canManageUsers: z.boolean(),
  canViewReports: z.boolean(),
  canScheduleSurveys: z.boolean(),
});

type UserFormData = z.infer<typeof userFormSchema>;

export default function Settings() {
  const { t, i18n } = useTranslation();
  const { toast } = useToast();
  const [addUserOpen, setAddUserOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [deleteUserId, setDeleteUserId] = useState<string | null>(null);

  const { data: users, isLoading } = useQuery<User[]>({
    queryKey: ["/api/users"],
  });

  const form = useForm<UserFormData>({
    resolver: zodResolver(userFormSchema),
    defaultValues: {
      email: "",
      name: "",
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
        title: "User added",
        description: "User has been successfully added to the system.",
      });
      setAddUserOpen(false);
      form.reset();
    },
    onError: (error: any) => {
      let errorMessage = "Failed to add user";
      if (error.message && error.message.includes("409")) {
        errorMessage = "A user with this email already exists";
      } else if (error.message) {
        errorMessage = error.message;
      }
      toast({
        title: "Error",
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
        title: "User updated",
        description: "User permissions have been successfully updated.",
      });
      setEditingUser(null);
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to update user permissions",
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
        title: "User deleted",
        description: "User has been successfully removed from the system.",
      });
      setDeleteUserId(null);
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to delete user",
        variant: "destructive",
      });
    },
  });

  const sendInviteMutation = useMutation({
    mutationFn: async (id: string) => {
      const response = await apiRequest("POST", `/api/users/${id}/send-invite`);
      return response.json();
    },
    onSuccess: (data) => {
      toast({
        title: "Invitation sent",
        description: data.message || "Invitation email has been sent to the user.",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to send invitation email",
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
  };

  const permissionLabels = [
    { key: "canManageClients" as const, label: "Manage Clients", description: "Add, edit, and delete clients" },
    { key: "canManageContacts" as const, label: "Manage Contacts", description: "Add, edit, and delete contacts" },
    { key: "canManageTemplates" as const, label: "Manage Templates", description: "Create and edit survey templates" },
    { key: "canConductSurveys" as const, label: "Conduct Surveys", description: "Perform safety inspections" },
    { key: "canManageDocuments" as const, label: "Manage Documents", description: "Upload and manage documents" },
    { key: "canViewReports" as const, label: "View Reports", description: "Access reports and analytics" },
    { key: "canScheduleSurveys" as const, label: "Schedule Surveys", description: "Schedule and assign surveys" },
    { key: "canManageUsers" as const, label: "Manage Users", description: "Add and manage user accounts" },
  ];

  const changeLanguage = (lng: string) => {
    i18n.changeLanguage(lng);
    toast({
      title: t('settings.language.title'),
      description: `Language changed to ${lng === 'en' ? 'English' : lng === 'fr' ? 'French' : 'Dutch'}`,
    });
  };

  return (
    <div className="h-full overflow-auto bg-background">
      <div className="container mx-auto p-6 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-semibold">{t('settings.title')}</h1>
            <p className="text-muted-foreground mt-1">{t('settings.description')}</p>
          </div>
          <Dialog open={addUserOpen} onOpenChange={(open) => {
            if (!open) handleCloseDialog();
            else setAddUserOpen(true);
          }}>
            <DialogTrigger asChild>
              <Button data-testid="button-add-user">
                <UserPlus className="h-4 w-4 mr-2" />
                Add User
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>{editingUser ? "Edit User" : "Add New User"}</DialogTitle>
                <DialogDescription>
                  {editingUser ? "Update user information and permissions" : "Add a new user to the system with specific permissions"}
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                <div className="space-y-4">
                  <div>
                    <Label htmlFor="email">Email</Label>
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
                    <Label htmlFor="name">Name</Label>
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
                </div>

                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <Shield className="h-4 w-4 text-muted-foreground" />
                    <Label className="text-base font-semibold">Permissions</Label>
                  </div>
                  <div className="space-y-4 pl-6">
                    {permissionLabels.map((permission) => (
                      <div key={permission.key} className="flex items-start justify-between gap-4">
                        <div className="flex-1">
                          <Label htmlFor={permission.key} className="font-medium cursor-pointer">
                            {permission.label}
                          </Label>
                          <p className="text-sm text-muted-foreground">{permission.description}</p>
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

                <DialogFooter>
                  <Button type="button" variant="outline" onClick={handleCloseDialog} data-testid="button-cancel">
                    Cancel
                  </Button>
                  <Button type="submit" disabled={createUserMutation.isPending || updateUserMutation.isPending} data-testid="button-submit">
                    {(createUserMutation.isPending || updateUserMutation.isPending) ? "Saving..." : (editingUser ? "Update User" : "Add User")}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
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

        <Card>
          <CardHeader>
            <CardTitle>Users</CardTitle>
            <CardDescription>Manage user accounts and their permissions</CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="text-center py-8 text-muted-foreground">Loading users...</div>
            ) : !users || users.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                No users yet. Add your first user to get started.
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
                            Invitation Pending
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1 mt-2">
                        {user.canManageClients && <span className="text-xs bg-muted px-2 py-0.5 rounded">Manage Clients</span>}
                        {user.canManageContacts && <span className="text-xs bg-muted px-2 py-0.5 rounded">Manage Contacts</span>}
                        {user.canManageTemplates && <span className="text-xs bg-muted px-2 py-0.5 rounded">Manage Templates</span>}
                        {user.canConductSurveys && <span className="text-xs bg-muted px-2 py-0.5 rounded">Conduct Surveys</span>}
                        {user.canManageDocuments && <span className="text-xs bg-muted px-2 py-0.5 rounded">Manage Documents</span>}
                        {user.canViewReports && <span className="text-xs bg-muted px-2 py-0.5 rounded">View Reports</span>}
                        {user.canScheduleSurveys && <span className="text-xs bg-muted px-2 py-0.5 rounded">Schedule Surveys</span>}
                        {user.canManageUsers && <span className="text-xs bg-muted px-2 py-0.5 rounded">Manage Users</span>}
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
                          Send Invite
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleEditUser(user)}
                        data-testid={`button-edit-user-${user.id}`}
                      >
                        Edit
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
              <AlertDialogTitle>Delete User</AlertDialogTitle>
              <AlertDialogDescription>
                Are you sure you want to delete this user? This action cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel data-testid="button-cancel-delete">Cancel</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => deleteUserId && deleteUserMutation.mutate(deleteUserId)}
                className="bg-destructive hover:bg-destructive/90"
                data-testid="button-confirm-delete"
              >
                Delete
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </div>
  );
}
