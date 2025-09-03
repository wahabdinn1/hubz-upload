import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// Cookie-based optimistic auth check per Next.js guide
export function middleware(req: NextRequest) {
  const { nextUrl, cookies } = req;
  const pathname = nextUrl.pathname;
  const isLogin = pathname === "/login";
  if (process.env.NODE_ENV !== "production") {
    console.log(`[mw] path=${pathname} cookies.session=${cookies.has("next-auth.session-token") || cookies.has("__Secure-next-auth.session-token")}`);
  }

  // Quick probe to verify middleware execution and header visibility
  if (pathname === "/mw-ping") {
    return new Response("mw-ok", {
      status: 200,
      headers: {
        "x-mw": "hit",
        "content-type": "text/plain; charset=utf-8",
      },
    });
  }

  const isPublic =
    isLogin ||
    pathname.startsWith("/api/auth") ||
    pathname.startsWith("/_next/") ||
    pathname.startsWith("/public/") ||
    pathname === "/favicon.ico" ||
    pathname === "/robots.txt" ||
    pathname === "/sitemap.xml";

  const hasSession =
    cookies.has("next-auth.session-token") ||
    cookies.has("__Secure-next-auth.session-token");

  if (!hasSession && !isPublic) {
    const url = new URL("/login", req.url);
    url.searchParams.set("callbackUrl", pathname + nextUrl.search);
    const res = NextResponse.redirect(url);
    res.headers.set("x-mw", "login-redirect");
    res.headers.set("x-mw-path", pathname);
    res.headers.set("x-mw-public", String(isPublic));
    return res;
  }
  if (hasSession && isLogin) {
    const cb = nextUrl.searchParams.get("callbackUrl") || "/";
    const res = NextResponse.redirect(new URL(cb, req.url));
    res.headers.set("x-mw", "login-bounce");
    res.headers.set("x-mw-path", pathname);
    res.headers.set("x-mw-public", String(isPublic));
    return res;
  }
  const res = NextResponse.next();
  res.headers.set("x-mw", "pass");
  res.headers.set("x-mw-path", pathname);
  res.headers.set("x-mw-public", String(isPublic));
  return res;
}

export const config = {
  matcher: ["/(.*)"],
};
