// Brakes per server process: at most `max` calls per key within `windowMs`. Keeps AI costs, uploads and
// mail within reason when one login keeps calling. A restart resets them; that is enough for this purpose.
const hits = new Map<string, number[]>();

/** True when the call must wait; otherwise counts it. */
export function braked(kind: string, key: string, max: number, windowMs: number): boolean {
  const id = `${kind}:${key}`;
  const now = Date.now();
  const recent = (hits.get(id) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= max) {
    hits.set(id, recent);
    return true;
  }
  recent.push(now);
  hits.set(id, recent);
  // Old keys go once the map grows, so it cannot fill memory.
  if (hits.size > 10_000) for (const [k, v] of hits) if (!v.some((t) => now - t < windowMs)) hits.delete(k);
  return false;
}

export const HOUR = 60 * 60_000;
/** AI reads per login per hour (documents, forms, quick start, procedure, hazard analysis). */
export const AI_PER_HOUR = 40;
/** Uploads per login per hour. */
export const UPLOADS_PER_HOUR = 300;

/** How many calls were counted for this key within the window (counts nothing). */
export function counted(kind: string, key: string, windowMs: number): number {
  const now = Date.now();
  return (hits.get(`${kind}:${key}`) ?? []).filter((t) => now - t < windowMs).length;
}
