import { expect, test } from "@playwright/test";
import { signInAs } from "./session";

test.describe("signed out", () => {
  test("dashboard redirects to sign-in and returns afterwards", async ({
    page,
  }) => {
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/signin\?callbackUrl=%2Fdashboard$/);
    await expect(
      page.getByRole("button", { name: "Sign in with Google" }),
    ).toBeVisible();
  });

  test("API returns the contract 401 error", async ({ request }) => {
    const response = await request.get("/api/v1/me");
    expect(response.status()).toBe(401);
    const body = await response.json();
    expect(body.error).toMatchObject({
      code: "unauthenticated",
      retryable: false,
    });
    expect(body.error.request_id).toEqual(expect.any(String));
  });
});

test.describe("signed in", () => {
  test("dashboard shows the user, API returns them, sign-out ends the session", async ({
    page,
    context,
  }) => {
    const { userId, email } = await signInAs(context, "Test Planner");

    await page.goto("/dashboard");
    await expect(page.getByText("Signed in as Test Planner")).toBeVisible();

    const me = await page.request.get("/api/v1/me");
    expect(await me.json()).toEqual({
      id: userId,
      name: "Test Planner",
      email,
    });

    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL("/");

    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/signin/);
  });
});
