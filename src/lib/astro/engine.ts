// Astrology event engine: geocentric tropical longitudes from astronomy-engine, event search by
// sampling + bisection. Heavy — load with a dynamic import in the browser only.
import {
  Body,
  Ecliptic,
  EclipticGeoMoon,
  GeoVector,
  MoonPhase,
  NextGlobalSolarEclipse,
  NextLunarApsis,
  NextLunarEclipse,
  SearchGlobalSolarEclipse,
  SearchLunarApsis,
  SearchLunarEclipse,
  SearchMoonPhase,
  Seasons,
} from "astronomy-engine";
import {
  ASPECTS,
  PLANET,
  PLANETS,
  SIGNS,
  ELEMENT_FA,
  formatDegree,
  type ActiveAspect,
  type AspectId,
  type AstroCalendar,
  type AstroEvent,
  type PlanetId,
  type PlanetPosition,
  type Sky,
} from "./meta";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const STEP = 6 * HOUR;
const AU_KM = 149_597_870.7;

const norm = (x: number) => ((x % 360) + 360) % 360;
const wrap = (x: number) => norm(x + 180) - 180;

const BODY: Record<PlanetId, Body> = {
  sun: Body.Sun,
  moon: Body.Moon,
  mercury: Body.Mercury,
  venus: Body.Venus,
  mars: Body.Mars,
  jupiter: Body.Jupiter,
  saturn: Body.Saturn,
  uranus: Body.Uranus,
  neptune: Body.Neptune,
  pluto: Body.Pluto,
};

/** Geocentric ecliptic longitude (true ecliptic of date), degrees 0..360. */
export function longitude(p: PlanetId, ms: number): number {
  const d = new Date(ms);
  if (p === "moon") return norm(EclipticGeoMoon(d).lon);
  return norm(Ecliptic(GeoVector(BODY[p], d, true)).elon);
}

/** Degrees per day (negative = retrograde). */
export function speed(p: PlanetId, ms: number): number {
  return wrap(longitude(p, ms + 6 * HOUR) - longitude(p, ms - 6 * HOUR)) * 2;
}

/** Mean lunar north node. */
export function meanNode(ms: number): number {
  const T = (ms / DAY + 2440587.5 - 2451545.0) / 36525;
  return norm(125.04452 - 1934.136261 * T + 0.0020708 * T * T);
}

function bisect(f: (t: number) => number, a: number, b: number, iters = 18): number {
  let fa = f(a);
  for (let k = 0; k < iters; k++) {
    const m = (a + b) / 2;
    const fm = f(m);
    if (fm === 0) return m;
    if (Math.sign(fm) === Math.sign(fa)) {
      a = m;
      fa = fm;
    } else b = m;
  }
  return (a + b) / 2;
}

const signOf = (lon: number) => Math.floor(norm(lon) / 30) % 12;
const posText = (lon: number) => `${formatDegree(norm(lon) % 30)} ${SIGNS[signOf(lon)].name}`;
const H = "فرضیه آسترو-ترید؛ با بک‌تست و تحلیل تکنیکال تأیید کنید.";

// ---------- notes ----------
const STATION_NOTE: Record<PlanetId, [string, string]> = {
  sun: ["", ""],
  moon: ["", ""],
  mercury: [
    "بازگشت عطارد در سنت آسترو-ترید با شکست‌های کاذب، اخبار متناقض، خطای تحلیل و نوسان کوتاه‌مدت همراه دانسته می‌شود.",
    "پایان بازگشت عطارد؛ برخی معامله‌گران حوالی آن را نقطه احتمالی تغییر روند کوتاه‌مدت می‌دانند.",
  ],
  venus: [
    "زهره نماد پول و ارزش است؛ بازگشت آن با بازارزیابی قیمت‌ها و برگشت در فلزات گرانبها مرتبط دانسته می‌شود.",
    "زهره مستقیم می‌شود؛ معمولاً با بازگشت ثبات به ارزش‌گذاری‌ها تعبیر می‌شود.",
  ],
  mars: [
    "بازگشت مریخ با افت مومنتوم و حرکات برگشتی و بی‌جهت مرتبط دانسته می‌شود.",
    "مریخ مستقیم می‌شود؛ احتمال بازگشت انرژی و حرکات جهت‌دار.",
  ],
  jupiter: ["بازگشت مشتری: تعدیل خوش‌بینی و کند شدن رشد.", "مشتری مستقیم: بازگشت تدریجی خوش‌بینی و ریسک‌پذیری."],
  saturn: ["بازگشت زحل: بازنگری در ریسک و ساختارها.", "زحل مستقیم: فشار محدودیت‌ها و سخت‌گیری دوباره پررنگ می‌شود."],
  uranus: [
    "بازگشت اورانوس: کاهش شوک‌های بیرونی؛ اثر آن روی کریپتو و فناوری بررسی می‌شود.",
    "اورانوس مستقیم: احتمال حرکات ناگهانی و غیرمنتظره، به‌ویژه در کریپتو.",
  ],
  neptune: ["بازگشت نپتون: کم‌رنگ شدن توهم‌ها و حباب‌ها.", "نپتون مستقیم: افزایش ابهام و روایت‌های هیجانی."],
  pluto: ["بازگشت پلوتو: بازنگری در بدهی و قدرت مالی.", "پلوتو مستقیم: تحولات ساختاری مالی دوباره فعال می‌شود."],
};

