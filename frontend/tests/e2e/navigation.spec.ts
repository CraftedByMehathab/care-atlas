import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { LANDING_SECTIONS } from "@/lib/landing-sections";
import { signInAs } from "./session";

const header = (page: Page) => page.getByRole("banner");

test("signed out, the header offers Sign in", async ({ page }) => {
  await page.goto("/");
  await header(page).getByRole("link", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/signin/);
  await expect(
    page.getByRole("button", { name: "Sign in with Google" }),
  ).toBeVisible();
});

test("signed in, the header shows the user's name", async ({
  page,
  context,
}) => {
  await signInAs(context, "Test Planner");
  await page.goto("/");
  await header(page).getByRole("link", { name: "Test Planner" }).click();
  await expect(page).toHaveURL("/dashboard");
});

test("the wordmark on the dashboard returns home", async ({
  page,
  context,
}) => {
  await signInAs(context, "Test Planner");
  await page.goto("/dashboard");
  await header(page).getByRole("link", { name: "CareAtlas" }).click();
  await expect(page).toHaveURL("/");
});

test("section links scroll each heading below the header", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name === "mobile", "Section links hide on phones");
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Sections" });
  for (const { id, label } of LANDING_SECTIONS) {
    await nav.getByRole("link", { name: label, exact: true }).click();
    await expect(page).toHaveURL(`/#${id}`);
    const heading = page.locator(`#${id}-title`);
    await expect(heading).toBeInViewport();
    await expect
      .poll(async () => {
        const headerBox = await header(page).boundingBox();
        const headingBox = await heading.boundingBox();
        return headingBox!.y - (headerBox!.y + headerBox!.height);
      })
      .toBeGreaterThanOrEqual(0);
  }
});

test("on phones the section links hide without horizontal scroll", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "Phone layout only");
  await page.goto("/");
  await expect(page.getByRole("navigation", { name: "Sections" })).toBeHidden();
  await expect(
    header(page).getByRole("link", { name: "Sign in" }),
  ).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

test("keyboard users can skip to the main content", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  const skipLink = page.getByRole("link", { name: "Skip to main content" });
  await expect(skipLink).toBeFocused();
  await expect(skipLink).toBeVisible();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("link", { name: "Start planning" }),
  ).toBeFocused();
});

test("header links show a visible focus ring", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  const wordmark = header(page).getByRole("link", { name: "CareAtlas" });
  await expect(wordmark).toBeFocused();
  const boxShadow = await wordmark.evaluate(
    (element) => getComputedStyle(element).boxShadow,
  );
  expect(boxShadow).not.toBe("none");
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`signed-in pages have no accessibility violations in ${colorScheme} mode`, async ({
    page,
    context,
  }) => {
    await signInAs(context, "Test Planner");
    await page.emulateMedia({ colorScheme });
    for (const path of ["/", "/dashboard"]) {
      await page.goto(path);
      await expect(
        header(page).getByRole("link", { name: "Test Planner" }),
      ).toBeVisible();
      const results = await new AxeBuilder({ page }).analyze();
      expect(results.violations).toEqual([]);
    }
  });
}
