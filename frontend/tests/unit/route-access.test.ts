import { describe, expect, test } from "vitest";
import { routeAccess } from "@/lib/route-access";

describe("routeAccess", () => {
  test.each([
    ["/", false, "allow"],
    ["/signin", false, "allow"],
    ["/dashboard", false, "redirect-to-signin"],
    ["/dashboard/runs/1", false, "redirect-to-signin"],
    ["/api/v1/me", false, "unauthorized"],
    ["/api/v1", false, "unauthorized"],
    ["/api/v10", false, "allow"],
    ["/dashboard", true, "allow"],
    ["/api/v1/me", true, "allow"],
  ] as const)("%s signed in %s → %s", (pathname, signedIn, expected) => {
    expect(routeAccess(pathname, signedIn)).toBe(expected);
  });
});