const PAIR_NOTE: Record<string, string> = {
  "jupiter-saturn": "چرخه بزرگ اقتصادی مشتری–زحل (حدود ۲۰ ساله): توازن میان رشد و محدودیت.",
  "saturn-uranus": "تنش ساختار قدیم و نوآوری — در آسترو-ترید با کریپتو و فناوری مرتبط دانسته می‌شود.",
  "jupiter-uranus": "جهش‌های ناگهانی و خوش‌بینی فناورانه؛ برخی آن را با رالی‌های کریپتو مرتبط می‌دانند.",
  "sun-jupiter": "خوش‌بینی و رشد اعتماد؛ معمولاً حمایتی برای روند صعودی تعبیر می‌شود.",
  "venus-jupiter": "«خوش‌شانسی پولی»؛ با تقاضا برای دارایی‌های ارزشمند مثل طلا مرتبط دانسته می‌شود.",
  "mars-saturn": "فشار و ترمز؛ با ترس، فروش و حرکات اجباری همراه دانسته می‌شود.",
  "mars-uranus": "حرکات انفجاری و ناگهانی؛ احتمال اسپایک قیمتی و لیکوئید شدن.",
  "sun-saturn": "محدودیت و احتیاط؛ معمولاً با فشار فروش تعبیر می‌شود.",
  "venus-saturn": "ارزش‌گذاری محتاطانه؛ احتمال فشار روی دارایی‌های لوکس و فلزات.",
  "sun-uranus": "غافلگیری؛ اخبار ناگهانی و نوسان شدید.",
  "jupiter-neptune": "حباب و خوش‌بینی بیش‌ازحد؛ احتیاط در اوج‌های هیجانی.",
  "jupiter-pluto": "تمرکز و انباشت قدرت مالی؛ حرکات بزرگ سرمایه.",
  "saturn-pluto": "فشار ساختاری عمیق؛ بحران‌های مالی در سنت آسترو با آن مرتبط شده‌اند.",
  "saturn-neptune": "برخورد واقعیت با توهم؛ ترکیدن حباب‌ها.",
  "uranus-pluto": "تحولات انقلابی در نظام مالی.",
  "mercury-uranus": "اخبار شوکه‌کننده و حرکات سریع کوتاه‌مدت.",
  "mars-jupiter": "انرژی رشد؛ حرکات صعودی پرقدرت.",
  "sun-mars": "انرژی و رقابت بالا؛ افزایش حجم و نوسان.",
  "venus-mars": "کشمکش ارزش و هیجان؛ نوسان در فلزات.",
};

const pairKey = (a: PlanetId, b: PlanetId) => {
  const ia = PLANETS.indexOf(a);
  const ib = PLANETS.indexOf(b);
  return ia < ib ? `${a}-${b}` : `${b}-${a}`;
};

function aspectNote(a: PlanetId, b: PlanetId, asp: AspectId): string {
  const special = PAIR_NOTE[pairKey(a, b)];
  const n = ASPECTS[asp].nature;
  const base =
    n === "harmony"
      ? `هم‌سویی تم‌های «${PLANET[a].theme}» و «${PLANET[b].theme}».`
      : n === "tension"
        ? `تنش میان «${PLANET[a].theme}» و «${PLANET[b].theme}»؛ معمولاً با افزایش نوسان همراه دانسته می‌شود.`
        : `ادغام انرژی‌ها و آغاز چرخه تازه میان «${PLANET[a].theme}» و «${PLANET[b].theme}».`;
  return `${special ? special + " " : ""}${base} ${H}`;
}

