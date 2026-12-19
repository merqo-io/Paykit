import { describe, expect, it } from "vitest";
import { buildPayNowPayload } from "@/lib/payments/paynow";
import { payNowProxyType } from "@/lib/payments/tlv";

const base = {
  amountCents: 1250,
  payeeName: "Kopi Cart",
  reference: "A1",
  expiry: "20260426",
};

describe("payNowProxyType", () => {
  it("reads a mobile proxy", () => {
    expect(
      payNowProxyType(buildPayNowPayload({ ...base, mobile: "+6591234567" })),
    ).toBe("mobile");
  });

  it("reads a UEN proxy", () => {
    expect(
      payNowProxyType(buildPayNowPayload({ ...base, uen: "201912345A" })),
    ).toBe("uen");
  });

  it("returns null for malformed or non-PayNow text", () => {
    expect(payNowProxyType("not a payload")).toBeNull();
    expect(payNowProxyType("")).toBeNull();
    expect(payNowProxyType("00020101PAYLOAD")).toBeNull();
  });
});
