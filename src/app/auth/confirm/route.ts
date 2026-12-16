/** Handles Supabase auth email links (sign-up confirmation, recovery). Supports token_hash and PKCE ?code=. */
import { type EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

function safeTarget(next: string | null, origin: string) {
  try {
    const u = new URL(next && next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard", origin);
    return u.origin === origin ? u : new URL("/dashboard", origin);
  } catch {
    return new URL("/dashboard", origin);
  }
}

export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const code = searchParams.get("code");
  const supabase = await createClient();
  let ok = false;
  if (tokenHash && type) ok = !(await supabase.auth.verifyOtp({ type, token_hash: tokenHash })).error;
  else if (code) ok = !(await supabase.auth.exchangeCodeForSession(code)).error;
  if (!ok) return NextResponse.redirect(new URL("/login?error=link", origin));
  if (type === "recovery") return NextResponse.redirect(new URL("/reset-password", origin));
  return NextResponse.redirect(safeTarget(searchParams.get("next"), origin));
}
