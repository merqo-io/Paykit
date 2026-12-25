import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { readBookingPayPaths } from "./booking-pay-link";
import { derivePayToken } from "./pay-token";

function client(result: { data: unknown; error: unknown }) {
  const query = {
    select: () => query,
    eq: () => query,
    in: async () => result,
  };
  const from = vi.fn(() => query);
  return { from, supabase: { from } as never };
}

beforeEach(() => {
  vi.stubEnv("PAY_TOKEN_SECRET", "test-secret");
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("readBookingPayPaths", () => {
  it("rebuilds the link only where the stored hash opens with it", async () => {
    const { token, hash } = derivePayToken("tx-new");
    const db = client({
      data: [
        { id: "tx-new", pay_token_hash: hash },
        { id: "tx-old", pay_token_hash: null },
        { id: "tx-rotated", pay_token_hash: "f".repeat(64) },
      ],
      error: null,
    });
    await expect(
      readBookingPayPaths(db.supabase, "v1", [
        "tx-new",
        "tx-old",
        "tx-rotated",
      ]),
    ).resolves.toEqual({
      "tx-new": `/pay/tx-new?k=${token}`,
      "tx-old": null,
      "tx-rotated": null,
    });
  });

  it("reads nothing when there is no payment to check", async () => {
    const db = client({ data: [], error: null });
    await expect(readBookingPayPaths(db.supabase, "v1", [])).resolves.toEqual(
      {},
    );
    expect(db.from).not.toHaveBeenCalled();
  });

  it("offers nothing when the read fails", async () => {
    const db = client({ data: null, error: { message: "down" } });
    await expect(
      readBookingPayPaths(db.supabase, "v1", ["tx"]),
    ).resolves.toEqual({});
  });

  it("offers nothing when the token secret is unset", async () => {
    vi.stubEnv("PAY_TOKEN_SECRET", "");
    const db = client({
      data: [{ id: "tx", pay_token_hash: null }],
      error: null,
    });
    await expect(
      readBookingPayPaths(db.supabase, "v1", ["tx"]),
    ).resolves.toEqual({});
  });
});
