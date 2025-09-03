import { withAuth } from "next-auth/middleware";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// Use NextAuth's withAuth for robust auth enforcement
export default withAuth(
  function middleware(req: NextRequest) {
    const isLogin = req.nextUrl.pathname === "/login";
    const token = (req as any).nextauth?.token;
    // If already logged in and visiting /login, redirect to callback or home
    if (isLogin && token) {
      const cb = req.nextUrl.searchParams.get("callbackUrl") || "/";
      return NextResponse.redirect(new URL(cb, req.url));
    }
    return NextResponse.next();
  },
  {
    pages: { signIn: "/login" },
    callbacks: {
      authorized: ({ token, req }) => {
        const isLogin = req.nextUrl.pathname === "/login";
        if (isLogin) return true; // allow unauthenticated access to /login
        return !!token; // require auth for all other matched routes
      },
    },
  }
);

// Protect everything except explicitly public paths
// - Exclude Next internals and static assets
// - Exclude auth endpoints and login page
export const config = {
  matcher: [
    "/", // explicitly protect root path
    "/login", // include login so we can bounce authenticated users
    "/((?!api/auth|_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml).*)",
  ],
};
