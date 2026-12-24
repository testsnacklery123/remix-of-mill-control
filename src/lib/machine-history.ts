// The Batch History of a cooker or boiler, read from the machine's own batches.
//
// A load reaches a cooker or boiler either issued from a silo or unloaded into it from another
// machine; the stock rows only record the second kind, so the history is built from the batches
// the machine cooked and the loads still waiting in it.
import type { InventoryEntry } from "./inventory";
import { sentenceCaseProcess } from "./format";

type Row = Record<string, any>;

function toTime(value: unknown) {
  if (value == null || value === "") return null;
  const time = new Date(String(value)).getTime();
  return Number.isFinite(time) && time > 0 ? time : null;
}

function first(value: unknown): Row | undefined {
  return Array.isArray(value) ? value.find(Boolean) : ((value as Row | null) ?? undefined);
}

function times(values: unknown[]) {
  return values.map(toTime).filter((time): time is number => time != null);
}

export function buildMachineHistoryEntries(input: {
  machineId: unknown;
  machineType: unknown;
  /** Batches whose transfer into the machine is complete. */
  operations: readonly Row[];
  /** Loads that arrived from another place, waiting (`open`) or already started (`closed`). */
  holdings: readonly Row[];
}): InventoryEntry[] {
  const id = String(input.machineId ?? "");
  if (!id) return [];
  const boiler = input.machineType === "boiler";
  const holdings = input.holdings.filter((entry) => String(entry["cooker_id"]) === id);

  const batches = input.operations
    .filter(
      (operation) => String(operation["cooker_id"]) === id && operation["transfer_completed_at"],
    )
    .map((operation): InventoryEntry => {
      const batch = first(operation["cooker_plant_batches"]);
      const sources: Row[] = Array.isArray(operation["cooker_operation_sources"])
        ? operation["cooker_operation_sources"]
        : [];
      const plantBatchIds = new Set(
        [operation["plant_batch_id"], ...sources.map((source) => source["plant_batch_id"])]
          .filter(Boolean)
          .map(String),
      );
      // A batch made of loads that arrived from another machine was loaded when they arrived.
      const arrivals = holdings.filter(
        (entry) => entry["status"] !== "open" && plantBatchIds.has(String(entry["plant_batch_id"])),
      );
      const arrivalStarts = times(arrivals.map((entry) => entry["entered_at"]));
      const arrivalEnds = times(
        arrivals.map((entry) => entry["transferred_at"] ?? entry["entered_at"]),
      );
      const loadingEnd = arrivalEnds.length
        ? Math.max(...arrivalEnds)
        : toTime(operation["transfer_completed_at"]);
      const loadingStart = arrivalStarts.length
        ? Math.min(...arrivalStarts)
        : (toTime(operation["issued_at"]) ?? loadingEnd);
      const unloadingEnd = toTime(operation["unload_completed_at"]);
      const unloadingStart = toTime(operation["unload_started_at"]) ?? unloadingEnd;
      const quantity = Number(batch?.["total_quantity"] ?? operation["quantity"] ?? 0);
      const number = batch?.["batch_number"] ?? operation["batch_number"];
      const name = boiler ? "Boiling Batch" : "Cooking Batch";
      const machine = boiler ? "boiler" : "cooker";
      return {
        id: `machine-history-${operation["id"]}`,
        lotNumber: "—",
        variety: String(operation["source_variety"] || batch?.["variety"] || "—"),
        quantity,
        processStage: sentenceCaseProcess(
          operation["source_process"] || operation["process"] || batch?.["process"] || "",
        ),
        sourceLabel: number == null ? name : `${name} ${number}`,
        loadedAt: loadingEnd,
        unloadedAt: unloadingEnd,
        recordedTimes: { loadingStart, loadingEnd, unloadingStart, unloadingEnd },
        movementHistory: [
          {
            id: `machine-history-${operation["id"]}-loaded`,
            label: `Loaded into ${machine}`,
            qty: quantity,
            createdAt: loadingEnd,
          },
          ...(unloadingEnd == null
            ? []
            : [
                {
                  id: `machine-history-${operation["id"]}-unloaded`,
                  label: `Unloaded from ${machine}`,
                  qty: quantity,
                  createdAt: unloadingEnd,
                },
              ]),
        ],
      };
    });

  const waiting = holdings
    .filter((entry) => entry["status"] === "open")
    .map((entry): InventoryEntry => {
      const plantBatch = first(entry["plant_batches"]);
      const loadingEnd = toTime(entry["transferred_at"]);
      const loadingStart = toTime(entry["entered_at"]) ?? loadingEnd;
      const number = plantBatch?.["plant_batch_number"];
      return {
        id: `machine-history-waiting-${entry["id"]}`,
        lotNumber: "—",
        variety: String(plantBatch?.["variety"] || "—"),
        quantity: Number(entry["quantity"] ?? 0),
        processStage: sentenceCaseProcess(plantBatch?.["process"] || ""),
        sourceLabel: number == null ? "Plant Batch" : `Plant Batch ${number}`,
        loadedAt: loadingEnd ?? loadingStart,
        unloadedAt: null,
        recordedTimes: { loadingStart, loadingEnd, unloadingStart: null, unloadingEnd: null },
        movementHistory: [],
      };
    });

  return [...batches, ...waiting].sort((a, b) => Number(b.loadedAt ?? 0) - Number(a.loadedAt ?? 0));
}
