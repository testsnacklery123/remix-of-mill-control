import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/lib/db";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { Trash2, UserPlus } from "lucide-react";
import { ALL_ROLES, ROLE_LABELS, type AppRole } from "@/lib/format";
import { useServerFn } from "@tanstack/react-start";
import { ownerCreateUser, ownerDeleteUser } from "@/lib/users-admin.functions";
import { UserTabsPicker } from "@/components/user-tabs-picker";
import { UserTabAccessDialog } from "@/components/user-tab-access-dialog";
import {
  hasAtLeastOneAppTab,
  getDefaultTabsForRole,
  isAppAccessPermission,
  type AppAccessPermission,
} from "@/lib/tab-access";
import { useLanguage } from "@/lib/language";

export const Route = createFileRoute("/_authenticated/users")({ component: Page });

function Page() {
  const { t } = useLanguage();
  const qc = useQueryClient() as any;
  const createUser = useServerFn(ownerCreateUser);
  const deleteUser = useServerFn(ownerDeleteUser);
  const { data: profiles } = useQuery({
    queryKey: ["profiles"],
    queryFn: async () =>
      (await supabase.from("profiles").select("*").order("created_at")).data ?? [],
  });
  const { data: roles } = useQuery({
    queryKey: ["all-roles"],
    queryFn: async () => (await supabase.from("user_roles").select("*")).data ?? [],
  });
  const {
    data: tabPermissions,
    isError: tabPermissionsError,
    error: tabPermissionsQueryError,
  } = useQuery({
    queryKey: ["all-tab-permissions"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("user_tab_permissions")
        .select("user_id, tab_path");
      if (error) throw error;
      return data;
    },
  });

  const remove = useMutation({
    mutationFn: async (user_id: string) => {
      await deleteUser({ data: { user_id } });
    },
    onSuccess: () => {
      toast.success(t("User deleted"));
      qc.invalidateQueries();
    },
    onError: (e: any) => toast.error(t(e.message)),
  });

  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    full_name: "",
    email: "",
    role: "procurement_manager" as AppRole,
    role_name: ROLE_LABELS.procurement_manager,
    allowed_tabs: getDefaultTabsForRole("procurement_manager"),
  });

  const create = useMutation({
    mutationFn: async () => {
      const email = form.email.trim().toLowerCase();
      await createUser({
        data: {
          full_name: form.full_name,
          email,
          role: form.role,
          role_name: form.role_name,
          allowed_tabs: form.allowed_tabs,
        },
      });
    },
    onSuccess: () => {
      toast.success(t("Account created · {username}", { username: form.email }));
      qc.invalidateQueries();
      setOpen(false);
      setForm({
        full_name: "",
        email: "",
        role: "procurement_manager",
        role_name: ROLE_LABELS.procurement_manager,
        allowed_tabs: getDefaultTabsForRole("procurement_manager"),
      });
    },
    onError: (e: any) => toast.error(t(e.message)),
  });

  const displayName = (email: string) =>
    email?.endsWith("@mill.local") ? email.replace(/@mill\.local$/, "") : email;

  return (
    <div className="max-w-5xl mx-auto">
      <PageHeader
        title={t("Users & Roles")}
        description={t(
          "Owner-only. Add each team member's email here — nobody can sign up themselves. They sign in with that email.",
        )}
        actions={
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button>
                <UserPlus className="h-4 w-4 mr-2" />
                {t("Create user")}
              </Button>
            </DialogTrigger>
            <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
              <DialogHeader>
                <DialogTitle>{t("Create a team member")}</DialogTitle>
              </DialogHeader>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  create.mutate();
                }}
                className="space-y-4"
              >
                <div className="space-y-2">
                  <Label>{t("Full name")}</Label>
                  <Input
                    value={form.full_name}
                    onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="new-user-email">{t("Email")}</Label>
                  <Input
                    id="new-user-email"
                    type="email"
                    autoCapitalize="none"
                    autoCorrect="off"
                    placeholder="name@example.com"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    required
                  />
                  <p className="text-xs text-muted-foreground">
                    {t(
                      "They sign in with this email: a code is sent to it, or they use Google with the same address. No password to share.",
                    )}
                  </p>
                </div>
                <div className="space-y-2">
                  <Label>{t("Access role")}</Label>
                  <Select
                    value={form.role}
                    onValueChange={(role: AppRole) =>
                      setForm({
                        ...form,
                        role,
                        role_name: ROLE_LABELS[role],
                        allowed_tabs: getDefaultTabsForRole(role),
                      })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {ALL_ROLES.map((r) => (
                        <SelectItem key={r} value={r}>
                          {ROLE_LABELS[r]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="role-name">{t("Role name")}</Label>
                  <Input
                    id="role-name"
                    value={form.role_name}
                    onChange={(event) => setForm({ ...form, role_name: event.target.value })}
                    maxLength={80}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label>{t("Tabs this team member can access")}</Label>
                  <UserTabsPicker
                    role={form.role}
                    selectedTabs={form.allowed_tabs}
                    onChange={(allowed_tabs: AppAccessPermission[]) =>
                      setForm({ ...form, allowed_tabs })
                    }
                  />
                </div>
                <DialogFooter>
                  <Button
                    type="submit"
                    disabled={create.isPending || !hasAtLeastOneAppTab(form.allowed_tabs)}
                    className="w-full"
                  >
                    {create.isPending ? t("Creating...") : t("Create account")}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        }
      />
      {tabPermissionsError && (
        <p className="mb-3 text-sm text-destructive" role="alert">
          {t("Could not load tab permissions: {message}", {
            message: tabPermissionsQueryError.message,
          })}
        </p>
      )}
      <Card>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("User")}</TableHead>
              <TableHead>{t("Role Name")}</TableHead>
              <TableHead>{t("Tabs")}</TableHead>
              <TableHead className="w-24"></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {(profiles ?? []).map((p: any) => {
              const userRoles = (roles ?? []).filter((r: any) => r.user_id === p.id);
              const assignedTabs = (
                (tabPermissions ?? []) as Array<{ user_id: string; tab_path: string }>
              )
                .filter((permission) => permission.user_id === p.id)
                .map((permission) => permission.tab_path)
                .filter((path): path is AppAccessPermission => isAppAccessPermission(path));
              const assignedRoles = userRoles.map((userRole: any) => userRole.role as AppRole);
              const roleName =
                typeof p.role_name === "string" && p.role_name.trim()
                  ? p.role_name
                  : assignedRoles.map((role: AppRole) => ROLE_LABELS[role]).join(", ");
              return (
                <TableRow key={p.id}>
                  <TableCell>
                    <div className="font-medium">{p.full_name || "—"}</div>
                    <div className="text-xs text-muted-foreground">{displayName(p.email)}</div>
                  </TableCell>
                  <TableCell>{roleName || "—"}</TableCell>
                  <TableCell>
                    <UserTabAccessDialog
                      userId={p.id}
                      name={p.full_name || displayName(p.email)}
                      roles={assignedRoles}
                      assignedTabs={assignedTabs}
                    />
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={t("Delete user")}
                        onClick={() => {
                          if (
                            confirm(
                              t("Delete {user}? This cannot be undone.", {
                                user: displayName(p.email),
                              }),
                            )
                          )
                            remove.mutate(p.id);
                        }}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}
