import { createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState, type FormEvent } from "react";
import { z } from "zod";
import { SignInButton, SignOutButton, SignUpButton } from "@lovable.dev/lovable-auth-js";
import { lovable } from "@/integrations/lovable-client";
import { supabase } from "@/lib/db";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { claimFirstOwner, ownerSetupStatus } from "@/lib/owner-setup.functions";
import { toast } from "sonner";
import { Wheat } from "lucide-react";
import { LanguageSwitcher } from "@/components/language-switcher";
import { useLanguage } from "@/lib/language";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in — Rice Mill Operations" },
      {
        name: "description",
        content:
          "Sign in to Rice Mill Operations to manage intake, production, stock, sales and accounts.",
      },
      { property: "og:title", content: "Sign in — Rice Mill Operations" },
      {
        property: "og:description",
        content:
          "Sign in to Rice Mill Operations to manage intake, production, stock, sales and accounts.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  validateSearch: z.object({
    error: z.string().optional(),
    error_description: z.string().optional(),
  }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const router = useRouter();
  const { t, language } = useLanguage();
  const search = Route.useSearch();
  const { data: session, isPending } = lovable.auth.useSession();
  const userId = session?.user.id;

  // A signed-in account only gets into the app once the Owner has given it a role.
  const roles = useQuery({
    queryKey: ["auth-page-roles", userId],
    enabled: !!userId,
    queryFn: async (): Promise<string[]> => {
      const { data, error } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", userId);
      if (error) throw error;
      return (data ?? []).map((row: { role: string }) => row.role);
    },
  });
  const hasRole = (roles.data?.length ?? 0) > 0;

  useEffect(() => {
    if (!hasRole) return;
    localStorage.removeItem("mill.activeRole");
    void navigate({ to: "/dashboard", replace: true });
  }, [hasRole, navigate]);

  const failed = search.error !== undefined;
  const signedInAs = session?.user.email || session?.user.name || "";

  return (
    <div className="min-h-screen bg-background">
      <header className="flex items-center gap-3 border-b border-border px-6 py-4">
        <div className="grid h-9 w-9 place-items-center rounded-lg bg-primary text-primary-foreground">
          <Wheat className="h-4 w-4" />
        </div>
        <div>
          <div className="font-semibold">{t("Rice Mill Operations")}</div>
          <div className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
            {t("SIGN IN")}
          </div>
        </div>
        <div className="ml-auto">
          <LanguageSwitcher />
        </div>
      </header>

      <main className="flex min-h-[calc(100vh-73px)] items-center justify-center px-6 py-12">
        <Card className="w-full max-w-md p-6 sm:p-8">
          <div className="mb-6">
            <h1 className="text-3xl font-bold">{t("Sign in")}</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              {t("Your account determines which tabs and tools are available.")}
            </p>
          </div>

          {failed ? (
            <div role="alert" className="mb-4 rounded-md border border-destructive/40 p-3 text-sm">
              <p className="font-medium text-destructive">{t("Sign-in did not complete.")}</p>
              {search.error_description ? (
                <p className="mt-1 text-muted-foreground">{search.error_description}</p>
              ) : null}
            </div>
          ) : null}

          {userId && roles.isError ? (
            <p role="alert" className="mb-4 text-sm text-destructive">
              {t("Unable to load your assigned role. Please try again or contact the Owner.")}
            </p>
          ) : null}

          {userId && roles.isSuccess && !hasRole ? (
            <div className="space-y-4">
              <p role="alert" className="text-sm text-destructive">
                {t("No role is assigned to this account. Ask the Owner to update it.")}
              </p>
              {signedInAs ? (
                <p className="text-xs text-muted-foreground break-all">{signedInAs}</p>
              ) : null}
              <FirstOwnerSetup
                defaultName={session?.user.name ?? ""}
                onDone={() => void roles.refetch()}
              />
              <SignOutButton
                client={lovable.auth}
                callbackURL="/auth"
                onSignedOut={() => {
                  void router.invalidate();
                }}
                onError={(error) => toast.error(error.message)}
              >
                <Button variant="outline" className="w-full">
                  {t("Sign out")}
                </Button>
              </SignOutButton>
            </div>
          ) : userId ? (
            <p className="text-sm text-muted-foreground">{t("Verifying your access…")}</p>
          ) : (
            <div className="space-y-3">
              <SignInButton
                client={lovable.auth}
                callbackURL="/dashboard"
                errorCallbackURL="/auth"
                locale={language}
                onSignedIn={() => {
                  void router.invalidate();
                }}
                onError={(error) => toast.error(error.message)}
              >
                <Button className="w-full" disabled={isPending}>
                  {failed ? t("Try signing in again") : t("Sign in")}
                </Button>
              </SignInButton>
              <SignUpButton
                client={lovable.auth}
                callbackURL="/auth"
                errorCallbackURL="/auth"
                locale={language}
                onSignedIn={() => {
                  void router.invalidate();
                }}
                onError={(error) => toast.error(error.message)}
              >
                <Button variant="outline" className="w-full" disabled={isPending}>
                  {t("Create account")}
                </Button>
              </SignUpButton>
            </div>
          )}

          <p className="mt-5 text-xs text-muted-foreground">
            {t("A new account can open the app once the Owner has given it a role.")}
          </p>
        </Card>
      </main>
    </div>
  );
}

/**
 * Shown to a signed-in account with no role, only while the mill has no Owner:
 * the setup code makes this account the Owner.
 */
function FirstOwnerSetup({ defaultName, onDone }: { defaultName: string; onDone: () => void }) {
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const readStatus = useServerFn(ownerSetupStatus);
  const claim = useServerFn(claimFirstOwner);
  const [fullName, setFullName] = useState(defaultName);
  const [setupCode, setSetupCode] = useState("");

  const status = useQuery({
    queryKey: ["owner-setup-status"],
    queryFn: () => readStatus(),
  });

  const create = useMutation({
    mutationFn: () => claim({ data: { full_name: fullName, setup_code: setupCode } }),
    onSuccess: () => {
      setSetupCode("");
      void queryClient.invalidateQueries({ queryKey: ["owner-setup-status"] });
      onDone();
    },
    onError: (error) => toast.error(error.message),
  });

  if (!status.data?.needed) return null;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    create.mutate();
  };

  return (
    <form
      onSubmit={submit}
      className="space-y-4 rounded-md border border-border p-4"
      data-testid="first-owner-setup"
    >
      <div>
        <h2 className="text-lg font-semibold">{t("First-time setup")}</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {t("This mill has no Owner yet. Enter the setup code to make this account the Owner.")}
        </p>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="owner-full-name">{t("Full name")}</Label>
        <Input
          id="owner-full-name"
          value={fullName}
          onChange={(event) => setFullName(event.target.value)}
          autoComplete="name"
          required
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="owner-setup-code">{t("Setup code")}</Label>
        <Input
          id="owner-setup-code"
          type="password"
          value={setupCode}
          onChange={(event) => setSetupCode(event.target.value)}
          autoComplete="off"
          required
        />
      </div>
      <Button type="submit" className="w-full" disabled={create.isPending}>
        {create.isPending ? t("Saving…") : t("Become Owner")}
      </Button>
    </form>
  );
}
