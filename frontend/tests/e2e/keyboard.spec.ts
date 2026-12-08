import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { expectKeyboardReachesEverything } from "./keyboard";
import { signInAs } from "./session";

test("keyboard reaches every link on the landing page with visible focus", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
  await expectKeyboardReachesEverything(page);
});

test("keyboard reaches every control on sign-in with visible focus", async ({
  page,
}) => {
  await page.goto("/signin");
  await expect(
    page.getByRole("button", { name: "Sign in with Google" }),
  ).toBeVisible();
  await expectKeyboardReachesEverything(page);
});

test("keyboard reaches every control on the dashboard with visible focus", async ({
  page,
  context,
}) => {
  await signInAs(context, "Test Planner");
  await page.goto("/dashboard");
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  await expectKeyboardReachesEverything(page);
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`sign-in has no accessibility violations in ${colorScheme} mode`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto("/signin");
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
  });
}
