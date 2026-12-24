import { describe, expect, it } from "vitest";
import { batchTimes } from "@/lib/batch-times";

const at = (time: string) => new Date(`2026-12-24T${time}Z`).getTime();

describe("loading and unloading times on a Batch History card", () => {
  it("shows when a load was begun and when it landed", () => {
    const times = batchTimes({ loadedAt: "2026-12-24T09:50:40.590989Z", movementHistory: [] }, [
      { event_type: "loading_started", event_at: "2026-12-24T09:50:21.802987Z", workflow_id: "a" },
      { event_type: "loaded", event_at: "2026-12-24T09:50:40.590989Z", workflow_id: "a" },
    ]);
    expect(times.loadingStart).toBe(at("09:50:21.802"));
    expect(times.loadingEnd).toBe(at("09:50:40.590"));
    expect(times.unloadingStart).toBeNull();
    expect(times.unloadingEnd).toBeNull();
  });

  it("gives a load recorded in one step the same start and end", () => {
    const times = batchTimes({ loadedAt: at("09:08:00"), movementHistory: [] }, []);
    expect(times.loadingStart).toBe(at("09:08:00"));
    expect(times.loadingEnd).toBe(at("09:08:00"));
  });

  it("runs unloading from the first unload's start to the last unload's end", () => {
    const times = batchTimes(
      {
        loadedAt: at("09:08:00"),
        movementHistory: [
          { label: "Assigned to INPUT BATCH 6", createdAt: at("09:08:00") },
          { label: "Drained from INPUT BATCH 6", createdAt: at("09:13:06") },
          { label: "Drained from INPUT BATCH 6", createdAt: at("09:13:09") },
        ],
      },
      [
        { event_type: "unloading_started", event_at: "2026-12-24T09:12:55Z", workflow_id: "a" },
        { event_type: "unloading_started", event_at: "2026-12-24T09:12:55Z", workflow_id: "b" },
        { event_type: "unloaded", event_at: "2026-12-24T09:13:06Z", workflow_id: "a" },
        { event_type: "unloaded", event_at: "2026-12-24T09:13:09Z", workflow_id: "b" },
      ],
    );
    expect(times.unloadingStart).toBe(at("09:12:55"));
    expect(times.unloadingEnd).toBe(at("09:13:09"));
  });

  it("does not count the arrival from a machine as an unload of this place", () => {
    const times = batchTimes(
      {
        loadedAt: at("09:12:14"),
        movementHistory: [{ label: "Unloaded from dryer", createdAt: at("09:12:14") }],
      },
      [],
    );
    expect(times.unloadingStart).toBeNull();
    expect(times.unloadingEnd).toBeNull();
  });
});
