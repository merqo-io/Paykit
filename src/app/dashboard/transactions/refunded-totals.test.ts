import { describe, it, expect, vi } from "vitest";
import {
  readRefundedCents,
  refundedCentsByTransaction,
} from "./refunded-totals";

function clientReturning(result: { data: unknown; error: unknown }) {
  const inFn = vi.fn().mockResolvedValue(result);
  const select = vi.fn().mockReturnValue({ in: inFn });
  const from = vi.fn().mockReturnValue({ select });
  return { client: { from } as never, from };
}

describe("refundedCentsByTransaction", () => {
  it("sums refunds per transaction", async () => {
    const { client } = clientReturning({
      data: [
        { transaction_id: "a", refunded_amount_cents: 100 },
        { transaction_id: "a", refunded_amount_cents: 50 },
        { transaction_id: "b", refunded_amount_cents: 200 },
      ],
      error: null,
    });
    expect(await refundedCentsByTransaction(client, ["a", "b"])).toEqual({
      a: 150,
      b: 200,
    });
  });

  it("skips the query for no ids", async () => {
    const { client, from } = clientReturning({ data: [], error: null });
    expect(await refundedCentsByTransaction(client, [])).toEqual({});
    expect(from).not.toHaveBeenCalled();
  });

  it("tells a read error apart from no refunds", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { client } = clientReturning({ data: null, error: { message: "x" } });
    expect(await readRefundedCents(client, ["a"])).toBeNull();
  });

  it("returns empty on a read error for callers that only need totals", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { client } = clientReturning({ data: null, error: { message: "x" } });
    expect(await refundedCentsByTransaction(client, ["a"])).toEqual({});
  });
});
