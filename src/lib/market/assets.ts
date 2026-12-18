export type AssetId =
  | "gold"
  | "silver"
  | "platinum"
  | "palladium"
  | "btc"
  | "eth"
  | "sol"
  | "ada"
  | "avax"
  | "sui"
  | "xrp"
  | "link"
  | "uni"
  | "render"
  | "dxy"
  | "ndx"
  | "spx"
  | "dji"
  | "eur"
  | "jpy"
  | "chf"
  | "oil"
  | "natgas"
  | "us10y"
  | "us2y"
  | "copper"
  | "wheat"
  | "corn";

/** Background-only series used by the macro liquidity engine (not shown as markets). */
export type MacroId = "tnx" | "vix";

export type AssetGroup =
  | "metals"
  | "majors"
  | "layer1"
  | "payments"
  | "infra"
  | "ai"
  | "indices"
  | "fx"
  | "energy"
  | "bonds"
  | "commodities"
  | "macro";

/** Wide market family used by the money-flow engine (capital rotates between sectors). */
export type Sector = "metals" | "crypto" | "indices" | "fx" | "energy" | "bonds" | "commodities" | "macro";

export type Asset = {
  id: AssetId | MacroId;
  ticker: string;
  short: string;
  name: string;
  kind: "metal" | "crypto" | "index" | "fx" | "energy" | "bond" | "commodity" | "macro";
  group: AssetGroup;
  sector: Sector;
  decimals: number;
  /** False when the data source has no real traded volume (spot FX, DXY, yields). */
  hasVolume: boolean;
  /** Unit shown in the risk calculator. */
  unit: string;
  binance?: string;
  /** Kraken pair: fallback when Binance blocks the server's region. */
  kraken?: string;
  /** OKX instrument: second fallback. */
  okx?: string;
  yahoo?: string;
  twelve?: string;
  /** CFTC contract code + report family, for big-trader (COT) positioning. */
  cot?: { code: string; report: "disagg" | "tff" };
};

export const GROUPS: { id: Exclude<AssetGroup, "macro">; title: string; eyebrow: string; blurb: string }[] = [
  { id: "metals", title: "فلزات گرانبها", eyebrow: "Precious metals", blurb: "طلا، نقره، پلاتین و پالادیوم" },
  { id: "majors", title: "پادشاهان بازار کریپتو", eyebrow: "Market leaders", blurb: "بیت‌کوین و اتریوم، جهت‌دهنده کل بازار" },
  { id: "layer1", title: "بلاکچین‌های لایه ۱", eyebrow: "Layer-1 platforms", blurb: "پلتفرم‌های قرارداد هوشمند رقیب اتریوم" },
  { id: "payments", title: "پرداخت و انتقال", eyebrow: "Payments", blurb: "شبکه‌های پرداخت و انتقال بین‌المللی" },
  { id: "infra", title: "زیرساخت و دیفای", eyebrow: "Oracles & DeFi", blurb: "اوراکل داده و صرافی غیرمتمرکز" },
  { id: "ai", title: "هوش مصنوعی و رندر", eyebrow: "AI & compute", blurb: "پردازش و رندر غیرمتمرکز" },
  { id: "indices", title: "شاخص‌ها و دلار", eyebrow: "Indices & dollar", blurb: "DXY، نزدک، S&P500 و داوجونز" },
  { id: "fx", title: "ارزها", eyebrow: "Currencies", blurb: "یورو، ین و فرانک در برابر دلار" },
  { id: "energy", title: "انرژی", eyebrow: "Energy", blurb: "نفت خام و گاز طبیعی" },
  { id: "bonds", title: "اوراق قرضه آمریکا", eyebrow: "US Treasuries", blurb: "قیمت قراردادهای اوراق ۲ و ۱۰ ساله" },
  { id: "commodities", title: "کالاها", eyebrow: "Commodities", blurb: "مس، گندم و ذرت" },
];