const SLOW: PlanetId[] = ["jupiter", "saturn", "uranus", "neptune", "pluto"];
const ASPECT_LIST: AspectId[] = ["conj", "sextile", "square", "trine", "opp"];
const TARGETS: { asp: AspectId; t: number }[] = ASPECT_LIST.flatMap((asp) => {
  const a = ASPECTS[asp].angle;
  return a === 0 || a === 180 ? [{ asp, t: a }] : [{ asp, t: a }, { asp, t: -a }];
});

// ---------- calendar ----------
export function buildCalendar(fromMs: number, toMs: number, nowMs = Date.now()): AstroCalendar {
  const events: AstroEvent[] = [];
  const n = Math.ceil((toMs - fromMs) / STEP) + 1;
  const times = Array.from({ length: n }, (_, i) => fromMs + i * STEP);
  const L: Record<PlanetId, number[]> = {} as Record<PlanetId, number[]>;
  for (const p of PLANETS) L[p] = times.map((t) => longitude(p, t));

  // Ingresses
  const moonIngress: number[] = [];
  for (const p of PLANETS) {
    const arr = L[p];
    for (let i = 0; i < n - 1; i++) {
      const s0 = signOf(arr[i]);
      const s1 = signOf(arr[i + 1]);
      if (s0 === s1) continue;
      const forward = wrap(arr[i + 1] - arr[i]) > 0;
      const boundary = (forward ? s1 : s0) * 30;
      const t = bisect((x) => wrap(longitude(p, x) - boundary), times[i], times[i + 1]);
      if (p === "moon") {
        moonIngress.push(t);
        events.push({
          id: `ing-moon-${t}`,
          time: t,
          kind: "lunar-ingress",
          importance: 1,
          glyph: `☽→${SIGNS[s1].glyph}`,
          title: `ورود ماه به ${SIGNS[s1].name}`,
          detail: `عنصر ${ELEMENT_FA[SIGNS[s1].element]}`,
          note: `تغییر حال‌وهوای کوتاه‌مدت بازار (۲ تا ۳ روز). ${H}`,
          bodies: ["moon"],
          tone: "neutral",
        });
        continue;
      }
      const imp: 1 | 2 | 3 = SLOW.includes(p) ? 3 : p === "sun" || p === "mars" ? 2 : 1;
      events.push({
        id: `ing-${p}-${t}`,
        time: t,
        kind: "ingress",
        importance: imp,
        glyph: `${PLANET[p].glyph}→${SIGNS[s1].glyph}`,
        title: `ورود ${PLANET[p].name} به ${SIGNS[s1].name}${forward ? "" : " (بازگشتی)"}`,
        detail: `عنصر ${ELEMENT_FA[SIGNS[s1].element]}`,
        note: `تم «${PLANET[p].theme}» رنگ‌وبوی برج ${SIGNS[s1].name} می‌گیرد${SLOW.includes(p) ? "؛ تغییر تم بلندمدت" : ""}. ${H}`,
        bodies: [p],
        tone: "shift",
      });
    }
  }

  // Stations (retrograde / direct)
  for (const p of PLANETS) {
    if (p === "sun" || p === "moon") continue;
    const arr = L[p];
    const sp = arr.slice(0, -1).map((v, i) => wrap(arr[i + 1] - v));
    for (let i = 0; i < sp.length - 1; i++) {
      if (Math.sign(sp[i]) === Math.sign(sp[i + 1]) || sp[i] === 0) continue;
      const retro = sp[i] > 0;
      const t = bisect((x) => speed(p, x), times[i], times[i + 2]);
      const lon = longitude(p, t);
      events.push({
        id: `st-${p}-${t}`,
        time: t,
        kind: "station",
        importance: p === "neptune" || p === "pluto" ? 2 : 3,
        glyph: `${PLANET[p].glyph}${retro ? "℞" : "D"}`,
        title: `${PLANET[p].name} ${retro ? "بازگشتی می‌شود" : "مستقیم می‌شود"}`,
        detail: `ایستگاه در ${posText(lon)}`,
        note: `${STATION_NOTE[p][retro ? 0 : 1]} ${H}`,
        bodies: [p],
        tone: retro ? "tension" : "shift",
      });
    }
  }

  // Aspects between planets (and Moon separately)
  const others = PLANETS.filter((p) => p !== "moon");
  const lunarAspectTimes: number[] = [];
  const pairs: [PlanetId, PlanetId][] = [];
  for (let x = 0; x < others.length; x++) for (let y = x + 1; y < others.length; y++) pairs.push([others[x], others[y]]);
  for (const p of others) pairs.push(["moon", p]);

  for (const [a, b] of pairs) {
    const lunar = a === "moon";
    const d = times.map((_, i) => wrap(L[a][i] - L[b][i]));
    for (const { asp, t: target } of TARGETS) {
      for (let i = 0; i < n - 1; i++) {
        const h0 = wrap(d[i] - target);
        const h1 = wrap(d[i + 1] - target);
        if (Math.abs(h0) > 45 || Math.abs(h1) > 45) continue;
        if (h0 !== 0 && Math.sign(h0) === Math.sign(h1)) continue;
        if (h1 === 0) continue; // counted on the next step
        const t = bisect((x) => wrap(wrap(longitude(a, x) - longitude(b, x)) - target), times[i], times[i + 1], lunar ? 14 : 18);
        const info = ASPECTS[asp];
        if (lunar) {
          lunarAspectTimes.push(t);
          events.push({
            id: `la-${b}-${asp}-${t}`,
            time: t,
            kind: "lunar-aspect",
            importance: 1,
            glyph: `☽${info.glyph}${PLANET[b].glyph}`,
            title: `${info.name} ماه و ${PLANET[b].name}`,
            detail: `ماه در ${posText(longitude("moon", t))}`,
            note: `محرک کوتاه‌مدت (چند ساعته) برای تم «${PLANET[b].theme}». ${H}`,
            bodies: ["moon", b],
            tone: info.nature === "harmony" ? "harmony" : info.nature === "tension" ? "tension" : "neutral",
          });
          continue;
        }
        const slowCount = Number(SLOW.includes(a)) + Number(SLOW.includes(b));
        const imp: 1 | 2 | 3 = slowCount === 2 ? 3 : slowCount === 1 && (["sun", "mars", "venus"] as PlanetId[]).some((q) => q === a || q === b) ? 2 : slowCount === 1 ? 2 : 1;
        events.push({
          id: `as-${a}-${b}-${asp}-${t}`,
          time: t,
          kind: "aspect",
          importance: imp,
          glyph: `${PLANET[a].glyph}${info.glyph}${PLANET[b].glyph}`,
          title: `${info.name} ${PLANET[a].name} و ${PLANET[b].name}`,
          detail: `${PLANET[a].name} در ${posText(longitude(a, t))} · ${PLANET[b].name} در ${posText(longitude(b, t))}`,
          note: aspectNote(a, b, asp),
          bodies: [a, b],
          tone: info.nature === "harmony" ? "harmony" : info.nature === "tension" ? "tension" : "shift",
        });
      }
    }
  }

  // Void-of-course Moon: from the Moon's last major aspect until it changes sign
  moonIngress.sort((x, y) => x - y);
  lunarAspectTimes.sort((x, y) => x - y);
  for (let k = 1; k < moonIngress.length; k++) {
    const prev = moonIngress[k - 1];
    const ing = moonIngress[k];
    const inSign = lunarAspectTimes.filter((t) => t > prev && t < ing);
    const start = inSign.length ? inSign[inSign.length - 1] : prev;
    if (ing - start < 20 * 60_000) continue;
    const hours = (ing - start) / HOUR;
    events.push({
      id: `voc-${start}`,
      time: start,
      end: ing,
      kind: "voc",
      importance: hours >= 12 ? 2 : 1,
      glyph: "☽∅",
      title: "ماه بدون مسیر (Void of Course)",
      detail: `حدود ${hours.toFixed(1)} ساعت، تا ورود ماه به ${SIGNS[signOf(longitude("moon", ing + HOUR))].name}`,
      note: `در سنت آسترو-ترید، شروع معامله جدید در این بازه توصیه نمی‌شود و حرکات اغلب بی‌نتیجه‌اند. ${H}`,
      bodies: ["moon"],
      tone: "neutral",
    });
  }

  // Moon phases (+ supermoon)
  const PHASES = [
    { lon: 0, name: "ماه نو", glyph: "🌑", imp: 2 as const, note: "شروع چرخه قمری؛ برخی پژوهش‌ها (Dichev & Janes) بازده بهتر حوالی ماه نو نسبت به ماه کامل گزارش کرده‌اند." },
    { lon: 90, name: "تربیع اول ماه", glyph: "🌓", imp: 1 as const, note: "نیمه رشد چرخه قمری؛ آزمون جهت حرکت." },
    { lon: 180, name: "ماه کامل", glyph: "🌕", imp: 2 as const, note: "اوج چرخه قمری؛ با هیجان، اوج‌های کوتاه‌مدت و برگشت مرتبط دانسته می‌شود." },
    { lon: 270, name: "تربیع آخر ماه", glyph: "🌗", imp: 1 as const, note: "نیمه افول چرخه؛ تثبیت سود و کاهش انرژی." },
  ];
  for (const ph of PHASES) {
    let t = fromMs;
    while (t < toMs) {
      const r = SearchMoonPhase(ph.lon, new Date(t), 40);
      if (!r || r.date.getTime() > toMs) break;
      const ms = r.date.getTime();
      const distKm = EclipticGeoMoon(r.date).dist * AU_KM;
      const superMoon = (ph.lon === 0 || ph.lon === 180) && distKm < 361_000;
      events.push({
        id: `ph-${ph.lon}-${ms}`,
        time: ms,
        kind: "phase",
        importance: superMoon ? 3 : ph.imp,
        glyph: ph.glyph,
        title: `${ph.name}${superMoon ? " (سوپرمون)" : ""}`,
        detail: `ماه در ${posText(longitude("moon", ms))} · فاصله ${Math.round(distKm).toLocaleString("en-US")} کیلومتر`,
        note: `${ph.note}${superMoon ? " سوپرمون اثر فاز را در این سنت تشدید می‌کند." : ""} ${H}`,
        bodies: ["moon", "sun"],
        tone: ph.lon === 0 ? "shift" : ph.lon === 180 ? "tension" : "neutral",
      });
      t = ms + 5 * DAY;
    }
  }

  // Eclipses
  const ECL_FA: Record<string, string> = { penumbral: "نیم‌سایه‌ای", partial: "جزئی", annular: "حلقوی", total: "کامل" };
  for (let e = SearchLunarEclipse(new Date(fromMs)); e.peak.date.getTime() <= toMs; e = NextLunarEclipse(e.peak)) {
    const ms = e.peak.date.getTime();
    events.push({
      id: `le-${ms}`,
      time: ms,
      kind: "eclipse",
      importance: e.kind === "penumbral" ? 2 : 3,
      glyph: "🌘",
      title: `ماه‌گرفتگی ${ECL_FA[e.kind]}`,
      detail: `ماه در ${posText(longitude("moon", ms))}`,
      note: `گرفت‌ها در آسترولوژی مالی نقاط احتمالی تغییر روند و افزایش نوسان در بازه ±۳ روز شناخته می‌شوند؛ ماه‌گرفتگی با نقره و احساسات جمعی مرتبط است. ${H}`,
      bodies: ["moon", "sun"],
      tone: "tension",
    });
  }
  for (let e = SearchGlobalSolarEclipse(new Date(fromMs)); e.peak.date.getTime() <= toMs; e = NextGlobalSolarEclipse(e.peak)) {
    const ms = e.peak.date.getTime();
    events.push({
      id: `se-${ms}`,
      time: ms,
      kind: "eclipse",
      importance: 3,
      glyph: "🌑☀",
      title: `خورشیدگرفتگی ${ECL_FA[e.kind] ?? ""}`,
      detail: `خورشید در ${posText(longitude("sun", ms))}`,
      note: `خورشیدگرفتگی با طلا (خورشید) و آغاز چرخه‌های تازه مرتبط دانسته می‌شود؛ بازه ±۳ روز را برای تغییر روند زیر نظر بگیرید. ${H}`,
      bodies: ["sun", "moon"],
      tone: "tension",
    });
  }

  // Equinoxes & solstices
  const SEASON = [
    ["mar_equinox", "اعتدال بهاری (نوروز)", "ورود خورشید به حمل؛ آغاز سال آسترولوژیک."],
    ["jun_solstice", "انقلاب تابستانی", "ورود خورشید به سرطان."],
    ["sep_equinox", "اعتدال پاییزی", "ورود خورشید به میزان."],
    ["dec_solstice", "انقلاب زمستانی", "ورود خورشید به جدی."],
  ] as const;
  for (let y = new Date(fromMs).getUTCFullYear(); y <= new Date(toMs).getUTCFullYear(); y++) {
    const s = Seasons(y);
    for (const [key, title, note] of SEASON) {
      const ms = s[key].date.getTime();
      if (ms < fromMs || ms > toMs) continue;
      events.push({ id: `ss-${key}-${y}`, time: ms, kind: "season", importance: 2, glyph: "☉", title, detail: note, note: `نقطه چرخه فصلی؛ برخی معامله‌گران آن را مبنای تحلیل زمانی می‌گیرند. ${H}`, bodies: ["sun"], tone: "shift" });
    }
  }

  // Lunar perigee / apogee
  for (let a = SearchLunarApsis(new Date(fromMs)); a.time.date.getTime() <= toMs; a = NextLunarApsis(a)) {
    const ms = a.time.date.getTime();
    const peri = a.kind === 0;
    events.push({
      id: `ap-${ms}`,
      time: ms,
      kind: "apsis",
      importance: 1,
      glyph: peri ? "☽⊕" : "☽○",
      title: peri ? "حضیض ماه (نزدیک‌ترین فاصله)" : "اوج ماه (دورترین فاصله)",
      detail: `${Math.round(a.dist_km).toLocaleString("en-US")} کیلومتر`,
      note: `${peri ? "اثر فاز همزمان را تشدید می‌کند" : "اثر فاز همزمان را تضعیف می‌کند"}. ${H}`,
      bodies: ["moon"],
      tone: "neutral",
    });
  }

  events.sort((x, y) => x.time - y.time);
  return { from: fromMs, to: toMs, events, sky: skyAt(nowMs) };
}

