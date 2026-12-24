// Server-only handle on this app's sign-in accounts (create, delete). Callers must
// confirm the Owner first: this client can manage every account.
import { IdentityServiceClient } from "@lovableapis/identity";

import { lovable } from "@/integrations/lovable.server";

let identity: IdentityServiceClient | null = null;

export function getIdentity(): IdentityServiceClient {
  identity ??= new IdentityServiceClient({
    accessTokenProvider: lovable.auth.service.accessTokenProvider({
      resource: "https://identity.lovableapis.com",
      scope: "https://www.lovableapis.com/scope/identity.users",
    }),
  });
  return identity;
}
