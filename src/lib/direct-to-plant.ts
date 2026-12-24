// A Direct to Plant truck is unloaded the way Issue to Production loads: into the places
// picked for it, in the order they were picked, each filled up to its free capacity. The
// database applies the same two rules (`start_direct_to_plant_unload`, `complete_paddy_intake`).

export type UnloadPlace = {
  id: unknown;
  name?: unknown;
  quantity?: unknown;
  capacity?: unknown;
  activity_status?: unknown;
  loading_qty_qtl?: unknown;
};
export type UnloadShare = { id: string; name: string; quantity: number };

const round = (value: number) => Number(value.toFixed(3));

/** What a place can still take; a place without a capacity takes anything. */
export function freeCapacity(place: UnloadPlace): number {
  if (place.capacity == null) return Number.POSITIVE_INFINITY;
  const loading =
    String(place.activity_status ?? "")
      .trim()
      .toLowerCase() === "loading";
  const reserved = loading ? Number(place.loading_qty_qtl || 0) : 0;
  return Math.max(0, Number(place.capacity || 0) - Number(place.quantity || 0) - reserved);
}

/** The truck's weight spread over the picked places in fill order, and what does not fit. */
export function planUnload(
  order: readonly string[],
  places: readonly UnloadPlace[],
  quantity: number,
): { shares: UnloadShare[]; left: number } {
  let left = Math.max(0, Number(quantity) || 0);
  const shares: UnloadShare[] = [];
  for (const id of order) {
    if (left <= 0.0001) break;
    const place = places.find((item) => String(item.id) === String(id));
    if (!place || shares.some((share) => share.id === String(id))) continue;
    const take = round(Math.min(left, freeCapacity(place)));
    if (take <= 0) continue;
    shares.push({ id: String(id), name: String(place.name || "—"), quantity: take });
    left -= take;
  }
  return { shares, left: left <= 0.0001 ? 0 : round(left) };
}

/**
 * What each place is sent once the truck is weighed: the weighed quantity fills the places
 * in the order they were reserved, and the last one takes whatever is left.
 */
export function settleUnload(
  reserved: readonly { id: string; name?: string; quantity: number }[],
  weighed: number,
): UnloadShare[] {
  let left = Math.max(0, Number(weighed) || 0);
  return reserved.map((share, index) => {
    const last = index === reserved.length - 1;
    const take = round(Math.max(0, last ? left : Math.min(left, Number(share.quantity) || 0)));
    left -= take;
    return { id: share.id, name: share.name ?? "—", quantity: take };
  });
}
