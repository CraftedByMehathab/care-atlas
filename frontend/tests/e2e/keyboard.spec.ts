import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { signInAs } from "./session";

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])';

/** Numbers every reachable link and button, then returns how many there are. */
function markFocusables(page: Page) {
  return page.evaluate((selector) => {
    const elements = [
      ...document.querySelectorAll<HTMLElement>(selector),
    ].filter((element) => element.checkVisibility());
    elements.forEach((element, index) => {
      element.dataset.keyboardIndex = String(index);
    });
    return elements.length;
  }, FOCUSABLE);
}

/** Which element has focus and whether it shows an outline or a ring. */
function focusedElement(page: Page) {
  return page.evaluate(() => {
    const element = document.activeElement as HTMLElement | null;
    if (!element || element === document.body) return null;
    const style = getComputedStyle(element);
    const outline =
      style.outlineStyle !== "none" && parseFloat(style.outlineWidth) > 0;
    const ring = style.boxShadow !== "none";
    return {
      index: element.dataset.keyboardIndex,
      name: element.textContent?.trim() || element.tagName,
      visibleFocus: outline || ring,
    };
  });
}

async function expectKeyboardReachesEverything(page: Page) {
  const total = await markFocusables(page);
  expect(total).toBeGreaterThan(0);
  const reached = new Set<string>();
  for (let press = 0; press < total + 5; press++) {
    await page.keyboard.press("Tab");
    const focused = await focusedElement(page);
    if (!focused) continue;
    expect(focused.visibleFocus, `focus ring on "${focused.name}"`).toBe(true);
    if (focused.index !== undefined) reached.add(focused.index);
  }
  expect(reached.size).toBe(total);
}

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
