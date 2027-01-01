"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import Image from "next/image";
import ResendConfirmation from "@/components/ResendConfirmation";

function AuthErrorContent() {
  const params = useSearchParams();
  const type = params.get("type"); // "recovery" if we add it later

  const isReset = type === "recovery";

  return (
    <div
      className="flex min-h-screen items-center justify-center px-4"
      style={{ background: "#eef3f8" }}
    >
      <div
        className="w-full max-w-sm rounded-2xl p-8 shadow-xl text-center"
        style={{ background: "#fff" }}
      >
        {/* Logo */}
        <div className="mb-6 flex items-center justify-center gap-2 select-none">
          <Image src="/sonobuddy-favicon.png" alt="" width={24} height={24} className="rounded-lg" />
          <span>
            <span className="text-xl font-extrabold tracking-tight" style={{ color: "#0f172a" }}>Sono</span>
            <span className="text-xl font-extrabold tracking-tight" style={{ color: "#7c3aed" }}>Buddy </span>
            <span className="text-xl font-extrabold tracking-tight" style={{ color: "#7c3aed", fontStyle: "italic" }}>ai</span>
          </span>
        </div>

        <div
          className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full text-2xl"
          style={{ background: "#fef2f2" }}
        >
          🔗
        </div>

        <h1 className="text-lg font-bold mb-2" style={{ color: "#1a2235" }}>
          {isReset ? "Reset link expired" : "This link was already used"}
        </h1>

        <p className="text-sm mb-2" style={{ color: "#64748b" }}>
          {isReset
            ? "This password reset link has already been used or has expired."
            : "Your email is probably confirmed already. Try signing in with your email and password."}
        </p>

        <p className="text-sm mb-6" style={{ color: "#64748b" }}>
          Each link works once and expires after a while.
        </p>

        <div className="flex flex-col gap-2">
          <a
            href={isReset ? "/app?auth=forgot" : "/app?confirmed=1"}
            className="w-full rounded-xl py-2.5 text-sm font-bold text-white inline-block"
            style={{ background: "linear-gradient(135deg, #8b5cf6 0%, #7c3aed 100%)" }}
          >
            {isReset ? "Request a new reset link" : "Sign in"}
          </a>
          <a
            href="/app"
            className="w-full rounded-xl py-2.5 text-sm font-medium inline-block"
            style={{ color: "#64748b" }}
          >
            Back to home
          </a>
        </div>

        {!isReset && <ResendConfirmation />}
      </div>
    </div>
  );
}

export default function AuthErrorPage() {
  return (
    <Suspense>
      <AuthErrorContent />
    </Suspense>
  );
}
