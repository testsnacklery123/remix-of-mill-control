// First-time Owner setup: the rule for who may use it. The sign-in page shows the
// form only while the mill has no Owner, and the server checks the setup code.

/** Shortest setup code the server accepts, so it cannot be guessed by trying. */
export const MIN_SETUP_CODE_LENGTH = 12;

export type SetupCodeProblem = "not_configured" | "wrong";

/** Compares without stopping at the first different character. */
function sameText(a: string, b: string): boolean {
  let diff = a.length ^ b.length;
  const length = Math.max(a.length, b.length);
  for (let i = 0; i < length; i += 1) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return diff === 0;
}

/**
 * Why a typed setup code is refused, or null when it is the mill's code.
 * A missing or too-short stored code refuses everyone.
 */
export function setupCodeProblem(
  stored: string | undefined,
  typed: string,
): SetupCodeProblem | null {
  const expected = (stored ?? "").trim();
  if (expected.length < MIN_SETUP_CODE_LENGTH) return "not_configured";
  return sameText(expected, typed.trim()) ? null : "wrong";
}

export const SETUP_CODE_MESSAGES: Record<SetupCodeProblem, string> = {
  not_configured: "First-time setup is not ready yet: the setup code has not been saved.",
  wrong: "The setup code is not correct.",
};
