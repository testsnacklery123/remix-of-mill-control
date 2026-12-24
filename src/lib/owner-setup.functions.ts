// First-time Owner setup from the sign-in page. A person creates their account,
// signs in, and then claims the Owner role here. The caller is checked by the
// setup code (the OWNER_SETUP_CODE secret), and the role is only given while the
// mill has no Owner, so the first person to sign up does not get it by default.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { SETUP_CODE_MESSAGES, setupCodeProblem } from "./owner-setup";
import { countOwners, makeFirstOwner } from "./users-admin.server";

const claimSchema = z.object({
  full_name: z.string().trim().min(1, "Full name required").max(120),
  setup_code: z.string().min(1, "Setup code required").max(200),
});

function parseClaim(data: unknown) {
  const result = claimSchema.safeParse(data);
  if (!result.success) throw new Error(result.error.issues[0]?.message ?? "Invalid input");
  return result.data;
}

/** Whether the sign-in page should offer first-time setup. Says nothing else. */
export const ownerSetupStatus = createServerFn({ method: "GET" }).handler(async () => {
  return { needed: (await countOwners()) === 0 };
});

export const claimFirstOwner = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => parseClaim(data))
  .handler(async ({ data }) => {
    const { getRequest } = await import("@tanstack/react-start/server");
    const { lovable } = await import("@/integrations/lovable.server");
    const request = getRequest();
    const session = request ? await lovable.auth.getClientSession({ request }) : null;
    if (!session) throw new Error("Sign in first.");

    const problem = setupCodeProblem(process.env["OWNER_SETUP_CODE"], data.setup_code);
    if (problem) throw new Error(SETUP_CODE_MESSAGES[problem]);
    if ((await countOwners()) > 0) {
      throw new Error("This mill already has an Owner. Ask them to give your account a role.");
    }
    const email = session.user.email;
    if (!email) throw new Error("This account has no email address.");
    await makeFirstOwner({ userId: session.user.id, email, full_name: data.full_name });
    return { ok: true };
  });
