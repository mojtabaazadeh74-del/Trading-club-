<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules
- `noUncheckedIndexedAccess` is off in tsconfig: the indicator/astro engines index numeric arrays in tight loops and guard with `isNum`/length checks instead.
- Astrology is computed in the browser (Web Worker in `src/lib/astro/`), never on the server: the event search is CPU-heavy for edge workers.
- Dashboard cards fetch one asset per server call; only the core assets are loaded in the route loader, to keep each request's outbound fetch count small.
- Crypto candles go through a provider chain (Binance → Kraken → OKX) in `data.server.ts`: Binance refuses some server regions, including the published edge.

- Money-flow calculations run in a browser Web Worker, using one market/timeframe per RPC; heavy cross-market comparisons must not consume edge CPU.
- Treat volume-derived flow and macro proxies as limited evidence, never actual ETF/exchange capital transfers; unavailable data remains unavailable.
- Historical frequencies use closed candles and causal features, and are explicitly exploratory rather than calibrated predictive probabilities.
- Keep cycle strength separate from opportunity scoring; the scanner links to the same canonical asset pages as the market dashboard.

- XAUUSD/XAGUSD use spot OHLC only; when spot access fails, stop analysis rather than silently substitute COMEX futures or tokenized metals.
- AI discussion runs through an authenticated streaming HTTP route on the gateway; fetch one selected market/timeframe and analyze closed candles to ground answers without edge-heavy cross-market computations.
- Assistant conversations and trade journals are owner-scoped Cloud tables; browser reads/writes use RLS and streaming handlers verify the bearer token before accessing user data.
- Official US macro observations use one FRED CSV series per server call; preserve publication dates, units and missing values, and keep them separate from the unvalidated global-liquidity score.
- Clean-signal checks share one flow worker with asset intelligence and use closed-candle reports and controlled risk inputs; this prevents mismatched trade plans or duplicate cross-market computations.
- Unverified silver reference quotes are a separate report field, never OHLC, signal inputs or flow data; this permits a clearly labeled reference price without weakening spot-only analysis.
