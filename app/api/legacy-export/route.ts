import { env } from "cloudflare:workers";
import { getChatGPTUser } from "@/app/chatgpt-auth";

type AggregateRow = {
  date: string;
  marketValue: number;
  adjustedValue: number;
  cost: number;
};

export const dynamic = "force-dynamic";
const headers = {
  "Cache-Control": "private, no-store",
  "CDN-Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
};
export async function GET() {
  const user = await getChatGPTUser();
  if (!user) return Response.json({ errorCode: "AUTH_REQUIRED" }, { status: 401, headers });
  const { results: items } = await env.DB.prepare(
    `SELECT id,product_id AS productId,source_id AS sourceId,source_url AS sourceUrl,name,item_type AS itemType,printing,quantity,market_price AS marketPrice,unit_cost AS unitCost,taxable,tax_rate AS taxRate,cost_source AS costSource,status,sold_at AS soldAt,sold_price AS soldPrice,sale_note AS saleNote,display_location AS displayLocation,image_url AS imageUrl,COALESCE(NULLIF(created_at,''),updated_at,'') AS createdAt,updated_at AS updatedAt FROM inventory WHERE owner_id=? ORDER BY CASE status WHEN 'holding' THEN 0 ELSE 1 END,id DESC`,
  )
    .bind(user.id)
    .all<{ id: number; prices?: Record<string, number> }>();
  const rows = await env.DB.prepare(
    "SELECT inventory_id,snapshot_date,market_price FROM roi_history WHERE owner_id=? AND market_price IS NOT NULL",
  )
    .bind(user.id)
    .all<{ inventory_id: number; snapshot_date: string; market_price: number }>();
  const byId = new Map(items.map((i) => [i.id, i]));
  for (const r of rows.results) {
    const i = byId.get(r.inventory_id);
    if (i && /^\d{4}-\d\d-\d\d$/.test(r.snapshot_date))
      (i.prices ??= {})[r.snapshot_date] = r.market_price;
  }
  const result = await env.DB.prepare(
    `SELECT h.snapshot_date AS date,
      SUM(CASE WHEN i.status='sold' AND h.snapshot_date>=i.sold_at THEN COALESCE(i.sold_price,0) ELSE h.quantity*h.market_price END) AS marketValue,
      SUM(CASE WHEN i.status='sold' AND h.snapshot_date>=i.sold_at THEN COALESCE(i.sold_price,0) ELSE h.quantity*h.market_price*h.cash_rate END) AS adjustedValue,
      SUM(h.quantity*h.unit_cost*(1+CASE WHEN h.taxable=1 THEN h.tax_rate/100.0 ELSE 0 END)) AS cost
    FROM roi_history h JOIN inventory i ON i.id=h.inventory_id AND i.owner_id=h.owner_id
    WHERE h.owner_id=? AND h.market_price IS NOT NULL AND h.unit_cost IS NOT NULL AND h.unit_cost>0
    GROUP BY h.snapshot_date ORDER BY h.snapshot_date ASC LIMIT 730`,
  )
    .bind(user.id)
    .all<AggregateRow>();
  return Response.json(
    {
      format: "pokevault-v1",
      items,
      nextId: items.reduce((n, i) => Math.max(n, i.id + 1), 1),
      history: result.results
        .filter((row) => row.cost > 0)
        .map((row) => ({
          date: row.date,
          marketRoi: ((row.marketValue - row.cost) / row.cost) * 100,
          adjustedRoi: ((row.adjustedValue - row.cost) / row.cost) * 100,
        })),
    },
    { headers },
  );
}
