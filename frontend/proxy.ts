import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { unauthenticated } from "@/lib/api-error";
import { routeAccess } from "@/lib/route-access";

export const proxy = auth((request) => {
  const { pathname, search } = request.nextUrl;
  const access = routeAccess(pathname, Boolean(request.auth?.user));

  if (access === "unauthorized") return unauthenticated();
  if (access === "redirect-to-signin") {
    const signInUrl = new URL("/signin", request.nextUrl.origin);
    signInUrl.searchParams.set("callbackUrl", pathname + search);
    return NextResponse.redirect(signInUrl);
  }
});

export const config = {
  matcher: ["/dashboard/:path*", "/api/v1/:path*"],
};
