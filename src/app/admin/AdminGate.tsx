"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Lock } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { createClient, supabaseConfigured } from "@/lib/supabase/client";

// Every /admin page sits behind this: sign in, then the account must be in the admins table.
// The data itself is also protected in the database (admin-only policies), so this is not the only lock.
const ACCENT = "#7c3aed";

function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center px-5" style={{ background: "#F1F3F6", color: "#0E1726" }}>
      <div className="w-full max-w-sm rounded-[24px] bg-white p-7" style={{ boxShadow: "0 1px 2px rgba(14,23,38,0.06), 0 12px 32px -18px rgba(14,23,38,0.35)" }}>
        <div className="mb-5 flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-2xl" style={{ background: "#f3eafe", color: ACCENT }}><Lock size={18} /></span>
          <p className="text-[18px] font-black tracking-tight">Sono<span style={{ color: ACCENT }}>Buddy AI</span> <span className="font-bold text-slate-400">Admin</span></p>
        </div>
        {children}
      </div>
    </div>
  );
}

export default function AdminGate({ children }: { children: ReactNode }) {
  const { user, loading, signOut } = useAuth();
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Keyed on the user id, not the user object: Supabase hands out a new object on every
  // token refresh / tab focus, and re-checking then would blank and reset the dashboard.
  const userId = user?.id;
  useEffect(() => {
    if (!userId || !supabaseConfigured) return;
    let cancelled = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIsAdmin(null);
    setError(null);
    (async () => {
      const supabase = createClient();
      let res = await supabase.rpc("is_admin");
      if (res.error) {
        // One retry covers a token that was mid-refresh or a brief network blip.
        await new Promise((r) => setTimeout(r, 800));
        res = await supabase.rpc("is_admin");
      }
      if (cancelled) return;
      if (res.error) {
        const msg = res.error.message || "";
        setError(/function|does not exist|schema cache/i.test(msg)
          ? "Admin check failed. Run supabase/migrations/007_analytics.sql in Supabase → SQL Editor."
          : /jwt|token|expired|auth/i.test(msg)
          ? "Your sign-in expired. Sign out and sign back in."
          : `Admin check failed: ${msg || "network error"}. Reload the page to try again.`);
      }
      setIsAdmin(!res.error && res.data === true);
    })();
    return () => { cancelled = true; };
  }, [userId]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error: err } = await createClient().auth.signInWithPassword({ email: email.trim(), password });
    if (err) setError(err.message);
    setBusy(false);
  }

  if (!supabaseConfigured) return <>{children}</>;

  if (loading || (user && isAdmin === null && !error)) {
    return <Shell><p className="text-[14px] text-slate-500">Checking access…</p></Shell>;
  }

  if (!user) {
    const field = "mt-1 h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-[15px] outline-none focus:border-violet-500";
    return (
      <Shell>
        <h1 className="text-[20px] font-extrabold tracking-tight">Admin sign in</h1>
        <p className="mt-1 text-[13.5px] text-slate-500">For the SonoBuddy AI team only.</p>
        <form onSubmit={submit} className="mt-5 space-y-3">
          <label className="block text-[12.5px] font-semibold text-slate-600">Email
            <input className={field} type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label className="block text-[12.5px] font-semibold text-slate-600">Password
            <input className={field} type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
          {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-[13px] text-red-700">{error}</p>}
          <button type="submit" disabled={busy} className="h-11 w-full rounded-full text-[15px] font-bold text-white disabled:opacity-60" style={{ background: ACCENT }}>
            {busy ? "Signing in…" : "Sign in"}
          </button>
        </form>
      </Shell>
    );
  }

  if (!isAdmin) {
    return (
      <Shell>
        <h1 className="text-[20px] font-extrabold tracking-tight">No admin access</h1>
        <p className="mt-2 text-[14px] text-slate-600">
          {error ?? <>You&apos;re signed in as <b>{user.email}</b>, which isn&apos;t an admin account.</>}
        </p>
        <button onClick={() => void signOut()} className="mt-5 h-11 w-full rounded-full border border-slate-200 text-[15px] font-bold text-slate-700">
          Sign out and use another account
        </button>
      </Shell>
    );
  }

  return (
    <>
      {children}
      <button onClick={() => void signOut()}
        className="fixed bottom-4 right-4 z-40 rounded-full border border-slate-200 bg-white px-4 py-2 text-[12.5px] font-semibold text-slate-600 shadow-sm hover:bg-slate-50">
        Sign out ({user.email})
      </button>
    </>
  );
}
