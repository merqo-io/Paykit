import { describe, it, expect } from "vitest";
import { displayQrPayload } from "./booking-qr";
import { buildPayNowPayload, payNowExpiryDate } from "./payments/paynow";

const args = {
  uen: "201912345A",
  payeeName: "Kopi Cart",
  amountCents: 30000,
  reference: "ref",
};
const STORED = buildPayNowPayload({ ...args, expiry: "20200101" });
const ROW = {
  kit_slug: "paykit",
  order_ref: "booking:33333333-3333-4333-8333-333333333333:deposit",
  qr_payload: STORED,
  amount_cents: 30000,
};

describe("displayQrPayload", () => {
  it("shows a booking payment with a current expiry", () => {
    expect(displayQrPayload(ROW)).toBe(
      buildPayNowPayload({ ...args, expiry: payNowExpiryDate(new Date()) }),
    );
  });

  it.each([
    ["another kit's payment", { kit_slug: "qkit" }],
    ["another paykit reference", { order_ref: "invoice-1" }],
  ])("shows %s as stored", (_name, over) => {
    expect(displayQrPayload({ ...ROW, ...over })).toBe(STORED);
  });
});
