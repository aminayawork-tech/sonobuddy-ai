"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Camera, ClipboardList, Clock } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";

const ALL_TABS = [
  { href: "/app",       label: "Home",      Icon: Home,          authOnly: false },
  { href: "/scan",      label: "Scan",      Icon: Camera,        authOnly: false },
  { href: "/protocols", label: "Protocols", Icon: ClipboardList, authOnly: false },
  { href: "/history",   label: "History",   Icon: Clock,         authOnly: true  },
];

export default function BottomNav() {
  const pathname = usePathname();
  const { user } = useAuth();

  const tabs = user ? ALL_TABS : ALL_TABS.filter((t) => !t.authOnly);

  // The marketing page at "/" has its own header and footer.
  if (pathname === "/" || pathname.startsWith("/support") || pathname.startsWith("/admin")) return null;

  return (
    <nav
      className="bottom-nav fixed bottom-0 left-0 right-0 z-50 flex md:hidden"
      style={{
        background: "#000000",
        borderTop: "1px solid #27272a",
        paddingBottom: "env(safe-area-inset-bottom)",
      }}
    >
      {tabs.map(({ href, label, Icon }) => {
        const active = pathname === href || (href !== "/" && pathname.startsWith(href));
        return (
          <Link
            key={href}
            href={href}
            className="flex flex-1 flex-col items-center justify-center gap-0.5 py-3 transition-colors"
            style={{ color: active ? "#a78bfa" : "#71717a" }}
          >
            <Icon size={22} strokeWidth={active ? 2.5 : 1.8} />
            <span style={{ fontSize: "10px", fontWeight: active ? 700 : 500 }}>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
