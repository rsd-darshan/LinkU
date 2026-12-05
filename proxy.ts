import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

/** Routes that require sign-in. Unauthenticated users are redirected to sign-in. */
const isProtectedRoute = createRouteMatcher([
  "/",
  "/dashboard(.*)",
  "/profile(.*)",
  "/channels(.*)",
  "/messages(.*)",
  "/admin(.*)",
  "/api/admin(.*)",
  "/booking(.*)",
  "/mentors(.*)",
  "/conitibi-ai(.*)",
  "/networking(.*)",
  "/notifications(.*)",
  "/reviews(.*)",
  "/feed(.*)",
  "/search(.*)",
  "/post(.*)",
]);
/** Admin-only routes: redirect non-admins to dashboard. */
const isAdminRoute = createRouteMatcher(["/admin(.*)", "/api/admin(.*)"]);

export default clerkMiddleware(async (auth, req) => {
  const requestId = req.headers.get("x-request-id") ?? crypto.randomUUID();
  const requestHeaders = new Headers(req.headers);
  requestHeaders.set("x-request-id", requestId);

  if (isProtectedRoute(req)) {
    await auth.protect();
  }

  if (isAdminRoute(req)) {
    // Checks the DB directly (same source every `requireRole(["ADMIN"])` call uses)
    // instead of `sessionClaims.metadata`, which requires a Clerk Dashboard "Customize
    // session token" setting (`{"metadata": "{{user.public_metadata}}"}`). If that
    // setting is ever unset, sessionClaims.metadata is silently absent and a
    // claims-based check fails closed for every admin with no error surfaced. Next.js
    // Proxy (this file) always runs on Node.js, so a direct Postgres query is safe here.
    //
    // Uses the `auth` parameter passed into this middleware callback, not the standalone
    // auth() import from "@clerk/nextjs/server" (e.g. via lib/auth.ts's getCurrentDbUser) —
    // that standalone helper is for Server Components/Route Handlers downstream of the
    // middleware and throws "can't detect usage of clerkMiddleware()" when called from
    // inside the middleware body itself.
    const { userId } = await auth();
    const dbUser = userId ? await prisma.user.findUnique({ where: { clerkId: userId }, select: { role: true } }) : null;
    if (dbUser?.role !== "ADMIN") {
      const redirectResponse = NextResponse.redirect(new URL("/dashboard", req.url));
      redirectResponse.headers.set("x-request-id", requestId);
      return redirectResponse;
    }
  }

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("x-request-id", requestId);
  return response;
});

export const config = {
  matcher: ["/((?!_next|.*\\..*).*)", "/", "/(api|trpc)(.*)"]
};
