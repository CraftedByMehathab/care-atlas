import { render } from "@testing-library/react";
import { expect, test } from "vitest";
import HomePage from "@/app/page";
import { AccountLink } from "@/components/account-link";
import { SiteHeader } from "@/components/site-header";

// SPEC criteria 6 and 7: no causal or promotional claims, and no figures
// beyond the scope facts, the hypothetical budgets and the license version.
const BANNED = [
  /\bcauses\b/i,
  /\bproves?\b/i,
  /\bguarantee/i,
  /\bwill improve\b/i,
  /!/,
];
const ALLOWED_NUMBERS = new Set(["65", "2", "1.4", "2.0"]);

function pageText() {
  const { container } = render(
    <>
      <SiteHeader account={<AccountLink user={null} />} />
      <HomePage />
    </>,
  );
  return container.textContent ?? "";
}

test("makes no causal or promotional claims", () => {
  const text = pageText();
  for (const pattern of BANNED) expect(text).not.toMatch(pattern);
});

test("shows only scope facts and hypothetical budgets as numbers", () => {
  const numbers = pageText().match(/\d+(?:\.\d+)?/g) ?? [];
  expect(numbers.filter((n) => !ALLOWED_NUMBERS.has(n))).toEqual([]);
});
