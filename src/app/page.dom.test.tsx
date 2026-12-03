// @vitest-environment jsdom
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import HomePage from "./page";

const { createServerClientMock } = vi.hoisted(() => ({
  createServerClientMock: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createServerClient: createServerClientMock,
}));

const WAITLIST = "https://merqo.io/waitlist?kit=paykit";
const PRICING_LINE =
  "Free during the pilot. If we start charging, you'll get at least 30 days' notice first.";

beforeEach(() => {
  createServerClientMock.mockReset().mockResolvedValue({
    auth: { getUser: vi.fn(async () => ({ data: { user: null } })) },
  });
});

async function renderLanding() {
  const { container } = render(await HomePage());
  return container.textContent ?? "";
}

describe("HomePage copy guardrails", () => {
  it("shows the Early access badge once and never claims a pilot or build status", async () => {
    const text = await renderLanding();
    expect(screen.getAllByText("Early access")).toHaveLength(1);
    expect(text).not.toMatch(/in build|not yet tried/i);
    expect(text).not.toMatch(/in pilot/i);
  });

  it("leads with one vendor-worded h1, the sample pay card and the family footer", async () => {
    await renderLanding();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Get paid by PayNow. Know who has paid.",
      }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Sample PayKit pay page")).toBeInTheDocument();
    expect(screen.getByRole("contentinfo")).toBeInTheDocument();
  });

  it("drops the decorative stats and cliche copy", async () => {
    const text = await renderLanding();
    expect(text).not.toMatch(/funds held|ways to get paid|payment steps/i);
    expect(text).not.toMatch(/seamless|effortless|powerful|all-in-one/i);
  });

  it("states pricing with the exact pilot line and no prices", async () => {
    const text = await renderLanding();
    expect(text).toContain(PRICING_LINE);
    expect(text).not.toMatch(/\/mo\b|per month|S\$\d+(\.\d+)?\s*(\/|per)/i);
    expect(text).not.toMatch(/\b(pro|tiers?)\b/i);
  });

  it("uses no em dashes and no banned words", async () => {
    const text = await renderLanding();
    expect(text).not.toContain("—");
    expect(text).not.toMatch(
      /\b(live|now|available today|proven|tiers?|shopkit|reachkit)\b/i,
    );
    expect(text).not.toMatch(/\bPaykit\b/);
  });

  it("points every signup CTA at the waitlist", async () => {
    await renderLanding();
    const ctas = screen.getAllByRole("link", { name: /join the waitlist/i });
    expect(ctas.length).toBeGreaterThanOrEqual(3);
    for (const a of ctas) expect(a).toHaveAttribute("href", WAITLIST);
    expect(screen.queryByText(/get started/i)).not.toBeInTheDocument();
    expect(document.querySelector('a[href*="mode=signup"]')).toBeNull();
  });
});
