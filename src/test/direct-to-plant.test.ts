import { describe, expect, it } from "vitest";
import { planUnload, settleUnload } from "@/lib/direct-to-plant";

const places = [
  { id: "silo", name: "Silo 1", quantity: 40, capacity: 50 },
  { id: "dryer", name: "Dryer 1", quantity: 0, capacity: 30 },
  {
    id: "busy",
    name: "Silo 2",
    quantity: 10,
    capacity: 50,
    activity_status: "loading",
    loading_qty_qtl: 40,
  },
];

describe("Direct to Plant unloading into several places", () => {
  it("fills the picked places in order, each up to its free capacity", () => {
    const plan = planUnload(["silo", "dryer"], places, 25);
    expect(plan.shares).toEqual([
      { id: "silo", name: "Silo 1", quantity: 10 },
      { id: "dryer", name: "Dryer 1", quantity: 15 },
    ]);
    expect(plan.left).toBe(0);
  });

  it("reports what the picked places cannot hold", () => {
    expect(planUnload(["silo"], places, 25).left).toBe(15);
    expect(planUnload(["busy"], places, 5).left).toBe(5);
  });

  it("sends the weighed quantity in the same order, the last place taking less", () => {
    const sent = settleUnload(
      [
        { id: "silo", name: "Silo 1", quantity: 10 },
        { id: "dryer", name: "Dryer 1", quantity: 15 },
      ],
      18,
    );
    expect(sent.map((share) => share.quantity)).toEqual([10, 8]);
  });
});
