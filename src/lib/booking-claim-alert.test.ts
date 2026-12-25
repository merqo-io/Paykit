import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const { afterMock, sendMock } = vi.hoisted(() => ({
  afterMock: vi.fn(),
  sendMock: vi.fn(),
}));

vi.mock("next/server", () => ({ after: afterMock }));
vi.mock("@/lib/vendor-alert", () => ({ sendVendorAlert: sendMock }));
vi.mock("@/lib/payment-audit", () => ({ recordPaymentAudit: vi.fn() }));
vi.mock("@/lib/payment-status-callback", () => ({
  schedulePaymentStatusCallback: vi.fn(),
}));

import { scheduleBookingClaimAlert } from "@/lib/booking-claim-alert";
import { claimTransaction } from "@/lib/claim";
import type { Transaction } from "@/lib/types";

const BOOKING_ID = "33333333-3333-3333-8333-333333333333";
const ROW: Transaction = {
  id: "22222222-2222-2222-8222-222222222222",
  vendor_id: "11111111-1111-1111-8111-111111111111",
  kit_slug: "paykit",
  order_ref: `booking:${BOOKING_ID}:deposit`,
  amount_cents: 15000,
  status: "claimed",
  qr_payload: "PAYLOAD",
  claimed_at: "2026-10-13T00:01:00Z",
  confirmed_at: null,
  created_at: "2026-10-13T00:00:00Z",
};

const read = vi.fn();
const eqCalls: Array<[string, unknown]> = [];
const fromMock = vi.fn((_table: string) => {
  const c = {
    select: () => c,
    eq: (col: string, val: unknown) => {
      eqCalls.push([col, val]);
      return c;
    },
    maybeSingle: read,
  };
  return c;
});
type Client = Parameters<typeof scheduleBookingClaimAlert>[0];
const supabase = { from: fromMock } as unknown as Client;

/** Schedules the alert, then runs whatever was handed to `after`. */
async function run(row: Transaction) {
  scheduleBookingClaimAlert(supabase, row);
  for (const [task] of afterMock.mock.calls) await task();
}

beforeEach(() => {
  afterMock.mockReset();
  sendMock.mockReset().mockResolvedValue(undefined);
  fromMock.mockClear();
  eqCalls.length = 0;
  read
    .mockReset()
    .mockResolvedValue({ data: { customer_name: "Mei Tan" }, error: null });
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe("scheduleBookingClaimAlert", () => {
  it.each(["deposit", "balance"])(
    "tells the vendor about a %s, with no link",
    async (kind) => {
      await run({ ...ROW, order_ref: `booking:${BOOKING_ID}:${kind}` });
      expect(sendMock).toHaveBeenCalledExactlyOnceWith(
        ROW.vendor_id,
        `Mei Tan says they paid the ${kind} of S$150.00 for a booking. Check your bank before confirming in PayKit.`,
      );
      expect(fromMock).toHaveBeenCalledWith("bookings");
      expect(eqCalls).toEqual([
        ["id", BOOKING_ID],
        ["vendor_id", ROW.vendor_id],
      ]);
    },
  );

  it("reads nothing until the response has gone out", () => {
    scheduleBookingClaimAlert(supabase, ROW);
    expect(afterMock).toHaveBeenCalledOnce();
    expect(fromMock).not.toHaveBeenCalled();
    expect(sendMock).not.toHaveBeenCalled();
  });

  it.each([
    ["a payment that is not for a booking", { order_ref: "A-001" }],
    ["another kit's payment", { kit_slug: "qkit" }],
  ])("sends nothing for %s", async (_name, patch) => {
    await run({ ...ROW, ...patch });
    expect(afterMock).not.toHaveBeenCalled();
    expect(sendMock).not.toHaveBeenCalled();
  });

  it.each([
    [
      "the read errors",
      () => read.mockResolvedValue({ data: null, error: {} }),
    ],
    [
      "there is no such booking",
      () => read.mockResolvedValue({ data: null, error: null }),
    ],
    ["the read throws", () => read.mockRejectedValue(new Error("offline"))],
  ])("still sends, without a name, when %s", async (_name, arrange) => {
    arrange();
    await run(ROW);
    expect(sendMock).toHaveBeenCalledExactlyOnceWith(
      ROW.vendor_id,
      "A customer says they paid the deposit of S$150.00 for a booking. Check your bank before confirming in PayKit.",
    );
    expect(console.error).toHaveBeenCalledWith(
      "booking claim alert: booking read failed",
      BOOKING_ID,
    );
  });

  it("does not throw when it cannot be scheduled", () => {
    afterMock.mockImplementation(() => {
      throw new Error("outside a request scope");
    });
    expect(() => scheduleBookingClaimAlert(supabase, ROW)).not.toThrow();
  });
});

describe("a claim whose alert fails", () => {
  const claimClient = {
    from: () => ({
      update: () => {
        const c = {
          eq: () => c,
          select: () => ({
            single: async () => ({ data: ROW, error: null }),
          }),
        };
        return c;
      },
    }),
  } as unknown as Client;
  const claim = () =>
    claimTransaction(claimClient, { ...ROW, status: "pending" }, null, {
      kitSlug: "paykit",
    });

  it("is answered the same when it cannot be scheduled", async () => {
    afterMock.mockImplementation(() => {
      throw new Error("outside a request scope");
    });
    expect(await claim()).toEqual({ ok: true, row: ROW });
  });

  it("is answered before the alert is sent", async () => {
    sendMock.mockRejectedValue(new Error("offline"));
    expect(await claim()).toEqual({ ok: true, row: ROW });
    expect(sendMock).not.toHaveBeenCalled();
  });
});
