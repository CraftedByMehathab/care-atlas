import { render, screen, within } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import HomePage from "@/app/page";
import { AccountLink } from "@/components/account-link";
import { SiteHeader } from "@/components/site-header";
import { LANDING_SECTIONS } from "@/lib/landing-sections";

function renderHeader(user: Parameters<typeof AccountLink>[0]["user"] = null) {
  render(<SiteHeader account={<AccountLink user={user} />} />);
  return screen.getByRole("banner");
}

describe("site header", () => {
  test("the wordmark links home and is not a heading", () => {
    const header = renderHeader();
    expect(
      within(header).getByRole("link", { name: "CareAtlas" }),
    ).toHaveAttribute("href", "/");
    expect(within(header).queryByRole("heading")).toBeNull();
  });

  test("the skip link targets main", () => {
    renderHeader();
    expect(
      screen.getByRole("link", { name: "Skip to main content" }),
    ).toHaveAttribute("href", "#main");
  });

  test("section links follow the landing sections in order", () => {
    renderHeader();
    const nav = screen.getByRole("navigation", { name: "Sections" });
    const hrefs = within(nav)
      .getAllByRole("link")
      .map((link) => link.getAttribute("href"));
    expect(hrefs).toEqual(LANDING_SECTIONS.map(({ id }) => `/#${id}`));
  });

  test("every section link points to a section on the home page", () => {
    const { container } = render(<HomePage />);
    for (const { id } of LANDING_SECTIONS) {
      expect(container.querySelector(`section#${id}`)).not.toBeNull();
    }
  });
});

describe("account link", () => {
  test("signed out, shows Sign in", () => {
    renderHeader(null);
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute(
      "href",
      "/signin",
    );
  });

  test("signed in, shows the name linking to the dashboard", () => {
    renderHeader({ name: "Test Planner", email: "planner@example.test" });
    expect(screen.getByRole("link", { name: "Test Planner" })).toHaveAttribute(
      "href",
      "/dashboard",
    );
  });

  test("falls back to the email when the name is empty", () => {
    renderHeader({ name: "", email: "planner@example.test" });
    expect(
      screen.getByRole("link", { name: "planner@example.test" }),
    ).toBeInTheDocument();
  });
});
