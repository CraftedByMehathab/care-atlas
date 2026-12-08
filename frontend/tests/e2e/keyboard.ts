import { expect, type Page } from "@playwright/test";

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])';

/** Numbers every reachable link and button, then returns how many there are. */
function markFocusables(page: Page) {
  return page.evaluate((selector) => {
    const elements = [
      ...document.querySelectorAll<HTMLElement>(selector),
    ].filter(
      // Disabled controls are correctly skipped by Tab, even with a tabindex.
      (element) => element.checkVisibility() && !element.matches(":disabled"),
    );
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

/** Tabs through the page: every link and control is reached and shows a focus indicator. */
export async function expectKeyboardReachesEverything(page: Page) {
  const total = await markFocusables(page);
  expect(total).toBeGreaterThan(0);
  const reached = new Set<string>();
  // Scrollable regions are tab stops too, so allow extra presses and stop
  // once every link and control has been reached.
  for (let press = 0; press < total * 2 + 5 && reached.size < total; press++) {
    await page.keyboard.press("Tab");
    const focused = await focusedElement(page);
    if (!focused) continue;
    expect(focused.visibleFocus, `focus ring on "${focused.name}"`).toBe(true);
    if (focused.index !== undefined) reached.add(focused.index);
  }
  const missed = await page.evaluate(
    (seen) =>
      [...document.querySelectorAll<HTMLElement>("[data-keyboard-index]")]
        .filter((element) => !seen.includes(element.dataset.keyboardIndex!))
        .map((element) => element.outerHTML.slice(0, 160)),
    [...reached],
  );
  expect(missed, "controls the keyboard never reached").toEqual([]);
}
