import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const {
  sessionMock,
  bookingMock,
  serviceMock,
  updateMock,
  eqMock,
  writtenMock,
  revalidateMock,
} = vi.hoisted(() => ({
  sessionMock: vi.fn(),
  bookingMock: vi.fn(),
  serviceMock: vi.fn(),
  updateMock: vi.fn(),
  eqMock: vi.fn(),
  writtenMock: vi.fn(),
  revalidateMock: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: revalidateMock }));
vi.mock("@/lib/vendor-session", () => ({ getVendorSession: sessionMock }));
vi.mock("@/lib/supabase/server", () => ({ createServiceClient: serviceMock }));

import { createPaymentLinkAction } from "./pay-link-actions";
import { derivePayToken } from "@/lib/pay-token";

const BOOKING_ID = "33333333-3333-4333-8333-333333333333";
const DEPOSIT = "44444444-4444-4444-8444-444444444444";
const BALANCE = "55555555-5555-4555-8555-555555555555";
const OTHER = "66666666-6666-4666-8666-666666666666";

const BOOKING = {
  id: BOOKING_ID,
  status: "deposit_paid",
  deposit_transaction_id: DEPOSIT,
  balance_transaction_id: BALANCE,
};

beforeEach(() => {
  vi.stubEnv("PAY_TOKEN_SECRET", "test-secret");
  vi.spyOn(console, "error").mockImplementation(() => {});
  bookingMock.mockReset().mockResolvedValue({ data: BOOKING, error: null });
  sessionMock.mockReset().mockResolvedValue({
    supabase: {
      from: () => ({
        select: () => ({ eq: () => ({ maybeSingle: bookingMock }) }),
      }),
    },
    user: { id: "v1" },
  });
  writtenMock
    .mockReset()
    .mockResolvedValue({ data: [{ id: DEPOSIT }], error: null });
  eqMock.mockReset();
  updateMock.mockReset();
  revalidateMock.mockReset();
  const query = {
    update: (values: unknown) => {
      updateMock(values);
      return query;
    },
    eq: (...args: unknown[]) => {
      eqMock(...args);
      return query;
    },
    select: writtenMock,
  };
  serviceMock.mockReset().mockResolvedValue({ from: () => query });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("createPaymentLinkAction", () => {
  it.each([
    [DEPOSIT, "Booking deposit"],
    [BALANCE, "Booking balance"],
  ])(
    "writes only the pay page columns of this vendor's pending payment",
    async (id, title) => {
      await expect(createPaymentLinkAction(BOOKING_ID, id)).resolves.toEqual({
        status: "ok",
      });
      expect(updateMock).toHaveBeenCalledWith({
        pay_token_hash: derivePayToken(id).hash,
        return_url: null,
        pay_title: title,
      });
      expect(eqMock.mock.calls).toEqual([
        ["id", id],
        ["vendor_id", "v1"],
        ["status", "pending"],
      ]);
      expect(revalidateMock).toHaveBeenCalledWith(
        `/dashboard/bookings/${BOOKING_ID}`,
      );
    },
  );

  it("refuses ids that are not uuids before reading anything", async () => {
    const res = await createPaymentLinkAction("b1", DEPOSIT);
    expect(res.status).toBe("error");
    expect(sessionMock).not.toHaveBeenCalled();
  });

  it.each([
    ["another vendor's booking", { data: null, error: null }, DEPOSIT],
    ["a failed booking read", { data: null, error: {} }, DEPOSIT],
    [
      "a cancelled booking",
      { data: { ...BOOKING, status: "cancelled" }, error: null },
      DEPOSIT,
    ],
    ["another booking's payment", { data: BOOKING, error: null }, OTHER],
  ])("refuses %s without writing", async (_name, read, id) => {
    bookingMock.mockResolvedValue(read);
    const res = await createPaymentLinkAction(BOOKING_ID, id);
    expect(res.status).toBe("error");
    expect(updateMock).not.toHaveBeenCalled();
  });

  it("refuses a payment that is no longer pending", async () => {
    writtenMock.mockResolvedValue({ data: [], error: null });
    await expect(createPaymentLinkAction(BOOKING_ID, DEPOSIT)).resolves.toEqual(
      {
        status: "error",
        message: "This payment is no longer waiting to be paid.",
      },
    );
  });

  it("reports a failed write", async () => {
    writtenMock.mockResolvedValue({ data: null, error: { message: "down" } });
    const res = await createPaymentLinkAction(BOOKING_ID, DEPOSIT);
    expect(res.status).toBe("error");
  });
});
