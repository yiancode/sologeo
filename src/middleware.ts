import { auth } from "@/lib/auth";
import createMiddleware from "next-intl/middleware";
import { type NextRequest, NextResponse } from "next/server";
import { routing } from "./i18n/routing";

const intlMiddleware = createMiddleware(routing);

// Routes that require authentication
const PROTECTED_ROUTES = ["/dashboard", "/settings", "/ai"];
// Routes only accessible to admins
const ADMIN_ROUTES = ["/admin"];
// Routes that redirect logged-in users
const AUTH_ROUTES = ["/sign-in", "/sign-up"];

export async function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname;

  // Remove locale prefix for route matching
  const pathnameWithoutLocale = pathname.replace(/^\/(?:en|zh)(?=\/|$)/, "") || "/";

  // Check if it's a protected route
  const isProtected = PROTECTED_ROUTES.some((route) =>
    pathnameWithoutLocale.startsWith(route)
  );
  const isAdmin = ADMIN_ROUTES.some((route) =>
    pathnameWithoutLocale.startsWith(route)
  );
  const isAuthRoute = AUTH_ROUTES.some((route) =>
    pathnameWithoutLocale.startsWith(route)
  );

  if (isProtected || isAdmin) {
    const session = await auth.api.getSession({
      headers: request.headers,
    });

    if (!session) {
      const signInUrl = new URL("/sign-in", request.url);
      signInUrl.searchParams.set("callbackUrl", pathname);
      return NextResponse.redirect(signInUrl);
    }

    // Check admin access
    if (isAdmin && session.user.role !== "admin") {
      return NextResponse.redirect(new URL("/dashboard", request.url));
    }

    // Check if user is banned
    if (session.user.banned) {
      return NextResponse.redirect(new URL("/banned", request.url));
    }
  }

  // Apply i18n middleware
  return intlMiddleware(request);
}

export const config = {
  matcher: [
    // Match all paths except static files, api routes, and Next.js internals
    "/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
