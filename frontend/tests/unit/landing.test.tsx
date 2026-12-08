import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, test } from "vitest";
import HomePage from "@/app/page";
import { REPOSITORY_URL } from "@/components/landing/site-footer";

describe("landing page", () => {
  beforeEach(() => {
    render(<HomePage />);
  });

  test("has one h1 and the sections in SPEC order", () => {
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    const sectionTitles = screen
      .getAllByRole("heading", { level: 2 })
      .map((heading) => heading.textContent);
    expect(sectionTitles).toEqual([
      "How it works",
      "Atlas, the planning assistant",
      "Scope",
      "Demo walkthrough",
      "Data and trust",
    ]);
  });

  test("How it works lists the four steps in order", () => {
    const section = screen.getByRole("region", { name: "How it works" });
    const steps = within(section)
      .getAllByRole("listitem")
      .map((item) => item.firstChild?.textContent);
    expect(steps).toEqual(["Discover", "Proposal", "Adjust", "Evaluate"]);
    const evaluate = within(section).getAllByRole("listitem")[3];
    expect(within(evaluate).getByText("Estimated")).toBeInTheDocument();
  });

  test("Start planning links to the dashboard", () => {
    expect(
      screen.getByRole("link", { name: "Start planning" }),
    ).toHaveAttribute("href", "/dashboard");
  });

  test("labels the hypothetical budget and the illustrative preview", () => {
    const question = screen.getByText(/invest \$2 million/).closest("figure")!;
    expect(within(question).getByText("Hypothetical")).toBeInTheDocument();

    const preview = screen.getByRole("complementary", {
      name: "Illustrative allocation preview",
    });
    expect(within(preview).getByText("Illustrative")).toBeInTheDocument();
    expect(within(preview).getByText("Hypothetical")).toBeInTheDocument();
    for (const status of ["Funded", "Conditional", "Deferred"]) {
      expect(within(preview).getByText(status)).toBeInTheDocument();
    }
  });

  test("marks the broadband source as modeled", () => {
    const broadband = screen.getByText("Broadband coverage").closest("li")!;
    expect(within(broadband).getByText("Modeled")).toBeInTheDocument();
  });

  test("footer shows the license and repository link", () => {
    const footer = screen.getByRole("contentinfo");
    expect(within(footer).getByText(/Apache 2\.0/)).toBeInTheDocument();
    expect(
      within(footer).getByRole("link", { name: "Source on GitHub" }),
    ).toHaveAttribute("href", REPOSITORY_URL);
  });
});
