import Link from "next/link";
import { BarChart3, FlaskConical } from "lucide-react";

// Admin home: links to the admin tools. The data behind them is admin-only (admins table).
const TOOLS = [
  { href: "/admin/heatmap", title: "Analytics & tap heatmap", sub: "Sessions, revenue, paywall funnel, top screens and where people tap", Icon: BarChart3 },
  { href: "/admin/models", title: "AI model comparison", sub: "Run test scans through each model to compare quality and cost", Icon: FlaskConical },
];

export default function AdminHome() {
  return (
    <div className="min-h-screen px-5 py-12" style={{ background: "#F1F3F6", color: "#0E1726" }}>
      <div className="mx-auto max-w-2xl">
        <p className="text-[26px] font-black tracking-tight">
          Sono<span style={{ color: "#7c3aed" }}>Buddy AI</span> <span className="font-bold text-slate-400">Admin</span>
        </p>
        <div className="mt-6 space-y-3">
          {TOOLS.map(({ href, title, sub, Icon }) => (
            <Link key={href} href={href} className="flex items-center gap-4 rounded-[22px] bg-white p-5 transition-transform hover:-translate-y-0.5"
              style={{ boxShadow: "0 1px 2px rgba(14,23,38,0.06), 0 8px 24px -18px rgba(14,23,38,0.3)" }}>
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl" style={{ background: "#f3eafe", color: "#7c3aed" }}>
                <Icon size={22} />
              </span>
              <span>
                <span className="block text-[16px] font-extrabold">{title}</span>
                <span className="block text-[13.5px] text-slate-500">{sub}</span>
              </span>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
