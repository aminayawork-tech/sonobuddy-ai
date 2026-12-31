import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** Handles the OAuth / email-confirmation callback from Supabase */
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const next = searchParams.get("next");

  // Supabase sends ?error= when the link itself was expired or already used.
  if (searchParams.get("error")) {
    return NextResponse.redirect(`${origin}/auth/error`);
  }

  // Token-hash flow (our email templates). The code works once, and email apps
  // often open links by themselves to scan them, so it isn't used here: the
  // confirm page uses it when the person presses the button.
  if (searchParams.get("token_hash") && searchParams.get("type")) {
    const confirm = new URL("/auth/confirm", origin);
    for (const key of ["token_hash", "type", "next"]) {
      const value = searchParams.get(key);
      if (value) confirm.searchParams.set(key, value);
    }
    return NextResponse.redirect(confirm);
  }

  // PKCE flow (default Supabase templates): Supabase has already confirmed the
  // email before redirecting here. The exchange only succeeds in the browser
  // that signed up, so anywhere else we send them to sign in instead of
  // showing an error.
  const code = searchParams.get("code");
  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(`${origin}${next ?? "/app?welcome=1"}`);
    if (next === "/auth/reset-password") return NextResponse.redirect(`${origin}/auth/error?type=recovery`);
    return NextResponse.redirect(`${origin}/app?confirmed=1`);
  }

  return NextResponse.redirect(`${origin}/auth/error`);
}
