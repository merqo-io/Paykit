// @vitest-environment jsdom
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Nav } from "./nav";

vi.mock("@/app/actions/auth", () => ({ signOutAction: vi.fn() }));
vi.mock("@/app/actions/landing-account", () => ({
  submitLandingSupport: vi.fn(),
  submitLandingFeedback: vi.fn(),
}));

describe("Nav", () => {
  it("links to the FAQ page on every screen size", () => {
    render(<Nav />);
    expect(screen.getByRole("link", { name: "FAQ" })).toHaveAttribute(
      "href",
      "/faq",
    );
  });

  it("shows Sign in / Join the waitlist, not a Dashboard link, when signed out", () => {
    render(<Nav />);
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute(
      "href",
      "/login",
    );
    expect(
      screen.getByRole("link", { name: "Join the waitlist" }),
    ).toHaveAttribute("href", "https://merqo.io/waitlist?kit=paykit");
    expect(
      screen.queryByRole("link", { name: "Dashboard" }),
    ).not.toBeInTheDocument();
  });

  it("shows a Dashboard link, not Sign in / Join the waitlist, when authed", () => {
    render(<Nav user={{ name: "Ana's Stall" }} />);
    expect(screen.getByRole("link", { name: "Dashboard" })).toHaveAttribute(
      "href",
      "/dashboard",
    );
    expect(
      screen.queryByRole("link", { name: "Sign in" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Join the waitlist" }),
    ).not.toBeInTheDocument();
  });

  it("links to the About page", () => {
    render(<Nav />);
    expect(screen.getByRole("link", { name: "About" })).toHaveAttribute(
      "href",
      "/about",
    );
  });

  it("updates account links when the signed-in state changes", () => {
    const { rerender } = render(<Nav user={null} />);
    expect(screen.getByRole("link", { name: "Sign in" })).toBeInTheDocument();
    rerender(<Nav user={{ name: "Ana's Stall" }} />);
    expect(screen.getByRole("link", { name: "Dashboard" })).toHaveAttribute(
      "href",
      "/dashboard",
    );
    expect(
      screen.queryByRole("link", { name: "Sign in" }),
    ).not.toBeInTheDocument();
  });
});

describe("Nav account menu", () => {
  it("opens an account menu with Sign out by touch when authed", async () => {
    const user = userEvent.setup();
    render(<Nav user={{ name: "Ana's Stall" }} />);
    const trigger = screen.getByRole("button", { name: /account|ana/i });
    await user.pointer({ keys: "[TouchA]", target: trigger });
    expect(
      await screen.findByRole("menuitem", { name: /sign out/i }),
    ).toBeInTheDocument();
  });

  it("has no account menu when signed out", () => {
    render(<Nav />);
    expect(screen.queryByRole("button", { name: /account/i })).toBeNull();
  });

  it("keeps the 44px touch height on the signed-out buttons at every width", async () => {
    const user = userEvent.setup();
    render(<Nav />);
    for (const name of ["Sign in", "Join the waitlist"]) {
      const link = screen.getByRole("link", { name });
      expect(link).toHaveClass("pointer-coarse:h-11");
      expect(link.className).not.toMatch(/(^|\s)sm:h-8/);
      await user.pointer({ keys: "[TouchA]", target: link });
    }
  });
});

describe("Nav focus ring", () => {
  it("draws the wordmark ring full strength at 2px", () => {
    render(<Nav />);
    const link = screen.getByRole("link", { name: /PayKit home/ });
    expect(link).toHaveClass("focus-visible:ring-2", "focus-visible:ring-ring");
    expect(link.className).not.toMatch(/ring-\[3px\]|ring-ring\/50/);
  });
});
