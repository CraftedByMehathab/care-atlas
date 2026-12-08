export type RouteAccess = "allow" | "redirect-to-signin" | "unauthorized";

const isUnder = (pathname: string, prefix: string) =>
  pathname === prefix || pathname.startsWith(`${prefix}/`);

/** Decides what a request gets before rendering: the planner and API need a session. */
export function routeAccess(pathname: string, signedIn: boolean): RouteAccess {
  if (signedIn) return "allow";
  if (isUnder(pathname, "/api/v1")) return "unauthorized";
  if (isUnder(pathname, "/dashboard")) return "redirect-to-signin";
  return "allow";
}