// ---------- current sky ----------
const MOON_PHASE_NAME = (angle: number) => {
  if (angle < 22.5 || angle >= 337.5) return "ماه نو";
  if (angle < 67.5) return "هلال رو به رشد";
  if (angle < 112.5) return "تربیع اول";
  if (angle < 157.5) return "کوژ رو به رشد";
  if (angle < 202.5) return "ماه کامل";
  if (angle < 247.5) return "کوژ رو به کاهش";
  if (angle < 292.5) return "تربیع آخر";
  return "هلال رو به کاهش";
};

export function skyAt(ms: number): Sky {
  const positions: PlanetPosition[] = PLANETS.map((p) => {
    const lon = longitude(p, ms);
    const sp = speed(p, ms);
    return { id: p, name: PLANET[p].name, glyph: PLANET[p].glyph, lon, sign: signOf(lon), degree: lon % 30, retro: sp < 0, speed: sp };
  });
  const node = meanNode(ms);
  positions.push({ id: "node", name: "رأس (گره شمالی)", glyph: "☊", lon: node, sign: signOf(node), degree: node % 30, retro: true, speed: -0.053 });

  const aspects: ActiveAspect[] = [];
  const bodies = PLANETS;
  for (let x = 0; x < bodies.length; x++)
    for (let y = x + 1; y < bodies.length; y++) {
      const a = bodies[x];
      const b = bodies[y];
      const pa = positions[x];
      const pb = positions[y];
      const sep = Math.abs(wrap(pa.lon - pb.lon));
      const maxOrb = a === "moon" || b === "moon" ? 5 : 3;
      for (const asp of ASPECT_LIST) {
        const orb = Math.abs(sep - ASPECTS[asp].angle);
        if (orb > maxOrb) continue;
        const later = Math.abs(Math.abs(wrap(pa.lon + pa.speed * 0.1 - (pb.lon + pb.speed * 0.1))) - ASPECTS[asp].angle);
        aspects.push({ a, b, aspect: asp, orb, applying: later < orb });
      }
    }
  aspects.sort((p, q) => p.orb - q.orb);
  const planetary = aspects.filter((x) => x.a !== "moon" && x.b !== "moon");
  const harmony = planetary.filter((x) => ASPECTS[x.aspect].nature === "harmony").length;
  const tension = planetary.filter((x) => ASPECTS[x.aspect].nature === "tension").length;
  const angle = MoonPhase(new Date(ms));
  return {
    time: ms,
    positions,
    aspects,
    moonPhaseAngle: angle,
    moonIllumination: (1 - Math.cos((angle * Math.PI) / 180)) / 2,
    moonPhaseName: MOON_PHASE_NAME(angle),
    tension: { harmony, tension, score: harmony + tension === 0 ? 0 : Math.round(((tension - harmony) / (harmony + tension)) * 100) },
  };
}
