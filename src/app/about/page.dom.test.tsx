// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import AboutPage from "./page";

const { createServerClientMock } = vi.hoisted(() => ({
  createServerClientMock: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createServerClient: createServerClientMock,
}));

vi.mock("@/components/landing/nav", () => ({ Nav: () => <div /> }));
vi.mock("@/components/site-footer", () => ({ SiteFooter: () => <div /> }));

beforeEach(() => {
  createServerClientMock.mockReset().mockResolvedValue({
    auth: { getUser: vi.fn(async () => ({ data: { user: null } })) },
  });
});

describe("AboutPage", () => {
  it("renders the shared origin story and a link back to PayKit", async () => {
    const jsx = await AboutPage();
    render(jsx);

    expect(screen.getByText("Why merqo")).toBeInTheDocument();
    expect(
      screen.getByText(/wedding, in the queue for a coffee cart/),
    ).toBeInTheDocument();
    expect(screen.getByText(/reading this on PayKit/)).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "See how PayKit works" }),
    ).toHaveAttribute("href", "/#how");
  });
});
