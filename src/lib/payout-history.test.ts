import { describe, expect, it, vi } from "vitest";
import {
  payoutChangedAlertText,
  readPayoutHistory,
  readRecentPayoutChange,
} from "./payout-history";

/** A query builder whose chain ends in `result`, recording the filters. */
function client(result: { data: unknown; error: unknown }) {
  const gte = vi.fn(() => query);
  const query = {
    select: () => query,
    eq: () => query,
    not: () => query,
    gte,
    order: () => query,
    limit: async () => result,
  };
  return {
    gte,
    supabase: { from: () => query } as unknown as Parameters<
      typeof readPayoutHistory
    >[0],
  };
}

describe("payout history reads", () => {
  it("reports a failed read as unknown, not as no changes", async () => {
    const { supabase } = client({ data: null, error: { message: "boom" } });
    await expect(readPayoutHistory(supabase, "v1")).resolves.toEqual({
      ok: false,
    });
    await expect(readRecentPayoutChange(supabase, "v1")).resolves.toEqual({
      ok: false,
    });
  });

  it("looks back 7 days for the Home notice", async () => {
    const { supabase, gte } = client({ data: [], error: null });
    await expect(
      readRecentPayoutChange(supabase, "v1", new Date("2026-12-24T00:00:00Z")),
    ).resolves.toEqual({ ok: true, value: null });
    expect(gte).toHaveBeenCalledWith("changed_at", "2026-12-17T00:00:00.000Z");
  });
});

describe("payoutChangedAlertText", () => {
  const row = { kind: "pointer" as const, uen: null, mobile: null, url: null };

  it.each([
    [{ ...row, url: "https://pay.example.com/x" }, "a payment link"],
    [row, "a QR image"],
    [
      { ...row, kind: "paynow" as const, mobile: "+6591234567" },
      "PayNow ending 4567",
    ],
  ])("names the method and carries no link", (input, method) => {
    const text = payoutChangedAlertText(input);
    expect(text).toContain(`changed to ${method}.`);
    expect(text).not.toMatch(/https?:|example|\+65/);
  });
});
