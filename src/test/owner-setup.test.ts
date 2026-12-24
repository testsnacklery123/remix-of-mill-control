import { describe, expect, it } from "vitest";
import { setupCodeProblem } from "@/lib/owner-setup";

describe("first-time Owner setup code", () => {
  it("accepts the mill's setup code", () => {
    expect(setupCodeProblem("mill-setup-2026", "mill-setup-2026")).toBeNull();
    expect(setupCodeProblem("mill-setup-2026", "  mill-setup-2026 ")).toBeNull();
  });

  it("refuses a different code", () => {
    expect(setupCodeProblem("mill-setup-2026", "mill-setup-2027")).toBe("wrong");
    expect(setupCodeProblem("mill-setup-2026", "mill-setup-20260")).toBe("wrong");
    expect(setupCodeProblem("mill-setup-2026", "")).toBe("wrong");
  });

  it("refuses everyone while no code is saved or it is too short", () => {
    expect(setupCodeProblem(undefined, "")).toBe("not_configured");
    expect(setupCodeProblem("", "")).toBe("not_configured");
    expect(setupCodeProblem("short", "short")).toBe("not_configured");
  });
});