export const SECTORS: { id: Exclude<Sector, "macro">; title: string }[] = [
  { id: "metals", title: "فلزات" },
  { id: "crypto", title: "کریپتو" },
  { id: "indices", title: "شاخص‌های سهام" },
  { id: "fx", title: "ارزها و دلار" },
  { id: "energy", title: "انرژی" },
  { id: "bonds", title: "اوراق" },
  { id: "commodities", title: "کالاها" },
];

const crypto = (id: AssetId, short: string, name: string, group: AssetGroup, decimals: number, cot?: string): Asset => ({
  id,
  ticker: `${short}USDT`,
  short,
  name,
  kind: "crypto",
  group,
  sector: "crypto",
  decimals,
  hasVolume: true,
  unit: short,
  binance: `${short}USDT`,
  kraken: `${short === "BTC" ? "XBT" : short}USD`,
  okx: `${short}-USDT`,
  ...(cot ? { cot: { code: cot, report: "tff" as const } } : {}),
});

type YahooSpec = Omit<Asset, "binance" | "kraken" | "okx">;
const yh = (a: YahooSpec): Asset => a;

export const ASSETS: Asset[] = [
  yh({ id: "gold", ticker: "XAUUSD", short: "GOLD", name: "انس طلا", kind: "metal", group: "metals", sector: "metals", decimals: 2, hasVolume: true, unit: "انس", yahoo: "GC=F", twelve: "XAU/USD", cot: { code: "088691", report: "disagg" } }),
  yh({ id: "silver", ticker: "XAGUSD", short: "SILVER", name: "انس نقره", kind: "metal", group: "metals", sector: "metals", decimals: 3, hasVolume: true, unit: "انس", yahoo: "SI=F", twelve: "XAG/USD", cot: { code: "084691", report: "disagg" } }),
  yh({ id: "platinum", ticker: "XPTUSD", short: "PLAT", name: "پلاتین", kind: "metal", group: "metals", sector: "metals", decimals: 2, hasVolume: true, unit: "انس", yahoo: "PL=F", cot: { code: "076651", report: "disagg" } }),
  yh({ id: "palladium", ticker: "XPDUSD", short: "PALL", name: "پالادیوم", kind: "metal", group: "metals", sector: "metals", decimals: 2, hasVolume: true, unit: "انس", yahoo: "PA=F", cot: { code: "075651", report: "disagg" } }),
  crypto("btc", "BTC", "بیت‌کوین", "majors", 2, "133741"),
  crypto("eth", "ETH", "اتریوم", "majors", 2, "146021"),
  crypto("sol", "SOL", "سولانا", "layer1", 2),
  crypto("ada", "ADA", "کاردانو (آدا)", "layer1", 4),
  crypto("avax", "AVAX", "آوالانچ (اواکس)", "layer1", 3),
  crypto("sui", "SUI", "سویی", "layer1", 4),
  crypto("xrp", "XRP", "ریپل", "payments", 4),
  crypto("link", "LINK", "چین‌لینک", "infra", 3),
  crypto("uni", "UNI", "یونی‌سواپ", "infra", 3),
  crypto("render", "RENDER", "رندر", "ai", 3),
  yh({ id: "dxy", ticker: "DXY", short: "DXY", name: "شاخص دلار", kind: "index", group: "indices", sector: "fx", decimals: 3, hasVolume: false, unit: "واحد", yahoo: "DX-Y.NYB", cot: { code: "098662", report: "tff" } }),
  yh({ id: "ndx", ticker: "NDX", short: "NDX", name: "نزدک ۱۰۰", kind: "index", group: "indices", sector: "indices", decimals: 2, hasVolume: true, unit: "واحد", yahoo: "^NDX", cot: { code: "209742", report: "tff" } }),
  yh({ id: "spx", ticker: "SPX", short: "SPX", name: "S&P 500", kind: "index", group: "indices", sector: "indices", decimals: 2, hasVolume: true, unit: "واحد", yahoo: "^GSPC", cot: { code: "13874A", report: "tff" } }),
  yh({ id: "dji", ticker: "DJI", short: "DJI", name: "داوجونز", kind: "index", group: "indices", sector: "indices", decimals: 2, hasVolume: true, unit: "واحد", yahoo: "^DJI", cot: { code: "124603", report: "tff" } }),
  yh({ id: "eur", ticker: "EURUSD", short: "EUR", name: "یورو", kind: "fx", group: "fx", sector: "fx", decimals: 5, hasVolume: false, unit: "یورو", yahoo: "EURUSD=X", cot: { code: "099741", report: "tff" } }),
  yh({ id: "jpy", ticker: "JPYUSD", short: "JPY", name: "ین ژاپن", kind: "fx", group: "fx", sector: "fx", decimals: 7, hasVolume: false, unit: "ین", yahoo: "JPYUSD=X", cot: { code: "097741", report: "tff" } }),
  yh({ id: "chf", ticker: "CHFUSD", short: "CHF", name: "فرانک سوئیس", kind: "fx", group: "fx", sector: "fx", decimals: 5, hasVolume: false, unit: "فرانک", yahoo: "CHFUSD=X", cot: { code: "092741", report: "tff" } }),
  yh({ id: "oil", ticker: "WTI", short: "OIL", name: "نفت خام WTI", kind: "energy", group: "energy", sector: "energy", decimals: 2, hasVolume: true, unit: "بشکه", yahoo: "CL=F", cot: { code: "067651", report: "disagg" } }),
  yh({ id: "natgas", ticker: "NATGAS", short: "GAS", name: "گاز طبیعی", kind: "energy", group: "energy", sector: "energy", decimals: 3, hasVolume: true, unit: "MMBtu", yahoo: "NG=F", cot: { code: "023651", report: "disagg" } }),
  yh({ id: "us10y", ticker: "ZN", short: "US10Y", name: "اوراق ۱۰ ساله آمریکا", kind: "bond", group: "bonds", sector: "bonds", decimals: 3, hasVolume: true, unit: "قرارداد", yahoo: "ZN=F", cot: { code: "043602", report: "tff" } }),
  yh({ id: "us2y", ticker: "ZT", short: "US2Y", name: "اوراق ۲ ساله آمریکا", kind: "bond", group: "bonds", sector: "bonds", decimals: 3, hasVolume: true, unit: "قرارداد", yahoo: "ZT=F", cot: { code: "042601", report: "tff" } }),
  yh({ id: "copper", ticker: "COPPER", short: "HG", name: "مس", kind: "commodity", group: "commodities", sector: "commodities", decimals: 4, hasVolume: true, unit: "پوند", yahoo: "HG=F", cot: { code: "085692", report: "disagg" } }),
  yh({ id: "wheat", ticker: "WHEAT", short: "ZW", name: "گندم", kind: "commodity", group: "commodities", sector: "commodities", decimals: 2, hasVolume: true, unit: "بوشل", yahoo: "ZW=F", cot: { code: "001602", report: "disagg" } }),
  yh({ id: "corn", ticker: "CORN", short: "ZC", name: "ذرت", kind: "commodity", group: "commodities", sector: "commodities", decimals: 2, hasVolume: true, unit: "بوشل", yahoo: "ZC=F", cot: { code: "002602", report: "disagg" } }),
];

export const MACRO_SERIES: Asset[] = [
  yh({ id: "tnx", ticker: "US10Y yield", short: "TNX", name: "بازده اوراق ۱۰ ساله", kind: "macro", group: "macro", sector: "macro", decimals: 3, hasVolume: false, unit: "٪", yahoo: "^TNX" }),
  yh({ id: "vix", ticker: "VIX", short: "VIX", name: "شاخص ترس VIX", kind: "macro", group: "macro", sector: "macro", decimals: 2, hasVolume: false, unit: "واحد", yahoo: "^VIX" }),
];

/** Shown on first paint (server-rendered); the rest load in the browser card by card. */
export const CORE_ASSETS: AssetId[] = ["gold", "silver", "btc", "eth"];

export const getAsset = (id: string) => ASSETS.find((a) => a.id === id);
/** Markets plus background macro series. */
export const getSeriesAsset = (id: string) => getAsset(id) ?? MACRO_SERIES.find((a) => a.id === id);
export const assetsInGroup = (g: AssetGroup) => ASSETS.filter((a) => a.group === g);
