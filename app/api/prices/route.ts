import { marketJson, metadata } from "@/lib/market";
import { fetchGradedEstimate } from "@/lib/graded-lookup";
import { gradedKey } from "@/lib/graded-prices";
type PricePoint = { printingType: string; marketPrice: number | null };

function selectPrice(
  points: PricePoint[],
  printing: string,
  itemType: "card" | "sealed" | "merch" | "graded",
) {
  if (itemType === "merch") return null;
  if (itemType === "sealed")
    return points.find((point) => point.marketPrice != null)?.marketPrice ?? null;
  const normalized = printing.toLowerCase().replaceAll(/[^a-z]/g, "");
  const exact = points.find(
    (point) => point.printingType.toLowerCase().replaceAll(/[^a-z]/g, "") === normalized,
  );
  return (exact || points.find((point) => point.marketPrice != null))?.marketPrice ?? null;
}

type Key = { itemType: "graded" | "card" | "sealed"; printing: string; productId: number };
function valid(i: Key) {
  return (
    i &&
    Object.keys(i).length === 3 &&
    Number.isSafeInteger(i.productId) &&
    i.productId > 0 &&
    i.productId <= 2147483647 &&
    ["card", "sealed", "graded"].includes(i.itemType) &&
    typeof i.printing === "string" &&
    i.printing.trim().length > 0 &&
    i.printing.length <= 40 &&
    (i.itemType !== "graded" || !!gradedKey(i.printing))
  );
}
async function lookup(i: Key) {
  try {
    if (i.itemType === "graded") {
      const gradedEstimate = await fetchGradedEstimate(i.productId, i.printing);
      return { price: gradedEstimate.price, gradedEstimate };
    }
    const r = await fetch(
      "https://mpapi.tcgplayer.com/v2/product/" + i.productId + "/pricepoints",
      {
        cache: "no-store",
        headers: { "user-agent": "CardVault/8.1" },
        signal: AbortSignal.timeout(10000),
      },
    );
    if (!r.ok) return null;
    const price = selectPrice((await r.json()) as PricePoint[], i.printing, i.itemType);
    return price != null && Number.isFinite(price) && price >= 0 ? { price } : null;
  } catch {
    return null;
  }
}
export async function POST(request: Request) {
  const bad = () => marketJson({ errorCode: "INVALID_ID" }, { status: 400 });
  const body = (await request.json().catch(() => null)) as { items: Key[] } | null;
  if (
    !body ||
    Object.keys(body).length !== 1 ||
    !Array.isArray(body.items) ||
    !body.items.length ||
    body.items.length > 10 ||
    !body.items.every(valid)
  )
    return bad();
  const jobs = new Map<string, ReturnType<typeof lookup>>();
  const descriptions = new Map<number, ReturnType<typeof metadata>>();
  const quotes = await Promise.all(
    body.items.map(async (i) => {
      const k = JSON.stringify([i.productId, i.printing, i.itemType]);
      if (!jobs.has(k)) jobs.set(k, lookup(i));
      if (!descriptions.has(i.productId)) descriptions.set(i.productId, metadata(i.productId));
      const [quote, details] = await Promise.all([jobs.get(k), descriptions.get(i.productId)]);
      return quote ? { ...quote, details } : null;
    }),
  );
  return marketJson({ quotes });
}
