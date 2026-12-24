// Created by the Lovable Auth integration.
import type { ClientSession } from "@lovable.dev/lovable-auth-js";
import { createServerFn } from "@tanstack/react-start";

// Returns getClientSession, never getSession: route results are rendered into
// the page, and getSession holds the session token.
const getClientSessionFn = createServerFn({ method: "GET" }).handler(async () => {
  const { getRequest, setResponseHeader } = await import("@tanstack/react-start/server");
  const { lovable } = await import("@/integrations/lovable.server");
  setResponseHeader("Cache-Control", "private, no-store");
  const request = getRequest();
  return request ? lovable.auth.getClientSession({ request }) : null;
});

// The root route's beforeLoad reads the session with this. A failed read falls
// back to signed out, so public pages still render and guards still redirect.
export async function loadSession(): Promise<ClientSession | null> {
  try {
    return await getClientSessionFn();
  } catch {
    return null;
  }
}
