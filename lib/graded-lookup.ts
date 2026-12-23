import { selectGradedEstimate } from "./graded-prices";

let resetAt = 0,
  used = 0;
export async function fetchGradedEstimate(productId: number, printing: string) {
  const key = process.env.POKEMON_PRICE_TRACKER_API_KEY;
  if (!key) throw new Error("Graded price service unavailable");
  if (Date.now() >= resetAt) {
    used = 0;
    resetAt = Date.now() + 60000;
  }
  if (++used > 20) throw Error("Graded price quota");
  const response = await fetch(
    `https://www.pokemonpricetracker.com/api/v2/cards?tcgPlayerId=${productId}&includeEbay=true`,
    {
      cache: "no-store",
      headers: { Authorization: `Bearer ${key}`, Accept: "application/json" },
      signal: AbortSignal.timeout(15000),
    },
  );
  if (!response.ok) throw new Error(`Graded price service HTTP ${response.status}`);
  const body = (await response.json()) as {
    data?: { tcgPlayerId?: unknown; ebay?: unknown };
  };
  if (String(body?.data?.tcgPlayerId) !== String(productId))
    throw new Error("Graded card mismatch");
  return selectGradedEstimate({ data: { ebay: body.data?.ebay ?? null } }, printing);
}
