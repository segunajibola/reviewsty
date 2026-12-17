/**
 * Next.js Proxy: refreshes the Supabase session cookie and redirects
 * signed-out visitors away from app pages early. This is an optimistic UX
 * check only — real authorization happens in requireWorkspace() on every
 * page/action and in Postgres RLS.
 */
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const PROTECTED = ["/dashboard", "/campaigns", "/reviews", "/insights", "/plans", "/learn", "/analytics", "/billing", "/settings", "/onboarding", "/promote", "/reports", "/admin"];
/** Referral code from /register?ref=CODE, kept until the new business is created. */
const REFERRAL_COOKIE = "rv_ref";
const AUTH_PAGES = ["/login", "/register"];

export async function proxy(request: NextRequest) {
  const response = await session(request);
  const ref = request.nextUrl.searchParams.get("ref");
  if (request.nextUrl.pathname === "/register" && ref && /^[A-Za-z0-9]{6,12}$/.test(ref)) {
    response.cookies.set(REFERRAL_COOKIE, ref.toUpperCase(), { path: "/", httpOnly: true, sameSite: "lax", maxAge: 60 * 60 * 24 * 30 });
  }
  return response;
}

async function session(request: NextRequest) {
  let response = NextResponse.next({ request });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return response;

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers ?? {}).forEach(([k, v]) => response.headers.set(k, v));
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { pathname, search } = request.nextUrl;
  const isProtected = PROTECTED.some((p) => pathname === p || pathname.startsWith(p + "/"));

  if (!user && isProtected) {
    const login = request.nextUrl.clone();
    login.pathname = "/login";
    login.search = `?next=${encodeURIComponent(pathname + search)}`;
    return NextResponse.redirect(login);
  }
  if (user && AUTH_PAGES.includes(pathname)) {
    const home = request.nextUrl.clone();
    home.pathname = "/dashboard";
    home.search = "";
    return NextResponse.redirect(home);
  }
  if (user) response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export const config = {
  matcher: [
    "/dashboard/:path*", "/campaigns/:path*", "/reviews/:path*", "/insights/:path*", "/plans/:path*",
    "/learn/:path*", "/analytics/:path*", "/billing/:path*", "/settings/:path*", "/onboarding",
    "/promote/:path*", "/reports/:path*", "/admin/:path*",
    "/login", "/register", "/reset-password", "/invite/:path*", "/auth/:path*",
  ],
};
