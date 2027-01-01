"use client";

import { useState } from "react";
import { Check, Crown } from "lucide-react";
import { useAuth } from "./AuthProvider";
import UpgradeModal from "./UpgradeModal";
import { FREE_SCAN_LIMIT } from "@/lib/plans";
import { OPEN_AUTH_EVENT } from "@/lib/onboarding";
import { trackEvent } from "@/lib/analytics";

const PRO_ADDS = ["Unlimited AI study sessions, no monthly cap", "A walkthrough for every image you study", "Cancel anytime"];

// Shown under the summary of a result. Visitors without an account are invited to try their own
// image; free members see what Pro adds. Pro members see nothing.
export default function AfterResultCard({ sample }: { sample: boolean }) {
  const { user, profile, loading } = useAuth();
  const [showUpgrade, setShowUpgrade] = useState(false);

  if (loading) return null;

  if (!user) {
    return (
      <div className="mb-5 rounded-2xl p-5 text-white" data-print="hide"
        style={{ background: "linear-gradient(135deg, #8b5cf6 0%, #7c3aed 45%, #6d28d9 100%)", boxShadow: "0 14px 34px rgba(124,58,237,0.35)" }}>
        <p className="text-lg font-extrabold leading-tight">Now try it with your own image</p>
        <p className="mt-1.5 text-sm leading-relaxed" style={{ color: "#ede9fe" }}>
          Create a free account and get {FREE_SCAN_LIMIT} AI study sessions every month. You can ask questions about each image too.
        </p>
        <button
          onClick={() => {
            trackEvent("sample_signup");
            window.dispatchEvent(new CustomEvent(OPEN_AUTH_EVENT, { detail: "signup" }));
          }}
          className="mt-4 w-full rounded-xl bg-white py-3 text-[15px] font-bold active:scale-[0.98]" style={{ color: "#6d28d9" }}>
          Create free account
        </button>
        <p className="mt-2.5 text-center text-xs" style={{ color: "#ddd6fe" }}>No credit card needed</p>
      </div>
    );
  }

  if (!profile || profile.tier !== "free") return null;
  const left = Math.max(0, FREE_SCAN_LIMIT - profile.scans_used_this_month);

  return (
    <>
      {showUpgrade && <UpgradeModal onClose={() => setShowUpgrade(false)} limitReached={left === 0} />}
      <div className="mb-5 rounded-2xl p-5 text-white" data-print="hide"
        style={{ background: "radial-gradient(140% 120% at 0% 0%, #4c1d95 0%, #1e1038 55%, #0b0718 100%)", boxShadow: "0 10px 30px rgba(76,29,149,0.35)" }}>
        <p className="flex items-center gap-2 text-lg font-extrabold leading-tight">
          <Crown size={18} style={{ color: "#c4b5fd" }} /> What Pro adds
        </p>
        <p className="mt-1.5 text-sm" style={{ color: "#c4b5fd" }}>
          {left === 0 ? "You've used this month's free sessions." : `You have ${left} of ${FREE_SCAN_LIMIT} free sessions left this month.`}
        </p>
        <div className="mt-3 space-y-2">
          {PRO_ADDS.map((t) => (
            <p key={t} className="flex items-start gap-2.5 text-sm font-semibold">
              <Check size={16} className="mt-0.5 shrink-0" style={{ color: "#c4b5fd" }} /> {t}
            </p>
          ))}
        </div>
        <button
          onClick={() => { trackEvent("after_result_pro", sample ? "sample" : "own image"); setShowUpgrade(true); }}
          className="mt-4 w-full rounded-xl bg-white py-3 text-[15px] font-bold active:scale-[0.98]" style={{ color: "#6d28d9" }}>
          See Pro plans
        </button>
      </div>
    </>
  );
}
