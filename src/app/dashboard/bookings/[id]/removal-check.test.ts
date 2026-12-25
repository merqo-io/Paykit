import { describe, it, expect, vi } from "vitest";
import type { Booking } from "@/lib/types";
import { readRemovalCheck } from "./removal-check";

const BOOKING = {
  id: "b1",
  status: "fully_paid",
  customer_details_removed_at: null,
} as Booking;
const client = (rpc: unknown) =>
  ({ rpc }) as unknown as Parameters<typeof readRemovalCheck>[0];

describe("readRemovalCheck", () => {
  it("returns the database's answer for a finished booking", async () => {
    const row = { claimed: false, unrefunded: true, refund_reason: false };
    const rpc = vi.fn().mockResolvedValue({ data: [row], error: null });
    expect(await readRemovalCheck(client(rpc), BOOKING)).toEqual(row);
    expect(rpc).toHaveBeenCalledWith("booking_removal_check", {
      p_booking_id: "b1",
    });
  });

  it.each([
    { status: "deposit_paid" as const },
    { customer_details_removed_at: "2026-09-01T02:00:00Z" },
  ])("asks nothing when there is nothing to remove: %o", async (change) => {
    const rpc = vi.fn();
    expect(
      await readRemovalCheck(client(rpc), { ...BOOKING, ...change }),
    ).toBeNull();
    expect(rpc).not.toHaveBeenCalled();
  });

  it("returns null when the read fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const rpc = vi.fn().mockResolvedValue({ data: null, error: { code: "X" } });
    expect(await readRemovalCheck(client(rpc), BOOKING)).toBeNull();
  });
});
