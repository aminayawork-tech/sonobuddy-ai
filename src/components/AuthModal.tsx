"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { Eye, EyeOff, Loader2, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

interface AuthModalProps {
  onClose: () => void;
  /** If provided, shown above the form as context for why auth is required */
  reason?: string;
  /** Open the modal directly in a specific mode */
  initialMode?: "signin" | "signup" | "forgot";
}

export default function AuthModal({ onClose, reason, initialMode = "signin" }: AuthModalProps) {
  const router = useRouter();
  const [mode,     setMode]     = useState<"signin" | "signup" | "forgot">(initialMode);
  const [fullName, setFullName] = useState("");
  const [email,    setEmail]    = useState("");
  const [password, setPassword] = useState("");
  const [showPw,   setShowPw]   = useState(false);
  const [loading,  setLoading]  = useState(false);
  const [error,    setError]    = useState<string | null>(null);
  const [sent,     setSent]     = useState(false); // email sent (confirm or reset)

  const [notice,   setNotice]   = useState<string | null>(null); // on the "check your email" screen
  const [resendIn, setResendIn] = useState(0);

  const supabase = createClient();

  // Supabase accepts one confirmation email a minute.
  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn(resendIn - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  // The email link opens in a browser, so the app doesn't know it was tapped.
  // They typed their password a moment ago: sign in with it here.
  async function handleConfirmed() {
    setNotice(null);
    setLoading(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (!error) { onClose(); router.push("/scan"); return; }
      setNotice(
        error.code === "email_not_confirmed"
          ? "Your email isn't confirmed yet. Open the email, tap the link, then press Confirm my email."
          : error.code === "invalid_credentials"
          ? "That didn't match an account. If you've signed up before, sign in with your original password or reset it."
          : "We couldn't sign you in. Check your connection and try again."
      );
    } catch {
      setNotice("We couldn't sign you in. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleResend() {
    setNotice(null);
    setResendIn(60);
    const { error } = await supabase.auth.resend({
      type: "signup",
      email,
      options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
    });
    setNotice(error ? "That didn't send. Wait a minute and try again." : "Sent. Check your spam folder too.");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      if (mode === "signup") {
        const { error } = await supabase.auth.signUp({
          email, password,
          options: {
            data: { full_name: fullName.trim() },
            emailRedirectTo: `${window.location.origin}/auth/callback`,
          },
        });
        if (error) throw error;
        setSent(true);
        setResendIn(60);
      } else if (mode === "forgot") {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/auth/callback?next=/auth/reset-password`,
        });
        if (error) throw error;
        setSent(true);
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        onClose();
        router.push("/scan");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    /* Backdrop */
    <div
      className="keyboard-overlay z-[120] flex items-center justify-center overflow-y-auto px-4 py-6"
      style={{ background: "rgba(0,0,0,0.45)" }}
      onClick={(e) => { if (e.target === e.currentTarget && !sent) onClose(); }}>

      <div
        className="relative m-auto w-full max-w-sm rounded-2xl border p-7 shadow-2xl"
        style={{ background: "#ffffff", borderColor: "#dde4ee" }}>

        {/* Close */}
        <button
          onClick={onClose}
          className="absolute right-4 top-4 rounded-full p-1.5 transition-colors hover:bg-slate-100"
          style={{ color: "#94a3b8" }}>
          <X size={16} />
        </button>

        {/* Logo */}
        <div className="mb-5 flex items-center gap-2 select-none">
          <Image src="/sonobuddy-favicon.png" alt="" width={24} height={24} className="rounded-lg" />
          <span>
            <span className="text-xl font-extrabold tracking-tight" style={{ color: "#0f172a" }}>Sono</span>
            <span className="text-xl font-extrabold tracking-tight" style={{ color: "#7c3aed" }}>Buddy </span>
            <span className="text-xl font-extrabold tracking-tight" style={{ color: "#7c3aed", fontStyle: "italic" }}>ai</span>
          </span>
        </div>

        {sent ? (
          /* ── Email sent state (signup confirm OR password reset) ── */
          <div className="py-4 text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full"
              style={{ background: "#f5f3ff" }}>
              <span className="text-xl">📧</span>
            </div>
            <p className="font-semibold" style={{ color: "#0f172a" }}>Check your email</p>
            <p className="mt-1 text-sm" style={{ color: "#64748b" }}>
              {mode === "forgot"
                ? <>We sent a password reset link to <strong>{email}</strong>. Click it to set a new password.</>
                : <>We sent a link to <strong>{email}</strong>. Tap it, confirm your email, then come back here.</>}
            </p>
            {notice && (
              <p role="status" className="mt-4 rounded-xl border px-3 py-2.5 text-sm"
                style={{ borderColor: "#ddd6fe", background: "#f5f3ff", color: "#6d28d9" }}>
                {notice}
              </p>
            )}
            {mode === "signup" ? (
              <>
                <button
                  onClick={handleConfirmed}
                  disabled={loading}
                  className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-bold text-white disabled:opacity-60"
                  style={{ background: "#7c3aed" }}>
                  {loading && <Loader2 size={14} className="animate-spin" />}
                  I confirmed my email
                </button>
                <button
                  onClick={handleResend}
                  disabled={resendIn > 0}
                  className="mt-3 text-sm font-semibold underline disabled:no-underline disabled:opacity-60"
                  style={{ color: "#7c3aed" }}>
                  {resendIn > 0 ? `Send it again in ${resendIn}s` : "Send it again"}
                </button>
              </>
            ) : (
              <button
                onClick={onClose}
                className="mt-5 w-full rounded-xl py-2.5 text-sm font-bold text-white"
                style={{ background: "#7c3aed" }}>
                Got it
              </button>
            )}
          </div>
        ) : (
          <>
            {reason && mode !== "forgot" && (
              <div className="mb-4 rounded-xl border px-3 py-2.5 text-sm"
                style={{ borderColor: "#ddd6fe", background: "#f5f3ff", color: "#6d28d9" }}>
                {reason}
              </div>
            )}

            <h2 className="mb-1 text-lg font-bold" style={{ color: "#0f172a" }}>
              {mode === "signin" ? "Sign in" : mode === "signup" ? "Create your account" : "Reset password"}
            </h2>
            <p className="mb-5 text-sm" style={{ color: "#64748b" }}>
              {mode === "signin"
                ? "Welcome back — sign in to continue scanning."
                : mode === "signup"
                ? "Free — 5 scans a month, no credit card required."
                : "Enter your email and we'll send you a reset link."}
            </p>

            {error && (
              <div className="mb-4 rounded-xl border px-3 py-2.5 text-sm"
                style={{ borderColor: "#fca5a5", background: "#fef2f2", color: "#dc2626" }}>
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3">
              {mode === "signup" && (
                <input
                  type="text"
                  placeholder="Full name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                  className="w-full rounded-xl border px-4 py-2.5 text-sm outline-none transition-colors focus:border-purple-400"
                  style={{ borderColor: "#dde4ee", color: "#0f172a" }}
                />
              )}

              <input
                type="email"
                placeholder="Email address"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full rounded-xl border px-4 py-2.5 text-sm outline-none transition-colors focus:border-purple-400"
                style={{ borderColor: "#dde4ee", color: "#0f172a" }}
              />

              {mode !== "forgot" && (
                <div className="relative">
                  <input
                    type={showPw ? "text" : "password"}
                    placeholder="Password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    minLength={6}
                    className="w-full rounded-xl border px-4 py-2.5 pr-10 text-sm outline-none transition-colors focus:border-purple-400"
                    style={{ borderColor: "#dde4ee", color: "#0f172a" }}
                  />
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={() => setShowPw(!showPw)}
                    className="absolute right-3 top-1/2 -translate-y-1/2"
                    style={{ color: "#94a3b8" }}>
                    {showPw ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>
              )}

              {mode === "signin" && (
                <div className="text-right">
                  <button
                    type="button"
                    onClick={() => { setMode("forgot"); setError(null); }}
                    className="text-xs underline"
                    style={{ color: "#64748b" }}>
                    Forgot password?
                  </button>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-bold text-white disabled:opacity-60"
                style={{ background: "#7c3aed" }}>
                {loading && <Loader2 size={14} className="animate-spin" />}
                {mode === "signin" ? "Sign in" : mode === "signup" ? "Create account" : "Send reset link"}
              </button>
            </form>

            <p className="mt-4 text-center text-sm" style={{ color: "#64748b" }}>
              {mode === "forgot" ? (
                <>
                  Remember your password?{" "}
                  <button
                    onClick={() => { setMode("signin"); setError(null); }}
                    className="font-semibold underline"
                    style={{ color: "#7c3aed" }}>
                    Sign in
                  </button>
                </>
              ) : (
                <>
                  {mode === "signin" ? "Don't have an account?" : "Already have an account?"}{" "}
                  <button
                    onClick={() => { setMode(mode === "signin" ? "signup" : "signin"); setError(null); }}
                    className="font-semibold underline"
                    style={{ color: "#7c3aed" }}>
                    {mode === "signin" ? "Sign up free" : "Sign in"}
                  </button>
                </>
              )}
            </p>
          </>
        )}
      </div>
    </div>
  );
}
