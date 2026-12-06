// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

const { sessionMock, redirectMock } = vi.hoisted(() => ({
  sessionMock: vi.fn(),
  redirectMock: vi.fn(),
}));
vi.mock("@/lib/vendor-session", () => ({ getVendorSession: sessionMock }));
vi.mock("next/navigation", () => ({ redirect: redirectMock }));

import ConfirmLookupPage from "./page";

const TX_ID = "11111111-1111-4111-8111-111111111111";

function supabase(data: unknown) {
  const eqs: [string, unknown][] = [];
  const chain = {
    select: () => chain,
    eq: (c: string, v: unknown) => {
      eqs.push([c, v]);
      return chain;
    },
    maybeSingle: async () => ({ data, error: null }),
  };
  return { client: { from: () => chain }, eqs };
}

const run = async (sp: Record<string, string>) =>
  render(await ConfirmLookupPage({ searchParams: Promise.resolve(sp) }));

beforeEach(() => {
  redirectMock.mockReset();
});

describe("ConfirmLookupPage", () => {
  it("resolves kit + order_ref to the vendor's own transaction", async () => {
    const { client, eqs } = supabase({ id: TX_ID });
    sessionMock.mockResolvedValue({ supabase: client, user: { id: "v1" } });
    await run({ kit: "qkit", order_ref: "A-1" });
    expect(redirectMock).toHaveBeenCalledWith(`/dashboard/confirm/${TX_ID}`);
    expect(eqs).toEqual(
      expect.arrayContaining([
        ["vendor_id", "v1"],
        ["kit_slug", "qkit"],
        ["order_ref", "A-1"],
      ]),
    );
  });

  it("keeps a valid return_to and drops an invalid one", async () => {
    const { client } = supabase({ id: TX_ID });
    sessionMock.mockResolvedValue({ supabase: client, user: { id: "v1" } });
    await run({
      kit: "qkit",
      order_ref: "A-1",
      return_to: "https://qkit.merqo.io/dashboard/orders",
    });
    expect(redirectMock.mock.calls[0][0]).toContain(
      "return_to=https%3A%2F%2Fqkit.merqo.io",
    );
    redirectMock.mockReset();
    await run({
      kit: "qkit",
      order_ref: "A-1",
      return_to: "https://evil.example",
    });
    expect(redirectMock).toHaveBeenCalledWith(`/dashboard/confirm/${TX_ID}`);
  });

  it("says so when nothing matches (another vendor's order)", async () => {
    sessionMock.mockResolvedValue({
      supabase: supabase(null).client,
      user: { id: "v2" },
    });
    await run({ kit: "qkit", order_ref: "A-1" });
    expect(redirectMock).not.toHaveBeenCalled();
    expect(screen.getByText("No payment found for that order.")).toBeTruthy();
  });

  it("shows the form with no query", async () => {
    sessionMock.mockResolvedValue({ supabase: {}, user: { id: "v1" } });
    await run({});
    expect(screen.getByLabelText("Order reference")).toBeTruthy();
  });

  it("does not query for an over-long kit or order reference", async () => {
    const { client, eqs } = supabase({ id: TX_ID });
    sessionMock.mockResolvedValue({ supabase: client, user: { id: "v1" } });
    await run({ kit: "k".repeat(33), order_ref: "A-1" });
    await run({ kit: "qkit", order_ref: "o".repeat(129) });
    expect(eqs).toEqual([]);
    expect(redirectMock).not.toHaveBeenCalled();
    expect(
      screen.getAllByText("No payment found for that order.").length,
    ).toBeGreaterThan(0);
  });
});
