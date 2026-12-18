import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Plus, Trash2, Check, LoaderCircle, FlaskConical, Activity } from "lucide-react";
import { AccountGate } from "@/components/assistant/AccountGate";
import { supabase } from "@/integrations/supabase/client";
import { ASSETS } from "@/lib/market/assets";
import type { Database } from "@/integrations/supabase/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { fmtPct, fmtPrice } from "@/lib/market/format";
import { getJournalAssetAudit, type JournalPerformance } from "@/lib/quant/quant.functions";
export const Route = createFileRoute("/journal")({
  head: () => ({
    meta: [
      { title: "ژورنال معاملات — تریدینگ کلاب" },
      {
        name: "description",
        content: "ثبت خصوصی معاملات، قیمت ورود، حد ضرر و سود و یادداشت‌های پژوهشی در تریدینگ کلاب.",
      },
      { property: "og:title", content: "ژورنال معاملات تریدینگ کلاب" },
      { property: "og:description", content: "یادداشت و پیگیری معاملات شخصی با ذخیره‌سازی خصوصی." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: JournalPage,
});
function JournalPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold text-gold-gradient">ژورنال معاملات</h1>
        <Link
          to="/backtest"
          className="inline-flex items-center gap-1.5 rounded-lg border border-primary/35 px-3 py-1.5 text-xs font-semibold text-primary hover:bg-primary/10"
        >
          <FlaskConical className="size-4" />
          ثبت خودکار از بک‌تست اسکلپ
        </Link>
      </div>
      <AccountGate>{() => <Journal />}</AccountGate>
    </div>
  );
}
type Trade = Database["public"]["Tables"]["trade_journal"]["Row"];
function Journal() {
  const [rows, setRows] = useState<Trade[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [audits, setAudits] = useState<Record<string, JournalPerformance | null>>({});
  const [auditingId, setAuditingId] = useState<string | null>(null);
  const [asset, setAsset] = useState("btc");
  const [side, setSide] = useState<"buy" | "sell">("buy");
  const [entry, setEntry] = useState("");
  const [stop, setStop] = useState("");
  const [target, setTarget] = useState("");
  const [notes, setNotes] = useState("");

  async function auditTrade(row: Trade) {
    setAuditingId(row.id);
    try {
      const sinceSec =
        Math.floor(Date.parse(row.created_at) / 1000) || Math.floor(Date.now() / 1000) - 86400;
      const perf = await getJournalAssetAudit({ data: { id: row.asset_id, sinceSec } });
      setAudits((prev) => ({ ...prev, [row.id]: perf }));
    } catch {
      setAudits((prev) => ({ ...prev, [row.id]: null }));
    } finally {
      setAuditingId(null);
    }
  }
  async function load() {
    const { data, error: err } = await supabase
      .from("trade_journal")
      .select("*")
      .order("created_at", { ascending: false });
    if (err) setError("دریافت ژورنال انجام نشد.");
    else setRows(data ?? []);
    setLoading(false);
  }
  useEffect(() => {
    void load();
  }, []);
  async function save() {
    setBusy(true);
    setError("");
    try {
      const { error: err } = await supabase.from("trade_journal").insert({
        asset_id: asset,
        direction: side,
        entry: Number(entry),
        stop: stop ? Number(stop) : null,
        target: target ? Number(target) : null,
        notes,
      });
      if (err) setError("ثبت انجام نشد؛ دوباره تلاش کنید.");
      else {
        setEntry("");
        setStop("");
        setTarget("");
        setNotes("");
        await load();
      }
    } catch {
      setError("ارتباط برقرار نشد.");
    } finally {
      setBusy(false);
    }
  }
  async function change(row: Trade, remove = false) {
    if (remove && confirmId !== row.id) {
      setConfirmId(row.id);
      return;
    }
    setConfirmId(null);
    setBusy(true);
    const result = remove
      ? await supabase.from("trade_journal").delete().eq("id", row.id)
      : await supabase
          .from("trade_journal")
          .update({ status: row.status === "open" ? "closed" : "open" })
          .eq("id", row.id);
    if (result.error) setError("تغییر ذخیره نشد.");
    else await load();
    setBusy(false);
  }
  return (
    <>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
        className="mb-8 space-y-4 border-y border-primary/20 py-5"
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <label className="text-xs">
            دارایی
            <select
              aria-label="دارایی معامله"
              value={asset}
              onChange={(e) => setAsset(e.target.value)}
              className="mt-1 block w-full rounded-md border border-input bg-background px-2 py-2"
            >
              {ASSETS.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs">
            جهت
            <select
              aria-label="جهت معامله"
              value={side}
              onChange={(e) => setSide(e.target.value as "buy" | "sell")}
              className="mt-1 block w-full rounded-md border border-input bg-background px-2 py-2"
            >
              <option value="buy">خرید</option>
              <option value="sell">فروش</option>
            </select>
          </label>
          {[
            { label: "قیمت ورود", value: entry, set: setEntry, required: true },
            { label: "حد ضرر", value: stop, set: setStop, required: false },
            { label: "حد سود", value: target, set: setTarget, required: false },
          ].map((f) => (
            <label key={f.label} className="text-xs">
              {f.label}
              <Input
                aria-label={f.label}
                className="mt-1"
                dir="ltr"
                type="number"
                min="0.00000001"
                step="any"
                required={f.required}
                value={f.value}
                onChange={(e) => f.set(e.target.value)}
              />
            </label>
          ))}
        </div>
        <Textarea
          aria-label="یادداشت معامله"
          placeholder="یادداشت معامله"
          value={notes}
          maxLength={5000}
          onChange={(e) => setNotes(e.target.value)}
        />
        <Button type="submit" disabled={busy}>
          <Plus className="size-4" />
          ثبت معامله
        </Button>
      </form>
      {error && (
        <p role="alert" className="mb-4 text-sm text-caution">
          {error}
        </p>
      )}
      {loading ? (
        <LoaderCircle className="animate-spin text-primary" />
      ) : rows.length ? (
        <div className="space-y-3">
          {rows.map((r) => (
            <article key={r.id} className="rounded-lg border border-border bg-card/70 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-bold text-primary">
                  {ASSETS.find((a) => a.id === r.asset_id)?.name ?? r.asset_id} ·{" "}
                  {r.direction === "buy" ? "خرید" : "فروش"}
                </h2>
                <span className="text-xs text-muted-foreground">
                  {new Date(r.created_at).toLocaleDateString("fa-IR")} ·{" "}
                  {r.status === "open" ? "باز" : "بسته"}
                </span>
              </div>
              <div className="mt-3 flex flex-wrap gap-5 text-xs">
                <span>
                  ورود: <b className="num">{fmtPrice(r.entry, 4)}</b>
                </span>
                <span>
                  حد ضرر: <b className="num">{fmtPrice(r.stop, 4)}</b>
                </span>
                <span>
                  حد سود: <b className="num">{fmtPrice(r.target, 4)}</b>
                </span>
              </div>
              {r.notes && (
                <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-7">{r.notes}</p>
              )}
              {audits[r.id] &&
                (() => {
                  const a = audits[r.id]!;
                  const dir = r.direction === "buy" ? 1 : -1;
                  const pnlPct = ((a.currentPrice - r.entry) / r.entry) * dir * 100;
                  const risk = r.stop ? Math.abs(r.entry - r.stop) : 0;
                  const mfePct =
                    dir === 1
                      ? ((a.highSinceEntry - r.entry) / r.entry) * 100
                      : ((r.entry - a.lowSinceEntry) / r.entry) * 100;
                  const maePct =
                    dir === 1
                      ? ((r.entry - a.lowSinceEntry) / r.entry) * 100
                      : ((a.highSinceEntry - r.entry) / r.entry) * 100;
                  const liveR = risk > 0 ? ((a.currentPrice - r.entry) * dir) / risk : null;
                  return (
                    <div className="mt-3 flex flex-wrap gap-4 rounded-lg border border-primary/20 bg-background/50 px-3 py-2 text-xs">
                      <span>
                        قیمت فعلی: <b className="num">{fmtPrice(a.currentPrice, 4)}</b>
                      </span>
                      <span className={pnlPct >= 0 ? "text-bull" : "text-bear"}>
                        بازده لحظه‌ای: <b className="num">{fmtPct(pnlPct)}</b>
                        {liveR != null ? ` (${liveR.toFixed(2)}R)` : ""}
                      </span>
                      <span className="text-bull">
                        بیشترین سود (MFE): <b className="num">{fmtPct(Math.max(0, mfePct))}</b>
                      </span>
                      <span className="text-bear">
                        بیشترین افت (MAE): <b className="num">-{Math.max(0, maePct).toFixed(2)}٪</b>
                      </span>
                    </div>
                  );
                })()}
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={auditingId === r.id}
                  onClick={() => void auditTrade(r)}
                >
                  {auditingId === r.id ? (
                    <LoaderCircle className="size-4 animate-spin" />
                  ) : (
                    <Activity className="size-4 text-primary" />
                  )}
                  ارزیابی عملکرد (MFE/MAE)
                </Button>
                <Button size="sm" variant="outline" disabled={busy} onClick={() => change(r)}>
                  <Check className="size-4" />
                  {r.status === "open" ? "بستن معامله" : "بازکردن دوباره"}
                </Button>
                {confirmId === r.id ? (
                  <>
                    <Button
                      variant="destructive"
                      size="sm"
                      disabled={busy}
                      onClick={() => change(r, true)}
                    >
                      تأیید حذف
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={busy}
                      onClick={() => setConfirmId(null)}
                    >
                      انصراف
                    </Button>
                  </>
                ) : (
                  <Button
                    variant="ghost"
                    size="icon"
                    title="حذف یادداشت"
                    aria-label="حذف یادداشت"
                    disabled={busy}
                    onClick={() => change(r, true)}
                  >
                    <Trash2 className="size-4 text-bear" />
                  </Button>
                )}
              </div>
            </article>
          ))}
        </div>
      ) : (
        <p className="py-8 text-center text-sm text-muted-foreground">
          هنوز معامله‌ای ثبت نشده است.
        </p>
      )}
    </>
  );
}
