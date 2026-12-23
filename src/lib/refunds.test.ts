import { beforeEach, describe, expect, it, vi } from "vitest";

const { rangeMock, eqMock, selectMock, fromMock } = vi.hoisted(() => ({
  rangeMock: vi.fn(),
  eqMock: vi.fn(),
  selectMock: vi.fn(),
  fromMock: vi.fn(),
}));
vi.mock("@/lib/supabase/server", () => ({
  createServerClient: async () => ({ from: fromMock }),
}));
import { listRefundedCents } from "./refunds";

const refund = (transaction_id: string, refunded_amount_cents: number) => ({
  transaction_id,
  refunded_amount_cents,
});

beforeEach(() => {
  rangeMock.mockReset().mockResolvedValue({ data: [], error: null });
  eqMock.mockReset().mockReturnValue({ order: () => ({ range: rangeMock }) });
  selectMock.mockReset().mockReturnValue({ eq: eqMock });
  fromMock.mockReset().mockReturnValue({ select: selectMock });
});

describe("listRefundedCents", () => {
  it("sums several refunds per payment across pages, for this vendor only", async () => {
    rangeMock
      .mockResolvedValueOnce({
        data: [refund("a", 100), refund("b", 50)],
        error: null,
      })
      .mockResolvedValueOnce({ data: [refund("a", 25)], error: null });
    expect(await listRefundedCents("v1")).toEqual(
      new Map([
        ["a", 125],
        ["b", 50],
      ]),
    );
    expect(fromMock).toHaveBeenCalledWith("refunds");
    expect(selectMock).toHaveBeenCalledWith(
      expect.stringContaining("transactions!inner(vendor_id)"),
    );
    expect(eqMock).toHaveBeenCalledWith("transactions.vendor_id", "v1");
    expect(rangeMock.mock.calls).toEqual([
      [0, 999],
      [2, 1001],
      [3, 1002],
    ]);
  });

  it("throws rather than returning partial refunds", async () => {
    rangeMock
      .mockResolvedValueOnce({ data: [refund("a", 100)], error: null })
      .mockResolvedValueOnce({ data: null, error: { message: "offline" } });
    await expect(listRefundedCents("v1")).rejects.toThrow("complete query");
  });
});
