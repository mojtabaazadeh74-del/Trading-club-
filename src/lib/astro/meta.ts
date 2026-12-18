// Astrology vocabulary and event types (no astronomy library here — safe to import anywhere).

export type PlanetId =
  | "sun"
  | "moon"
  | "mercury"
  | "venus"
  | "mars"
  | "jupiter"
  | "saturn"
  | "uranus"
  | "neptune"
  | "pluto";

export const PLANETS: PlanetId[] = ["sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn", "uranus", "neptune", "pluto"];

export const PLANET: Record<PlanetId, { name: string; glyph: string; theme: string }> = {
  sun: { name: "خورشید", glyph: "☉", theme: "طلا، اعتماد و روند کلی" },
  moon: { name: "ماه", glyph: "☽", theme: "نقره، احساسات و هیجان جمعی" },
  mercury: { name: "عطارد", glyph: "☿", theme: "معامله، اخبار و نوسان کوتاه‌مدت" },
  venus: { name: "زهره", glyph: "♀", theme: "پول، ارزش و فلزات گرانبها" },
  mars: { name: "مریخ", glyph: "♂", theme: "انرژی، جنگ، نفت و حرکات تند" },
  jupiter: { name: "مشتری", glyph: "♃", theme: "رشد، خوش‌بینی و بازار گاوی" },
  saturn: { name: "زحل", glyph: "♄", theme: "محدودیت، ترس و بازار خرسی" },
  uranus: { name: "اورانوس", glyph: "♅", theme: "شوک ناگهانی، فناوری و کریپتو" },
  neptune: { name: "نپتون", glyph: "♆", theme: "ابهام، حباب و توهم قیمتی" },
  pluto: { name: "پلوتو", glyph: "♇", theme: "تحول عمیق، بدهی و قدرت مالی" },
};

export const SIGNS = [
  { name: "حمل", glyph: "♈", element: "fire" },
  { name: "ثور", glyph: "♉", element: "earth" },
  { name: "جوزا", glyph: "♊", element: "air" },
  { name: "سرطان", glyph: "♋", element: "water" },
  { name: "اسد", glyph: "♌", element: "fire" },
  { name: "سنبله", glyph: "♍", element: "earth" },
  { name: "میزان", glyph: "♎", element: "air" },
  { name: "عقرب", glyph: "♏", element: "water" },
  { name: "قوس", glyph: "♐", element: "fire" },
  { name: "جدی", glyph: "♑", element: "earth" },
  { name: "دلو", glyph: "♒", element: "air" },
  { name: "حوت", glyph: "♓", element: "water" },
] as const;

export const ELEMENT_FA: Record<string, string> = {
  fire: "آتشی — هیجان و حرکت",
  earth: "خاکی — دارایی‌های واقعی و ثبات",
  air: "بادی — اخبار، فناوری و ارتباطات",
  water: "آبی — احساسات و نقدینگی",
};

export type AspectId = "conj" | "sextile" | "square" | "trine" | "opp";
export const ASPECTS: Record<AspectId, { angle: number; name: string; glyph: string; nature: "blend" | "harmony" | "tension" }> = {
  conj: { angle: 0, name: "مقارنه", glyph: "☌", nature: "blend" },
  sextile: { angle: 60, name: "تسدیس", glyph: "⚹", nature: "harmony" },
  square: { angle: 90, name: "تربیع", glyph: "□", nature: "tension" },
  trine: { angle: 120, name: "تثلیث", glyph: "△", nature: "harmony" },
  opp: { angle: 180, name: "مقابله", glyph: "☍", nature: "tension" },
};

export type AstroKind =
  | "eclipse"
  | "station"
  | "ingress"
  | "aspect"
  | "phase"
  | "season"
  | "apsis"
  | "voc"
  | "lunar-ingress"
  | "lunar-aspect";

export type AstroTone = "harmony" | "tension" | "shift" | "neutral";

export type AstroEvent = {
  id: string;
  /** UTC milliseconds */
  time: number;
  end?: number;
  kind: AstroKind;
  importance: 1 | 2 | 3;
  glyph: string;
  title: string;
  detail: string;
  note: string;
  bodies: PlanetId[];
  tone: AstroTone;
};

export const KIND_GROUPS: { id: string; label: string; kinds: AstroKind[]; defaultOn: boolean }[] = [
  { id: "eclipse", label: "گرفت‌ها", kinds: ["eclipse"], defaultOn: true },
  { id: "station", label: "بازگشت و ایستگاه سیارات", kinds: ["station"], defaultOn: true },
  { id: "aspect", label: "جنبه‌های سیارات", kinds: ["aspect"], defaultOn: true },
  { id: "ingress", label: "ورود سیارات به برج", kinds: ["ingress"], defaultOn: true },
  { id: "phase", label: "فازهای ماه و سوپرمون", kinds: ["phase"], defaultOn: true },
  { id: "season", label: "اعتدال و انقلاب", kinds: ["season"], defaultOn: true },
  { id: "voc", label: "ماه بدون مسیر", kinds: ["voc"], defaultOn: false },
  { id: "lunar", label: "جنبه‌ها و برج‌های ماه", kinds: ["lunar-aspect", "lunar-ingress", "apsis"], defaultOn: false },
];

export type PlanetPosition = {
  id: PlanetId | "node";
  name: string;
  glyph: string;
  lon: number;
  sign: number;
  degree: number;
  retro: boolean;
  speed: number;
};

export type ActiveAspect = { a: PlanetId; b: PlanetId; aspect: AspectId; orb: number; applying: boolean };

export type Sky = {
  time: number;
  positions: PlanetPosition[];
  aspects: ActiveAspect[];
  moonPhaseAngle: number;
  moonIllumination: number;
  moonPhaseName: string;
  tension: { harmony: number; tension: number; score: number };
};

export type AstroCalendar = { from: number; to: number; events: AstroEvent[]; sky: Sky };

/** Planets traditionally linked to each market (hypothesis). */
export const ASSET_RULERS: Record<"metal-gold" | "metal-silver" | "crypto", PlanetId[]> = {
  "metal-gold": ["sun", "venus", "jupiter"],
  "metal-silver": ["moon", "venus"],
  crypto: ["uranus", "mercury", "neptune"],
};

export const rulersFor = (assetId: string, kind: string): PlanetId[] =>
  kind === "crypto" ? ASSET_RULERS.crypto : assetId === "silver" ? ASSET_RULERS["metal-silver"] : ASSET_RULERS["metal-gold"];

export const formatDegree = (deg: number) => {
  const d = Math.floor(deg);
  const m = Math.floor((deg - d) * 60);
  return `${d}°${String(m).padStart(2, "0")}′`;
};
