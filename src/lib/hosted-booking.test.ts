import { describe, it, expect, vi } from "vitest";
import { readHostedBookingState } from "./hosted-booking";

const BOOKING_ID = "33333333-3333-4333-8333-333333333333";

const ROW = {
  kit_slug: "paykit",
  order_ref: `booking:${BOOKING_ID}:deposit`,
  status: "pending" as const,
  vendor_id: "v1",
};

function client(result: { data: unknown; error: unknown }) {
  const eq = vi.fn();
  const query = {
    select: () => query,
    eq: (...args: unknown[]) => {
      eq(...args);
      return query;
    },
    maybeSingle: async () => result,
  };
  const from = vi.fn(() => query);
  return { from, eq, supabase: { from } as never };
}

describe("readHostedBookingState", () => {
  it.each(["deposit", "balance"])(
    "is cancelled for an unpaid %s of a cancelled booking",
    async (part) => {
      const db = client({ data: { status: "cancelled" }, error: null });
      await expect(
        readHostedBookingState(db.supabase, {
          ...ROW,
          order_ref: `booking:${BOOKING_ID}:${part}`,
        }),
      ).resolves.toBe("cancelled");
      expect(db.from).toHaveBeenCalledWith("bookings");
      expect(db.eq).toHaveBeenCalledWith("id", BOOKING_ID);
      expect(db.eq).toHaveBeenCalledWith("vendor_id", "v1");
    },
  );

  it("is payable while the booking is live", async () => {
    const db = client({ data: { status: "deposit_paid" }, error: null });
    await expect(readHostedBookingState(db.supabase, ROW)).resolves.toBe(
      "payable",
    );
  });

  it.each([
    ["the read fails", { data: null, error: { message: "down" } }],
    ["no booking is found", { data: null, error: null }],
  ])("is unavailable when %s", async (_name, result) => {
    vi.spyOn(console, "error").mockImplementationOnce(() => {});
    const db = client(result);
    await expect(readHostedBookingState(db.supabase, ROW)).resolves.toBe(
      "unavailable",
    );
  });

  it.each([
    ["another kit's payment", { kit_slug: "qkit" }],
    ["another paykit reference", { order_ref: "invoice-1" }],
    ["a claimed payment", { status: "claimed" as const }],
    ["a confirmed payment", { status: "confirmed" as const }],
  ])("reads nothing for %s", async (_name, over) => {
    const db = client({ data: { status: "cancelled" }, error: null });
    await expect(
      readHostedBookingState(db.supabase, { ...ROW, ...over }),
    ).resolves.toBe("payable");
    expect(db.from).not.toHaveBeenCalled();
  });
});
