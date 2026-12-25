import { NextRequest, NextResponse } from "next/server";

export const runtime = "edge";

// The visitor's country (2-letter code) from Vercel's edge, for the analytics
// dashboard's country breakdown. Only the country is returned; no IP or city.
export function GET(req: NextRequest) {
  const raw = req.headers.get("x-vercel-ip-country") ?? "";
  const country = /^[A-Z]{2}$/.test(raw) ? raw : null;
  return NextResponse.json({ country }, { headers: { "Cache-Control": "private, no-store" } });
}
