# Roadmap

## Phase 1
- [x] Crypto provider chain and spot-only metal safety; gold connected, silver coverage remains blocked below
- [x] Technical engine: 10 MAs, momentum, pivots/Camarilla, trend & volatility, volume
- [x] Price action: BOS/CHoCH, order blocks, FVG, sweeps, divergences, candle patterns
- [x] Signal scoring (direction + strength), reasons, entry/SL/TP1-3, range filter
- [x] Multi-timeframe (15m, 1h, 4h, 1d, 1w) + advice
- [x] Dashboard + per-asset page with chart, risk calculator (Persian RTL)
- [x] Rename to Trading Club; golden candles background + golden bull image
- [x] Add cryptos ADA, RENDER, AVAX, LINK, XRP, UNI, SUI, SOL grouped by category
- [x] Full astrology page (all events, not lunar only) + astro markers on chart

## Money Flow Intelligence
- [x] Cross-markets: 28 markets including metals, indices, DXY, FX, energy, Treasuries and commodities
- [x] Relative-strength ranking and eight market ratios on 15m/1h/4h/1d/1w
- [x] Cycle phases and separate opportunity score; markdown/range are explicit fallback states
- [x] OKX OI/funding context and heuristic false-breakout checklist where available
- [x] Dollar/yield/VIX/stablecoin backdrop, CFTC COT positioning and fear & greed
- [x] Market Overview, strength map, Opportunity Scanner, Market Radar, per-asset intelligence
- [x] Downloadable on-demand market report and exploratory historical outcome frequencies
- [x] Desktop/mobile verification and 32 focused passing tests

## Design requests
- [x] Prominent golden-candles images and gilded visual accents
- [x] Zodiac-wheel and lunar-cycle imagery on astrology page
- [x] Visible creator credit: سازنده و برنامه‌نویس: مجتبی آزاده

## Pending external data and advanced services
- [x] Free official US macro observations: Fed balance sheet, US M2, reverse repo, effective Fed funds, 2Y/10Y yields, with observation dates
- [ ] Full global liquidity and point-in-time macro validation: global M2 and vintage datasets not connected; US observations do not replace global liquidity
- [ ] Actual ETF/exchange capital flows: reliable licensed data source not connected
- [ ] Calibrated ML and ten-year historical validation: point-in-time dataset and external model training required; current statistics are exploratory only
- [ ] Economic calendar with release alerts: verified economic release feed not connected
- [x] Persistent private trade journal: entry, stop, target, notes, open/closed status and deletion
- [ ] Scheduled daily reports and smart notifications: delivery channel and report timing required from user; verified economic feed still unavailable
- [ ] Full strategy backtest: reliable long-horizon historical coverage and execution assumptions required

## Spot metal correction
- [ ] Enable verified spot OHLC on all timeframes: gold connected; silver waiting on Twelve Data Grow/Venture entitlement
- [x] Never issue XAUUSD/XAGUSD signals from futures prices

- [x] Investigate free spot OHLC: Yahoo spot symbols unavailable; Dukascopy chart API bot-blocked and datafeed HTTP 429 in this runtime
- [ ] Replace paid partial spot coverage with free reliable coverage: blocked on reachable verified intraday/history source for both metals

## Current completion request
- [x] Audit remaining roadmap tasks and identify external blockers without inventing unavailable data
- [x] Restore golden header text and original golden bull on Markets
- [x] Add bull-versus-bear artwork to the home page
- [x] Add a real AI discussion assistant grounded in available market data, authenticated and privately saved
- [x] Verify two-message AI discussion and history reload, journal create/read/close/delete, all six official macro observations and desktop/mobile artwork; 51 tests passed

## Clean signal and silver quote request
- [x] Automatic four-stage clean-signal checklist on asset pages, connected to the same closed-candle trade plan and controlled risk inputs; research thresholds: opportunity ≥60, early trend ≤10 bars, entry proximity ≤0.5 ATR
- [x] Activate Gold API XAG/USD as an explicitly unverified silver reference price, separate from OHLC and all analysis
- [x] Verify four-stage rules, 1% acceptance / 2% rejection with live BTC data, silver reference display and desktop/mobile layouts without overflow; 56 focused tests passed
