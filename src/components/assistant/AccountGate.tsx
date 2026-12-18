import { useEffect, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { isDisconnectedLovableCloud, supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable";
import { LovableMark } from "@lovable.dev/cloud-auth-js/react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LogIn, LogOut, LoaderCircle } from "lucide-react";

const SUPABASE_PUBLIC_URL = import.meta.env["VITE_SUPABASE_URL"] as string | undefined;
const SUPABASE_PUBLIC_KEY = import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] as string | undefined;
const HAS_CLOUD_AUTH = Boolean(
  SUPABASE_PUBLIC_URL && SUPABASE_PUBLIC_KEY && !isDisconnectedLovableCloud(SUPABASE_PUBLIC_URL),
);

export function AccountGate({ children }: { children: (session: Session) => ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [signup, setSignup] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (active) {
        setSession(data.session);
        setReady(true);
      }
    });
    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      setReady(true);
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);
  async function login() {
    setBusy(true);
    setNotice("");
    try {
      const { error } = signup
        ? await supabase.auth.signUp({
            email,
            password,
            options: { emailRedirectTo: window.location.href },
          })
        : await supabase.auth.signInWithPassword({ email, password });
      setNotice(
        error
          ? "ورود انجام نشد؛ ایمیل و رمز را بررسی کنید."
          : signup
            ? "برای تأیید حساب، ایمیل خود را بررسی کنید."
            : "",
      );
    } catch {
      setNotice("ارتباط برقرار نشد؛ دوباره تلاش کنید.");
    } finally {
      setBusy(false);
    }
  }
  async function social(provider: "google" | "lovable") {
    if (!HAS_CLOUD_AUTH) {
      setNotice(
        "ورود با Google یا Lovable در حالت محلی غیرفعال است؛ از ورود سریع محلی استفاده کنید.",
      );
      return;
    }
    setBusy(true);
    setNotice("");
    try {
      const result = await lovable.auth.signInWithOAuth(provider, {
        redirect_uri: window.location.href,
      });
      if (result.error) setNotice("ورود انجام نشد؛ دوباره تلاش کنید.");
    } catch {
      setNotice("ارتباط برقرار نشد.");
    } finally {
      setBusy(false);
    }
  }
  if (!ready)
    return (
      <div className="flex justify-center py-12">
        <LoaderCircle className="size-6 animate-spin text-primary" />
      </div>
    );
  if (session)
    return (
      <>
        <div className="mb-4 flex items-center justify-between gap-2 border-b border-primary/20 pb-3">
          <span className="truncate text-xs text-muted-foreground">
            {session.access_token === "mock-local-token"
              ? "حالت محلی فعال · داده‌ها در مرورگر شما ذخیره می‌شوند"
              : session.user.email}
          </span>
          {session.access_token !== "mock-local-token" && (
            <Button variant="ghost" size="sm" onClick={() => supabase.auth.signOut()}>
              <LogOut className="size-4" />
              خروج
            </Button>
          )}
        </div>
        {children(session)}
      </>
    );
  return (
    <section className="mx-auto max-w-sm py-8">
      <h2 className="mb-5 text-xl font-bold text-primary">
        {signup ? "ساخت حساب" : "ورود به تریدینگ کلاب"}
      </h2>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void login();
        }}
        className="space-y-3"
      >
        <label className="block text-sm">
          ایمیل
          <Input
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            dir="ltr"
            className="mt-1"
          />
        </label>
        <label className="block text-sm">
          رمز عبور
          <Input
            type="password"
            autoComplete={signup ? "new-password" : "current-password"}
            minLength={8}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            dir="ltr"
            className="mt-1"
          />
        </label>
        <Button className="w-full" disabled={busy} type="submit">
          <LogIn className="size-4" />
          {signup ? "ثبت‌نام" : "ورود"}
        </Button>
      </form>
      {HAS_CLOUD_AUTH ? (
        <div className="mt-4 space-y-2">
          <Button
            variant="outline"
            className="google-signin w-full"
            disabled={busy}
            onClick={() => social("google")}
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" className="size-[18px]">
              <path
                fill="#4285F4"
                d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
              />
              <path
                fill="#FBBC05"
                d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
              />
            </svg>
            ادامه با Google
          </Button>
          <Button
            variant="outline"
            className="w-full"
            disabled={busy}
            onClick={() => social("lovable")}
          >
            <LovableMark />
            ادامه با Lovable
          </Button>
        </div>
      ) : (
        <Button
          variant="outline"
          className="mt-3 w-full"
          disabled={busy}
          onClick={() =>
            void supabase.auth.signInWithPassword({
              email: "trader@tradingclub.local",
              password: "local-session",
            })
          }
        >
          ورود سریع محلی
        </Button>
      )}
      <Button variant="ghost" className="mt-3 w-full" onClick={() => setSignup(!signup)}>
        {signup ? "حساب دارم؛ ورود" : "ساخت حساب جدید"}
      </Button>
      {!signup && (
        <Button
          variant="ghost"
          size="sm"
          className="w-full"
          disabled={busy || !email}
          onClick={async () => {
            const { error } = await supabase.auth.resetPasswordForEmail(email, {
              redirectTo: window.location.origin + "/reset-password",
            });
            setNotice(error ? "ارسال انجام نشد." : "پیوند بازیابی به ایمیل ارسال شد.");
          }}
        >
          فراموشی رمز عبور
        </Button>
      )}
      {notice && (
        <p role="status" className="mt-4 text-sm leading-7 text-caution">
          {notice}
        </p>
      )}
    </section>
  );
}
