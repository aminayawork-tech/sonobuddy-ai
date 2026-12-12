import type { ReactNode } from "react";
import type { Metadata } from "next";
import AdminGate from "./AdminGate";

export const metadata: Metadata = { title: "SonoBuddy AI Admin", robots: { index: false, follow: false } };

export default function AdminLayout({ children }: { children: ReactNode }) {
  return <AdminGate>{children}</AdminGate>;
}
