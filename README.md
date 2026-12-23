# PokeVault · Local saves / 本地存档

[Live site](https://vault.ianghost.com) · Sites version 27 · 2026-12-23

Normal use requires no login. The original D1 binding is used only to import an authenticated player's legacy inventory.

## Player data

The browser saves the collection, sales, costs, display settings, latest quotes, daily prices and ROI chart in IndexedDB on this origin. Portfolio calculations run in the React client. There is one vault per browser profile and origin. Other users of the same profile can see it. Use a separate profile on shared devices. Clearing site data, private sessions and browser eviction can erase the vault. Back up the unencrypted JSON somewhere private. CSV is for reporting.

## Pricing

The client reads its save first. Opening the page refreshes missing or stale quotes after 24 hours. Manual refresh requests fresh prices. Each batch contains up to ten distinct product IDs with printing and item type. Duplicate lookups within a request share work. Failed lookups preserve the last saved price. The last successful quote per UTC day is retained in each item. Market quotes and graded prices are never written to application storage on the server. Public product details are cached in memory for up to seven days (2,000 products per worker). Set lists may be cached for twelve hours. Quote responses use no-store. Upstream providers and infrastructure can observe network requests. Avoid logging bodies and bypass CDN caching on quote routes.

## Migration

1. In an empty local vault, select **Import legacy account**. If prompted, sign in to the original account and select the button again.
2. Check quantities, costs, sales and available historical prices, then use **Back up** to download the local JSON. Import never replaces a nonempty vault or deletes cloud records.
3. The read-only legacy endpoint relies on the trusted ChatGPT Sites authentication gateway. Remove the endpoint and its UI before moving to a standalone server without that gateway. The standalone migration HTML is only for earlier releases with the old inventory routes.

## Development

Use Node 22.13+ and npm ci, then npm run dev or npm run build. Set POKEMON_PRICE_TRACKER_API_KEY only in the server environment for graded estimates. Proxy limits should cap request sizes and public lookup traffic across replicas. Existing Drizzle files describe the legacy database only. Do not run migrations for this client.

Run the following commands after installing dependencies. The local transaction tests use a storage double. Also exercise restore, reload and storage denial in target browsers before deploying.

```sh
node --import tsx tests/local-vault.test.mjs
node --import tsx tests/market.test.ts
node tests/graded-prices.test.mjs
```

## 中文说明

免登录使用。浏览器前端根据本机存档计算库存市值、折现、成本与收益。每次成功刷新后自动写入本机存档，按 UTC 日期保留当日最后一次报价。接口仅缓存公开卡片资料和卡组目录，不保存私人库存、成交记录或价格。评级卡需在服务端配置密钥。

同一浏览器配置和网站地址共用一份存档。清除网站数据、无痕模式或浏览器回收空间可能导致丢失。请定期导出 JSON 并妥善保管，换设备时在空仓库恢复。在空仓库点击「导入旧账号存档」，如需登录，请使用原账号验证后再次点击。导入会保留已有的历史报价和收益曲线，不会删除旧库记录。迁移至独立服务器前应移除依赖原平台身份验证的旧档接口及入口。

PokeVault is independent of Pokémon, Nintendo, Creatures, Game Freak, TCGplayer and Pokémon Center.

## License / 许可证

PokeVault’s original code and documentation are available under the [MIT + NO CLAUDE License (MITNC-1.0)](LICENSE). Section 2 excludes Anthropic and the other parties it defines. Earlier copies distributed under MIT retain their original terms.

Third-party code and assets retain their own licenses. See [third-party notices](THIRD_PARTY_NOTICES.md).

PokeVault 的原创代码和文档采用 [MIT + NO CLAUDE 许可证（MITNC-1.0）](LICENSE)。第 2 条列明了不获授权的主体，包括 Anthropic。此前按 MIT 许可分发的副本仍适用原条款。

第三方代码和素材沿用各自的许可，详见[第三方声明](THIRD_PARTY_NOTICES.md)。
