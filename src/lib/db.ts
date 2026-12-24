// Loosely typed handle on the Lovable Cloud client for the imported Mill Operations
// screens, which were written against an untyped client. New code should import the
// typed client from "@/integrations/supabase/client" instead.
import { supabase as typedSupabase } from "@/integrations/supabase/client";
import { getAuth } from "@/integrations/supabase/auth-factory";

// The imported screens ask `supabase.auth.getUser()` who is signed in. Sign-in is
// Lovable Auth here, so those two reads are answered from its session.
const auth = {
  getUser: async () => (await getAuth()).getUser(),
  getSession: async () => (await getAuth()).getSession(),
};

export const supabase: any = new Proxy(typedSupabase, {
  get(target, prop, receiver) {
    if (prop === "auth") return auth;
    return Reflect.get(target, prop, receiver);
  },
});

/** The signed-in user's id, or null. The typed Cloud client cannot answer this itself. */
export async function currentUserId(): Promise<string | null> {
  const { data } = await auth.getUser();
  return data.user?.id ?? null;
}
