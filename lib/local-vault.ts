import { type GradedEstimate } from "./graded-prices";
type Details = {
  name: string | null;
  setName: string | null;
  setId: number | null;
  rarity: string | null;
};
export type InventoryRow = {
  details?: Details;
  prices?: Record<string, number>;
  gradedEstimate?: GradedEstimate;
  id: number;
  productId: number | null;
  sourceId: string | null;
  sourceUrl: string | null;
  name: string;
  itemType: "card" | "sealed" | "merch" | "graded";
  printing: string;
  quantity: number;
  marketPrice: number | null;
  unitCost: number | null;
  taxable: number;
  taxRate: number;
  costSource: "purchase" | "pulled";
  status: "holding" | "sold";
  soldAt: string | null;
  soldPrice: number | null;
  saleNote: string | null;
  displayLocation: "vault" | "binder" | "display";
  imageUrl: string | null;
  createdAt: string;
  updatedAt: string | null;
};
import { gradedPrinting, gradedKey } from "./graded-prices";
type Point = { date: string; marketRoi: number; adjustedRoi: number };
export type Save = {
  format: "pokevault-v1";
  items: InventoryRow[];
  history: Point[];
  nextId: number;
};
const empty = (): Save => ({ format: "pokevault-v1", items: [], history: [], nextId: 1 });
const money = (n: unknown) => typeof n === "number" && Number.isFinite(n) && n >= 0;
const id = (n: number | null) => Number.isSafeInteger(n) && Number(n) > 0;
function check(ok: unknown): asserts ok {
  if (!ok) throw Error("Invalid PokeVault data");
}
function validate(s: Save) {
  check(
    s?.format === "pokevault-v1" &&
      Array.isArray(s.items) &&
      Array.isArray(s.history) &&
      id(s.nextId),
  );
  const seen = new Set<number>();
  for (const i of s.items) {
    check(
      id(i.id) &&
        i.id < s.nextId &&
        !seen.has(i.id) &&
        id(i.quantity) &&
        typeof i.name === "string" &&
        i.name.trim() &&
        typeof i.printing === "string" &&
        i.printing.length <= 40,
    );
    seen.add(i.id);
    if (i.prices !== undefined)
      check(
        i.prices !== null &&
          typeof i.prices === "object" &&
          !Array.isArray(i.prices) &&
          Object.entries(i.prices).every(
            ([day, price]) => /^\d{4}-\d{2}-\d{2}$/.test(day) && money(price),
          ),
      );
    if (i.details)
      check(
        [i.details.name, i.details.rarity, i.details.setName].every(
          (v) => v === null || typeof v === "string",
        ) &&
          (i.details.setId === null || id(i.details.setId)),
      );
    check(
      ["merch", "sealed", "graded", "card"].includes(i.itemType) &&
        ["vault", "binder", "display"].includes(i.displayLocation),
    );
    check(
      i.itemType === "merch"
        ? typeof i.sourceId === "string" && /^[A-Z0-9-]{3,40}$/.test(i.sourceId)
        : id(i.productId),
    );
    check(i.itemType !== "graded" || gradedKey(i.printing));
    check(
      [i.marketPrice, i.unitCost, i.soldPrice].every((n) => n === null || money(n)) &&
        [0, 1].includes(i.taxable) &&
        money(i.taxRate) &&
        i.taxRate <= 25,
    );
    check(
      i.status === "holding" ||
        (i.status === "sold" &&
          money(i.soldPrice) &&
          typeof i.soldAt === "string" &&
          /^\d{4}-\d\d-\d\d$/.test(i.soldAt)),
    );
    check(
      typeof i.createdAt === "string" &&
        [i.updatedAt, i.saleNote].every((x) => x === null || typeof x === "string") &&
        ["purchase", "pulled"].includes(i.costSource),
    );
    for (const url of [i.imageUrl, i.sourceUrl])
      if (url != null) {
        check(typeof url === "string");
        const u = new URL(url);
        check(
          u.protocol === "https:" &&
            !u.username &&
            !u.password &&
            /(^|\.)(tcgplayer|pokemoncenter|scene7|pokemon)\.com$/.test(u.hostname),
        );
      }
    if (i.gradedEstimate) {
      const e = i.gradedEstimate;
      check(
        (e.price === null || money(e.price)) &&
          money(e.salesCount) &&
          [e.lastSaleAt, e.sourceUpdatedAt].every((d) => d === null || typeof d === "string"),
      );
    }
  }
  for (const h of s.history)
    check(
      typeof h.date === "string" &&
        /^\d{4}-\d\d-\d\d$/.test(h.date) &&
        Number.isFinite(h.marketRoi) &&
        Number.isFinite(h.adjustedRoi),
    );
  return s;
}
function snapshot(s: Save) {
  const date = new Date().toISOString().slice(0, 10);
  let cost = 0,
    market = 0,
    adjusted = 0;
  for (const i of s.items) {
    if (!i.unitCost || i.itemType === "merch") continue;
    const sold = i.status === "sold" && i.soldAt! <= date;
    if (!sold && i.marketPrice === null) continue;
    cost += i.quantity * i.unitCost * (1 + (i.taxable ? i.taxRate / 100 : 0));
    const value = sold ? i.soldPrice! : i.marketPrice! * i.quantity;
    market += value;
    adjusted += sold
      ? value
      : value * ({ card: 0.5, graded: 0.9, sealed: 0.8 } as const)[i.itemType];
  }
  s.history = s.history.filter((h) => h.date !== date);
  if (cost > 0)
    s.history.push({
      date,
      marketRoi: (100 * (market - cost)) / cost,
      adjustedRoi: (100 * (adjusted - cost)) / cost,
    });
}
// Read the latest revision and commit the entire change in one IndexedDB transaction.
function transact(edit?: (s: Save) => void, record = true): Promise<Save> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("PokeVault", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("saves");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      try {
        const tx = db.transaction("saves", edit ? "readwrite" : "readonly");
        const store = tx.objectStore("saves"),
          get = store.get("local");
        let save: Save;
        tx.onabort = () => reject(tx.error || new Error("Save failed"));
        tx.oncomplete = () => resolve(save);
        get.onsuccess = () => {
          try {
            save = validate(get.result ?? empty());
            if (edit) {
              edit(save);
              save.items.sort(
                (a, b) => Number(a.status === "sold") - Number(b.status === "sold") || b.id - a.id,
              );
              if (record) snapshot(save);
              store.put(validate(save), "local");
            }
          } catch (e) {
            tx.abort();
            reject(e);
          }
        };
      } catch (e) {
        reject(e);
      } finally {
        db.close();
      }
    };
  });
}
export const readSave = () => transact();
export function restore(text: string) {
  const next = validate(JSON.parse(text));
  return transact((s) => {
    if (s.items.length || s.history.length) throw Error("Restore requires an empty vault");
    Object.assign(s, next);
  }, false);
}
type Input = {
  name: string;
  quantity: number;
  itemType: string;
  productId?: number | null;
  sourceId?: string;
  sourceUrl?: string;
  imageUrl?: string;
  officialPrice?: number;
  printing?: string;
  grader?: string;
  grade?: string | number;
  unitCost?: number | null;
  taxable?: boolean;
  taxRate?: number;
  costSource?: string;
};
export function add(b: Input) {
  return transact((s) => {
    const itemType = b.itemType as InventoryRow["itemType"],
      merch = itemType === "merch",
      now = new Date().toISOString();
    const printing = merch
      ? "Official Price"
      : itemType === "graded"
        ? gradedPrinting(b.grader, b.grade)
        : itemType === "sealed"
          ? "Sealed"
          : b.printing;
    check(printing && id(b.quantity));
    const old = s.items.find(
      (i) =>
        i.status === "holding" &&
        i.itemType === itemType &&
        i.printing === printing &&
        (merch ? i.sourceId === b.sourceId : i.productId === b.productId),
    );
    const row: InventoryRow = old ?? {
      id: s.nextId++,
      productId: merch ? null : b.productId!,
      sourceId: merch ? b.sourceId! : null,
      sourceUrl: merch ? "https://www.pokemoncenter.com/product/" + b.sourceId : null,
      name: b.name,
      itemType,
      printing,
      quantity: 0,
      marketPrice: null,
      unitCost: null,
      taxable: 0,
      taxRate: 0,
      costSource: "purchase",
      status: "holding",
      soldAt: null,
      soldPrice: null,
      saleNote: null,
      displayLocation: "vault",
      imageUrl: merch
        ? b.imageUrl || null
        : "https://tcgplayer-cdn.tcgplayer.com/product/" + b.productId + "_400w.jpg",
      createdAt: now,
      updatedAt: null,
    };
    row.quantity += b.quantity;
    row.name = b.name;
    if (merch) {
      row.marketPrice = b.officialPrice!;
      row.updatedAt = now;
      (row.prices ??= {})[now.slice(0, 10)] = b.officialPrice!;
    }
    if (b.unitCost != null) setCost(row, b);
    if (!old) s.items.push(row);
  });
}
function setCost(
  i: InventoryRow,
  b: Pick<Input, "unitCost" | "taxable" | "taxRate" | "costSource">,
) {
  i.unitCost = b.unitCost ?? null;
  i.taxable = Number(i.unitCost !== null && !!b.taxable);
  i.taxRate = i.taxable ? (b.taxRate ?? 0) : 0;
  i.costSource = i.itemType === "card" && b.costSource === "pulled" ? "pulled" : "purchase";
}
type Change = { id: number } & (
  | { action: "delete" }
  | {
      action: "cost";
      unitCost: number | null;
      taxable: boolean;
      taxRate: number;
      costSource: string;
    }
  | { action: "sell"; soldPrice: number; soldAt: string; saleNote: string }
  | { action: "display"; displayLocation: InventoryRow["displayLocation"] }
  | { action: "quantity"; delta: 1 | -1 }
);
export function change(b: Change) {
  return transact((s) => {
    const i = s.items.find((i) => i.id === b.id);
    check(i);
    if (b.action === "delete") {
      s.items = s.items.filter((x) => x !== i);
      return;
    }
    if (b.action === "cost") {
      setCost(i, b);
      return;
    }
    check(i.status === "holding");
    if (b.action === "display") i.displayLocation = b.displayLocation;
    if (b.action === "quantity") i.quantity = Math.max(1, i.quantity + b.delta);
    if (b.action === "sell") {
      i.status = "sold";
      i.soldAt = b.soldAt;
      i.soldPrice = b.soldPrice;
      i.saleNote = b.saleNote.trim() || null;
    }
  });
}
export function priceKey({ productId, printing, itemType }: InventoryRow) {
  return { productId, printing, itemType };
}
export async function refresh(force = false) {
  const before = await readSave();
  const due = before.items.filter(
    (i) =>
      i.itemType !== "merch" &&
      (force || !i.updatedAt || Date.parse(i.updatedAt) < Date.now() - 86400000),
  );
  const keys = [...new Map(due.map((i) => [JSON.stringify(priceKey(i)), priceKey(i)])).values()];
  let updated = 0,
    failed = 0,
    gradedFailed = 0;
  for (let n = 0; n < keys.length; n += 10) {
    const batch = keys.slice(n, n + 10);
    let quotes: { price: number; details?: Details; gradedEstimate?: GradedEstimate }[] = [];
    try {
      const r = await fetch("/api/prices", {
        method: "POST",
        cache: "no-store",
        credentials: "omit",
        referrerPolicy: "no-referrer",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: batch }),
        signal: AbortSignal.timeout(30000),
      });
      if (r.ok) {
        const data = (await r.json()) as { quotes: typeof quotes };
        if (Array.isArray(data.quotes) && data.quotes.length === batch.length) quotes = data.quotes;
      }
    } catch {
      /* Keep previous values on network failures. */
    }
    if (!quotes.length) {
      failed += keys.length - n;
      break;
    }
    await transact((s) =>
      batch.forEach((key, k) => {
        const q = quotes[k];
        if (!q || !money(q.price)) {
          failed++;
          if (key.itemType === "graded") gradedFailed++;
          return;
        }
        for (const row of s.items) {
          if (JSON.stringify(priceKey(row)) !== JSON.stringify(key)) continue;
          const prior = due.find((i) => i.id === row.id);
          if (!prior || prior.updatedAt !== row.updatedAt) continue;
          row.marketPrice = q.price;
          row.updatedAt = new Date().toISOString();
          (row.prices ??= {})[row.updatedAt.slice(0, 10)] = q.price;
          if (q.details) row.details = q.details;
          if (q.gradedEstimate) row.gradedEstimate = q.gradedEstimate;
          updated++;
        }
      }),
    );
  }
  return { ...(await readSave()), updated, failed, gradedFailed };
}
