// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { PageShell } from "./page-shell";

describe("PageShell", () => {
  it("renders one h1 with the title and the description", () => {
    render(
      <PageShell title="Payments" description="Every payment, newest first.">
        <p>body</p>
      </PageShell>,
    );
    expect(
      screen.getByRole("heading", { level: 1, name: "Payments" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Every payment, newest first."),
    ).toBeInTheDocument();
    expect(screen.getByText("body")).toBeInTheDocument();
  });

  it("uses PageContainer's full width by default and its form width for forms", () => {
    const { container, rerender } = render(<PageShell title="A">x</PageShell>);
    expect(container.firstElementChild).toHaveClass("w-full");
    expect(container.firstElementChild).not.toHaveClass("max-w-5xl");
    rerender(
      <PageShell title="A" width="form">
        x
      </PageShell>,
    );
    expect(container.firstElementChild).toHaveClass("max-w-lg", "md:max-w-4xl");
  });

  it("renders the action once, anchored above the tab bar below lg and static in the title row from lg", () => {
    render(
      <PageShell title="Bookings" action={<button>New booking</button>}>
        x
      </PageShell>,
    );
    expect(screen.getAllByRole("button", { name: "New booking" })).toHaveLength(
      1,
    );
    const action = screen.getByTestId("page-shell-action");
    expect(action).toHaveClass("fixed", "lg:static");
    expect(action.style.bottom).toContain("3.5rem");
  });

  it("renders no action element without an action, and shows sub-tabs", () => {
    render(
      <PageShell title="Reports" tabs={<nav aria-label="Report tabs" />}>
        x
      </PageShell>,
    );
    expect(screen.queryByTestId("page-shell-action")).not.toBeInTheDocument();
    expect(
      screen.getByRole("navigation", { name: "Report tabs" }),
    ).toBeInTheDocument();
  });
});
