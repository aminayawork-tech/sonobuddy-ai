"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

/** "Send me a new confirmation link", on the link-expired page. */
export default function ResendConfirmation() {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (state === "sending") return;
    setState("sending");
    setError(null);
    const { error: failed } = await createClient().auth.resend({
      type: "signup",
      email: email.trim(),
      options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
    });
    if (failed) {
      setError(failed.status === 429 ? "Please wait a minute before asking for another email." : "That didn't send. Check the address and try again.");
      setState("idle");
      return;
    }
    setState("sent");
  }

  if (state === "sent") {
    return (
      <p role="status" className="mt-5 text-sm" style={{ color: "#059669" }}>
        If that account still needs confirming, a new link is on its way. Check your spam folder too.
      </p>
    );
  }

  return (
    <form onSubmit={send} className="mt-5 border-t pt-5 text-left" style={{ borderColor: "#e2e8f0" }}>
      <label htmlFor="resend-email" className="text-sm font-semibold" style={{ color: "#0f172a" }}>
        Can&apos;t sign in yet? Get a new link
      </label>
      <input id="resend-email" type="email" required autoComplete="email" placeholder="Email address"
        value={email} onChange={(e) => setEmail(e.target.value)}
        className="mt-2 w-full rounded-xl border px-4 py-2.5 text-sm outline-none transition-colors focus:border-purple-400"
        style={{ borderColor: "#dde4ee", color: "#0f172a" }} />
      {error && <p role="alert" className="mt-2 text-sm" style={{ color: "#dc2626" }}>{error}</p>}
      <button type="submit" disabled={state === "sending"}
        className="mt-2 w-full rounded-xl border py-2.5 text-sm font-bold disabled:opacity-60"
        style={{ borderColor: "#ddd6fe", color: "#7c3aed", background: "#fff" }}>
        {state === "sending" ? "Sending…" : "Send a new link"}
      </button>
    </form>
  );
}
