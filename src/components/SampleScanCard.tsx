"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { SAMPLE_HREF, SAMPLE_IMAGE } from "@/lib/sampleScan";
import { trackEvent } from "@/lib/analytics";

// Opens the built-in sample scan: a finished walkthrough, no account and no upload needed.
export default function SampleScanCard({ from, onOpen }: { from: string; onOpen?: () => void }) {
  return (
    <Link
      href={SAMPLE_HREF}
      onClick={() => { trackEvent("sample_open", from); onOpen?.(); }}
      className="flex w-full items-center gap-3.5 rounded-2xl border-2 bg-white p-3 text-left transition-transform active:scale-[0.99]"
      style={{ borderColor: "#c4b5fd", boxShadow: "0 6px 18px rgba(124,58,237,0.12)" }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={SAMPLE_IMAGE} alt="" className="h-16 w-16 shrink-0 rounded-xl object-cover" style={{ background: "#000" }} />
      <span className="min-w-0 flex-1">
        <span className="block text-[15.5px] font-extrabold leading-tight" style={{ color: "#0f172a" }}>Try a sample scan</span>
        <span className="mt-1 block text-[12.5px] font-medium leading-snug" style={{ color: "#5a6a85" }}>
          See a full walkthrough now. No photo needed, and it&apos;s free.
        </span>
      </span>
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full" style={{ background: "#7c3aed" }}>
        <ArrowRight size={17} className="text-white" />
      </span>
    </Link>
  );
}
