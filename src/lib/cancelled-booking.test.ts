import { describe, expect, it, vi } from "vitest";
import {
  paymentLabelStatus,
  readCancelledPaymentIds,
} from "./cancelled-booking";
import type { Transaction } from "@/lib/types";

const BOOKING = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";

function tx(over: Partial<Transaction>): Transaction {
  return {
    id: "t1",
    vendor_id: "v1",
    kit_slug: "paykit",
    order_ref: `booking:${BOOKING}:deposit`,
    amount_cents: 1000,
    status: "pending",
    qr_payload: "",
    checkout_kind: "qr",
    checkout_label: null,
    claimed_at: null,
    confirmed_at: null,
    created_at: "2026-08-20T00:00:00Z",
    ...over,
  };
}

function client(result: { data: unknown; error: unknown }) {
  const inMock = vi.fn().mockResolvedValue(result);
  const eq = vi.fn(() => ({ in: inMock }));
  const from = vi.fn(() => ({ select: () => ({ eq }) }));
  return { supabase: { from } as never, from, eq, inMock };
}

describe("paymentLabelStatus", () => {
  it("turns only a pending payment of a cancelled booking into cancelled", () => {
    expect(paymentLabelStatus("pending", true)).toBe("cancelled");
    expect(paymentLabelStatus("pending", false)).toBe("pending");
    expect(paymentLabelStatus("claimed", true)).toBe("claimed");
    expect(paymentLabelStatus("confirmed", true)).toBe("confirmed");
  });
});

describe("readCancelledPaymentIds", () => {
  it("looks both payments of all bookings up in one query", async () => {
    const db = client({ data: [{ id: BOOKING }], error: null });
    const ids = await readCancelledPaymentIds(db.supabase, [
      tx({ id: "dep" }),
      tx({ id: "bal", order_ref: `booking:${BOOKING}:balance` }),
      tx({ id: "live", order_ref: `booking:${OTHER}:deposit` }),
    ]);
    expect(ids).toEqual(["dep", "bal"]);
    expect(db.from).toHaveBeenCalledTimes(1);
    expect(db.from).toHaveBeenCalledWith("bookings");
    expect(db.eq).toHaveBeenCalledWith("status", "cancelled");
    expect(db.inMock).toHaveBeenCalledWith("id", [BOOKING, OTHER]);
  });

  it("skips paid, other-kit and non-booking payments without a query", async () => {
    const db = client({ data: [{ id: BOOKING }], error: null });
    const ids = await readCancelledPaymentIds(db.supabase, [
      tx({ status: "claimed" }),
      tx({ status: "confirmed" }),
      tx({ kit_slug: "qkit" }),
      tx({ order_ref: "ORD-1" }),
      tx({ order_ref: `booking:${BOOKING}:extra` }),
    ]);
    expect(ids).toEqual([]);
    expect(db.from).not.toHaveBeenCalled();
  });

  it("reports nothing as cancelled when the lookup fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const db = client({ data: null, error: { message: "boom" } });
    expect(await readCancelledPaymentIds(db.supabase, [tx({})])).toEqual([]);
  });
});
