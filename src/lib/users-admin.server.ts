// Server-only account management for the Users & Roles page and first-time setup.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { IdentityError } from "@lovableapis/identity";
import type { AppRole } from "./format";
import { getIdentity } from "./identity.server";
import { getDefaultTabsForRole, type AppAccessPermission } from "./tab-access";

const EMAIL_TAKEN = "An account with this email already exists.";

export type NewAccount = {
  email: string;
  full_name: string;
  role: AppRole;
  role_name: string;
  allowed_tabs: AppAccessPermission[];
};

async function removeAccount(userId: string, reason: string) {
  try {
    await getIdentity().deleteUser(userId);
  } catch (error) {
    console.error(`Could not roll back account after ${reason}:`, error);
  }
}

/** The last path segment of an account name such as "tenants/x/users/<id>". */
function accountId(user: { id?: string; name?: string }): string {
  const id = user.id ?? user.name?.split("/").pop();
  if (!id) throw new Error("User creation failed");
  return id;
}

/**
 * Creates the sign-in account for an email address and gives it a role and tabs.
 * No password is set and no email is sent: the person signs in with this email
 * and receives a code, or uses Google with the same address.
 */
export async function createAccount(input: NewAccount): Promise<{ id: string; email: string }> {
  let userId: string;
  try {
    const created = await getIdentity().createUser({
      email: input.email,
      displayName: input.full_name,
    });
    userId = accountId(created);
  } catch (error) {
    if (error instanceof IdentityError && error.reason === "EMAIL_ALREADY_EXISTS") {
      throw new Error(EMAIL_TAKEN);
    }
    if (error instanceof IdentityError && error.code === "INVALID_ARGUMENT") {
      throw new Error("Enter an email address that can receive email.");
    }
    console.error("Could not create the account:", error);
    throw new Error("User creation failed");
  }

  try {
    await saveAccess(userId, input);
  } catch (error) {
    await removeAccount(userId, "access failure");
    throw error;
  }

  return { id: userId, email: input.email };
}

/** Writes the profile, role and tabs for an account; removes them again if one fails. */
async function saveAccess(userId: string, input: NewAccount) {
  const profile = await supabaseAdmin.from("profiles").upsert(
    {
      id: userId,
      full_name: input.full_name,
      role_name: input.role_name,
      email: input.email,
    },
    { onConflict: "id" },
  );
  if (profile.error) throw new Error(profile.error.message || "Profile creation failed");

  const role = await supabaseAdmin
    .from("user_roles")
    .upsert({ user_id: userId, role: input.role }, { onConflict: "user_id,role" });
  if (role.error) {
    await supabaseAdmin.from("profiles").delete().eq("id", userId);
    throw new Error(role.error.message || "Role assignment failed");
  }

  const tabs = await supabaseAdmin.from("user_tab_permissions").upsert(
    input.allowed_tabs.map((tab_path) => ({ user_id: userId, tab_path })),
    { onConflict: "user_id,tab_path" },
  );
  if (tabs.error) {
    await supabaseAdmin.from("user_roles").delete().eq("user_id", userId);
    await supabaseAdmin.from("profiles").delete().eq("id", userId);
    throw new Error(tabs.error.message || "Tab access assignment failed");
  }
}

/** The id of the sign-in account with this email, if there is one. */
async function findAccountId(email: string): Promise<string | null> {
  let pageToken: string | undefined;
  for (let page = 0; page < 50; page += 1) {
    const result = await getIdentity().listUsers(
      pageToken ? { pageSize: 100, pageToken } : { pageSize: 100 },
    );
    const match = (result.users ?? []).find((user) => user.email?.toLowerCase() === email);
    if (match) return accountId(match);
    if (!result.nextPageToken) return null;
    pageToken = result.nextPageToken;
  }
  return null;
}

/**
 * Makes the mill's first Owner with every tab. Callers must first confirm the
 * setup code and that no Owner exists. An email that already has a sign-in
 * account keeps that account and receives the Owner role.
 */
export async function createFirstOwner(input: {
  email: string;
  full_name: string;
}): Promise<{ id: string; email: string }> {
  const account: NewAccount = {
    email: input.email,
    full_name: input.full_name,
    role: "owner",
    role_name: "Owner",
    allowed_tabs: getDefaultTabsForRole("owner"),
  };
  try {
    return await createAccount(account);
  } catch (error) {
    if (!(error instanceof Error) || error.message !== EMAIL_TAKEN) throw error;
  }
  const existingId = await findAccountId(input.email);
  if (!existingId) throw new Error("User creation failed");
  await saveAccess(existingId, account);
  return { id: existingId, email: input.email };
}

/** Removes the sign-in account, then the role and tabs that let it use the app. */
export async function deleteAccount(userId: string) {
  try {
    await getIdentity().deleteUser(userId);
  } catch (error) {
    if (!(error instanceof IdentityError && error.code === "NOT_FOUND")) {
      console.error("Could not delete the account:", error);
      throw new Error("Could not delete the account");
    }
  }
  const roles = await supabaseAdmin.from("user_roles").delete().eq("user_id", userId);
  if (roles.error) throw new Error(roles.error.message);
  const profile = await supabaseAdmin.from("profiles").delete().eq("id", userId);
  if (profile.error) throw new Error(profile.error.message);
}

export async function grantRole(userId: string, role: AppRole) {
  const { error } = await supabaseAdmin
    .from("user_roles")
    .upsert({ user_id: userId, role }, { onConflict: "user_id,role" });
  if (error) throw new Error(error.message);
}

export async function revokeRole(roleId: string) {
  const { error } = await supabaseAdmin.from("user_roles").delete().eq("id", roleId);
  if (error) throw new Error(error.message);
}

export async function countOwners(): Promise<number> {
  const { count, error } = await supabaseAdmin
    .from("user_roles")
    .select("id", { count: "exact", head: true })
    .eq("role", "owner");
  if (error) throw new Error(error.message);
  return count ?? 0;
}

/** Erases all transactional data. Callers must confirm the Owner first. */
export async function runMasterReset() {
  const { error } = await supabaseAdmin.rpc("master_reset");
  if (error) {
    console.error("Master reset failed:", error);
    throw new Error("Reset failed");
  }
}

/** Builds the full SQL backup. Callers must confirm the Owner first. */
export async function buildMasterResetBackup(): Promise<string> {
  const { data, error } = await supabaseAdmin.rpc("export_master_reset_backup");
  if (error) {
    console.error("Backup export failed:", error);
    throw new Error("Backup failed");
  }
  if (typeof data !== "string" || !data) throw new Error("Backup was empty");
  return data;
}
