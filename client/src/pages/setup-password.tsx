import { useState, useEffect } from "react";
import { useLocation, useRoute } from "wouter";
import { useMutation } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useToast } from "@/hooks/use-toast";
import { AlertCircle, CheckCircle2, UserPlus } from "lucide-react";
import { apiRequest, queryClient } from "@/lib/queryClient";

export default function SetupPasswordPage() {
  const [, params] = useRoute("/setup-password/:token");
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string>("");
  const [success, setSuccess] = useState(false);

  const token = params?.token;

  useEffect(() => {
    if (!token) {
      setError("Invalid or missing setup token");
    }
  }, [token]);

  const setupPasswordMutation = useMutation({
    mutationFn: async (data: { token: string; password: string }) => {
      const response = await apiRequest('POST', '/api/auth/setup-password', data);
      return response.json();
    },
    onSuccess: async () => {
      // Refetch auth query to update authentication state
      await queryClient.refetchQueries({ queryKey: ["/api/auth/me"] });
      setSuccess(true);
      setError("");
      toast({
        title: "Account setup complete",
        description: "You can now log in with your new password",
      });
      // Redirect to login after 2 seconds
      setTimeout(() => {
        setLocation("/login");
      }, 2000);
    },
    onError: (error: Error) => {
      setError(error.message || "Failed to set up password. The link may have expired.");
    }
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!token) {
      setError("Invalid setup token");
      return;
    }

    if (!password || !confirmPassword) {
      setError("Please enter and confirm your password");
      return;
    }

    if (password.length < 8) {
      setError("Password must be at least 8 characters long");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }

    setupPasswordMutation.mutate({ token, password });
  };

  if (success) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4">
        <Card className="w-full max-w-md">
          <CardHeader className="space-y-1">
            <div className="flex items-center justify-center mb-4">
              <div className="h-12 w-12 rounded-lg bg-success flex items-center justify-center">
                <CheckCircle2 className="h-6 w-6 text-success-foreground" />
              </div>
            </div>
            <CardTitle className="text-2xl text-center font-semibold">
              Welcome to SafetyPro!
            </CardTitle>
            <CardDescription className="text-center">
              Your account has been successfully set up
            </CardDescription>
          </CardHeader>

          <CardContent>
            <Alert className="border-success bg-success/10" data-testid="alert-success">
              <AlertDescription>
                Redirecting you to the login page...
              </AlertDescription>
            </Alert>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="space-y-1">
          <div className="flex items-center justify-center mb-4">
            <div className="h-12 w-12 rounded-lg bg-primary flex items-center justify-center">
              <UserPlus className="h-6 w-6 text-primary-foreground" />
            </div>
          </div>
          <CardTitle className="text-2xl text-center font-semibold">
            Set Up Your Password
          </CardTitle>
          <CardDescription className="text-center">
            Create a secure password to complete your account setup
          </CardDescription>
        </CardHeader>

        <form onSubmit={handleSubmit}>
          <CardContent className="space-y-4">
            {error && (
              <Alert variant="destructive" data-testid="alert-error">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}

            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                placeholder="Enter password (min. 8 characters)"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={setupPasswordMutation.isPending}
                required
                minLength={8}
                autoComplete="new-password"
                data-testid="input-password"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="confirmPassword">Confirm Password</Label>
              <Input
                id="confirmPassword"
                type="password"
                placeholder="Confirm password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                disabled={setupPasswordMutation.isPending}
                required
                minLength={8}
                autoComplete="new-password"
                data-testid="input-confirm-password"
              />
            </div>

            {password && (
              <div className="text-sm text-muted-foreground">
                <p className="font-medium mb-1">Password requirements:</p>
                <ul className="space-y-1 list-disc list-inside">
                  <li className={password.length >= 8 ? "text-success" : ""}>
                    At least 8 characters
                  </li>
                  <li className={password === confirmPassword && confirmPassword ? "text-success" : ""}>
                    Passwords match
                  </li>
                </ul>
              </div>
            )}
          </CardContent>

          <CardFooter>
            <Button
              type="submit"
              className="w-full"
              disabled={setupPasswordMutation.isPending || !token}
              data-testid="button-setup-password"
            >
              {setupPasswordMutation.isPending ? "Setting up..." : "Complete Setup"}
            </Button>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}
