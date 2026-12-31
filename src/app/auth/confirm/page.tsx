"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import Image from "next/image";
import { CheckCircle, Loader2, MailCheck } from "lucide-react";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import { trackEvent } from "@/lib/analytics";

/**
 * Where the links in our emails end up. The code in the link works once, and
 * many email apps open links on their own to scan them, which used to spend
 * the code before the person tapped it and showed them "Link expired". So the
 * code is only used when someone presses the button here.
 */
const COPY: Record<string, { title: string; body: string; button: string }> = {
  recovery:     { title: "Reset your password",   body: "Tap below to choose a new password.",               button: "Continue" },
  email_change: { title: "Confirm your new email", body: "Tap below to start using this email address.",      button: "Confirm new email" },
  magiclink:    { title: "Sign in",                body: "Tap below to sign in to SonoBuddy AI.",             button: "Sign in" },
  default:      { title: "Confirm your email",     body: "One tap and your free account is ready.",           button: "Confirm my email" },
};

/** Only pages on this site, never a full address from the link. */
const safeNext = (next: string | null) => (next && /^\/(?![/\\])/.test(next) ? next : null);

function ConfirmContent() {
  const params = useSearchParams();
  const tokenHash = params.get("token_hash");
  const type = params.get("type") as EmailOtpType | null;
  const next = safeNext(params.get("next"));
  const isReset = type === "recovery";
  const copy = COPY[type ?? "default"] ?? COPY.default;

  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    if (loading) return;
    const errorPage = `/auth/error${isReset ? "?type=recovery" : ""}`;
    if (!tokenHash || !type) { window.location.assign(errorPage); return; }
    setLoading(true);
    setError(null);
    try {
      const supabase = createClient();
      const { error: failed } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
      if (failed) {
        // No answer, or the server had a problem: the link is still good.
        if (!failed.status || failed.status >= 500 || failed.status === 429) {
          setError("We couldn't reach the server. Check your connection and try again.");
          setLoading(false);
          return;
        }
        trackEvent("confirm_failed", type);
        // Tapped twice: they may already be signed in here.
        const { data } = await supabase.auth.getSession();
        window.location.assign(!isReset && data.session ? next ?? "/app" : errorPage);
        return;
      }
      trackEvent("confirm_ok", type);
      if (isReset) { window.location.assign("/auth/reset-password"); return; }
      setLoading(false);
      setDone(true);
    } catch {
      setError("We couldn't reach the server. Check your connection and try again.");
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4" style={{ background: "#eef3f8" }}>
      <div className="w-full max-w-sm rounded-2xl p-8 shadow-xl text-center" style={{ background: "#fff" }}>
        <div className="mb-6 flex items-center justify-center gap-2 select-none">
          <Image src="/sonobuddy-favicon.png" alt="" width={24} height={24} className="rounded-lg" />
          <span className="text-xl font-extrabold tracking-tight">
            <span style={{ color: "#0f172a" }}>Sono</span>
            <span style={{ color: "#7c3aed" }}>Buddy </span>
            <span style={{ color: "#7c3aed", fontStyle: "italic" }}>ai</span>
          </span>
        </div>

        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full"
          style={{ background: done ? "#ecfdf5" : "#f5f3ff", color: done ? "#059669" : "#7c3aed" }}>
          {done ? <CheckCircle size={24} /> : <MailCheck size={24} />}
        </div>

        <h1 className="text-lg font-bold mb-2" style={{ color: "#0f172a" }}>
          {done ? "You're all set" : copy.title}
        </h1>
        <p className="text-sm mb-6" style={{ color: "#64748b" }}>
          {done
            ? "Using the app? Go back to it and sign in with your email and password. Or keep going here."
            : copy.body}
        </p>

        {error && (
          <p role="alert" className="mb-4 rounded-xl border px-3 py-2.5 text-sm"
            style={{ borderColor: "#fca5a5", background: "#fef2f2", color: "#dc2626" }}>
            {error}
          </p>
        )}

        {done ? (
          <a href={next ?? "/app?welcome=1"}
            className="inline-block w-full rounded-xl py-3 text-sm font-bold text-white"
            style={{ background: "#7c3aed" }}>
            Continue here
          </a>
        ) : (
          <button onClick={confirm} disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold text-white disabled:opacity-60"
            style={{ background: "#7c3aed" }}>
            {loading && <Loader2 size={14} className="animate-spin" />}
            {copy.button}
          </button>
        )}
      </div>
    </div>
  );
}

export default function ConfirmPage() {
  return (
    <Suspense>
      <ConfirmContent />
    </Suspense>
  );
}
