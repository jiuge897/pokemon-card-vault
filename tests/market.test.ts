import assert from "node:assert/strict";
import { POST } from "../app/api/prices/route";
async function run() {
  let lookups = 0,
    prices = 0;
  const key = { productId: 12345, itemType: "card", printing: "Foil" };
  const call = (items: unknown[]) =>
    POST(
      new Request("https://example.org/api/prices", {
        method: "POST",
        body: JSON.stringify({ items }),
      }),
    );
  globalThis.fetch = async (url, opts) => {
    assert.equal(opts?.cache, "no-store");
    if (String(url).endsWith("/details")) {
      lookups++;
      return Response.json({
        productName: "Test",
        rarity: "Rare",
        setId: 1,
        setName: "Set",
        marketPrice: 800,
        private: "ignore",
      });
    }
    return Response.json([{ printingType: "Foil", marketPrice: ++prices }]);
  };
  for (const items of [
    [{ ...key, quantity: 1 }],
    [{ ...key, unitCost: 5 }],
    [{ ...key, productId: -1 }],
    Array(11).fill(key),
    [],
  ])
    assert.equal((await call(items)).status, 400);
  const first = await call([key, key]);
  assert.equal(first.headers.get("cache-control"), "private, no-store");
  const data = (await first.json()) as { quotes: unknown[] };
  assert.deepEqual(
    data.quotes,
    [0, 1].map(() => ({
      price: 1,
      details: { name: "Test", setName: "Set", setId: 1, rarity: "Rare" },
    })),
  );
  assert.equal(
    ((await (await call([key])).json()) as { quotes: { price: number }[] }).quotes[0].price,
    2,
  );
  assert.equal(lookups, 1);
  globalThis.fetch = async () => {
    throw new Error("offline");
  };
  assert.deepEqual(await (await call([key])).json(), { quotes: [null] });
  console.log("public metadata cache, fresh quotes, batch validation and error isolation passed");
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
