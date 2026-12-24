// First-time Owner setup from the sign-in page. Nobody is signed in when these run,
// so the caller is checked by the setup code (the OWNER_SETUP_CODE secret), and the
// account is only created while the mill has no Owner.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { SETUP_CODE_MESSAGES, setupCodeProblem } from "./owner-setup";
import { countOwners, createFirstOwner } from "./users-admin.server";

const setupSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "Email required")
    .max(254)
    .transform((raw) => raw.toLowerCase())
    .refine((email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), "Enter a valid email address"),
  full_name: z.string().trim().min(1, "Full name required").max(120),
  setup_code: z.string().min(1, "Setup code required").max(200),
});

function parseSetup(data: unknown) {
  const result = setupSchema.safeParse(data);
  if (!result.success) throw new Error(result.error.issues[0]?.message ?? "Invalid input");
  return result.data;
}

/** Whether the sign-in page should offer first-time setup. Says nothing else. */
export const ownerSetupStatus = createServerFn({ method: "GET" }).handler(async () => {
  return { needed: (await countOwners()) === 0 };
});

export const setUpFirstOwner = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => parseSetup(data))
  .handler(async ({ data }) => {
    const problem = setupCodeProblem(process.env["OWNER_SETUP_CODE"], data.setup_code);
    if (problem) throw new Error(SETUP_CODE_MESSAGES[problem]);
    if ((await countOwners()) > 0) {
      throw new Error("This mill already has an Owner. Ask them to add your account.");
    }
    const created = await createFirstOwner({ email: data.email, full_name: data.full_name });
    return { email: created.email };
  });
