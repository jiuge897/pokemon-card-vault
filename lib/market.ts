// Cache only an allowlisted projection of the public catalog. Never cache a raw upstream response.
export function marketJson(body: unknown, init: ResponseInit = {}) {
  return Response.json(body, {
    ...init,
    headers: { "Cache-Control": "private, no-store", "CDN-Cache-Control": "no-store" },
  });
}
type Details = {
  name: string | null;
  setName: string | null;
  setId: number | null;
  rarity: string | null;
};
const catalog = new Map<number, { until: number; details: Details }>();
const label = (v: unknown) => (typeof v === "string" ? v.trim().slice(0, 160) : null);
export async function metadata(id: number) {
  const hit = catalog.get(id);
  if (hit && hit.until > Date.now()) return hit.details;
  try {
    const r = await fetch("https://mp-search-api.tcgplayer.com/v1/product/" + id + "/details", {
      cache: "no-store",
      signal: AbortSignal.timeout(3500),
    });
    if (!r.ok) return null;
    const d = (await r.json()) as Record<string, unknown>;
    const setId = Number(d.setId);
    const details = {
      name: label(d.productName ?? d.name),
      setName: label(d.setName),
      setId: Number.isSafeInteger(setId) && setId > 0 ? setId : null,
      rarity: label(d.rarity),
    };
    if (catalog.size >= 2000) catalog.delete(catalog.keys().next().value!);
    catalog.set(id, { until: Date.now() + 7 * 86400000, details });
    return details;
  } catch {
    return null;
  }
}
