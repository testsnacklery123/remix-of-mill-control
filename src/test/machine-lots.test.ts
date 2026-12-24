import { describe, expect, it } from "vitest";
import { machineLots } from "@/lib/machine-lots";

const describeBatch = (operation: Record<string, any>) => ({
  variety: operation["source_variety"],
  process: operation["source_process"],
});

describe("what a cooker or boiler holds for the mismatch warning", () => {
  const operations = [
    {
      id: "op-7",
      cooker_id: "cooker-1",
      status: "issued",
      // Set as soon as the load is in the machine; the batch is still inside.
      transfer_completed_at: "2026-12-24T09:13:26Z",
      source_variety: "VAR-A",
      source_process: "raw rice",
    },
    { id: "op-8", cooker_id: "cooker-2", status: "unloaded", source_variety: "VAR-A" },
    { id: "op-9", cooker_id: "cooker-2", status: "cooking", source_variety: "VAR-B" },
  ];
  const holdings = [
    { cooker_id: "cooker-1", plant_batch_id: "pb-14", quantity: 5, status: "open" },
    { cooker_id: "cooker-1", plant_batch_id: "pb-3", quantity: 5, status: "closed" },
  ];
  const plantBatches = [{ id: "pb-14", variety: "VAR-B", process: "steam rice" }];
  const lots = (machineId: string) =>
    machineLots({ machineId, operations, holdings, plantBatches, describe: describeBatch });

  it("counts a batch whose transfer in is complete, and the loads waiting to start", () => {
    expect(lots("cooker-1")).toEqual([
      { variety: "VAR-A", process: "raw rice", batchId: "op-7" },
      { variety: "VAR-B", process: "steam rice", batchId: "pb-14", quantity: 5 },
    ]);
  });
  it("leaves out batches that have been unloaded and other machines", () => {
    expect(lots("cooker-2").map((lot) => lot.batchId)).toEqual(["op-9"]);
    expect(lots("cooker-3")).toEqual([]);
  });
});
