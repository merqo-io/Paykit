import { describe, expect, it } from "vitest";
import {
  FALLBACK_PAYEE_NAME,
  buildPayNowPayload,
  crc16,
  payNowExpiryDate,
  sanitizePayeeName,
} from "./paynow";

describe("crc16 (CRC-16/CCITT-FALSE)", () => {
  it("matches the known check value for '123456789'", () => {
    // CRC-16/CCITT-FALSE check value is 0x29B1.
    expect(crc16("123456789")).toBe(0x29b1);
  });
});

describe("buildPayNowPayload", () => {
  it("emits a UEN payload that ends with a 4-hex CRC and contains SG.PAYNOW", () => {
    const s = buildPayNowPayload({
      uen: "53312345A",
      payeeName: "Kopitiam Cart",
      amountCents: 450,
      reference: "12",
    });
    expect(s).toContain("SG.PAYNOW");
    expect(s).toContain("53312345A");
    // Amount field 54 = "4.50".
    expect(s).toContain("54044.50");
    // Ends with CRC tag 6304 + 4 hex chars.
    expect(s).toMatch(/6304[0-9A-F]{4}$/);
  });

  it("uses proxy type 0 for mobile, 2 for UEN", () => {
    expect(
      buildPayNowPayload({
        mobile: "+6591234567",
        payeeName: "x",
        amountCents: 100,
        reference: "1",
      }),
    ).toContain("SG.PAYNOW0101" + "0");
    expect(
      buildPayNowPayload({
        uen: "53312345A",
        payeeName: "x",
        amountCents: 100,
        reference: "1",
      }),
    ).toContain("SG.PAYNOW0101" + "2");
  });

  it("declares EMVCo lengths in UTF-8 bytes for a non-ASCII payee", () => {
    const s = buildPayNowPayload({
      uen: "53312345A",
      payeeName: "珍珠",
      amountCents: 100,
      reference: "1",
      rawName: true,
    });
    expect(s).toContain("5906珍珠");
  });

  it("round-trips its own CRC (recomputing over the body matches the suffix)", () => {
    const s = buildPayNowPayload({
      uen: "53312345A",
      payeeName: "x",
      amountCents: 100,
      reference: "1",
    });
    const body = s.slice(0, -4);
    const expected = crc16(body).toString(16).toUpperCase().padStart(4, "0");
    expect(s.slice(-4)).toBe(expected);
  });
});

const crcOk = (s: string) =>
  s.slice(-4) ===
  crc16(s.slice(0, -4)).toString(16).toUpperCase().padStart(4, "0");

describe("expiry sub-tag", () => {
  it("adds 26/04 after 03 and keeps a valid CRC and 26 length", () => {
    const s = buildPayNowPayload({
      uen: "53312345A",
      payeeName: "Vendor",
      amountCents: 450,
      reference: "1",
      expiry: "20261219",
    });
    expect(s).toContain("26480009SG.PAYNOW");
    expect(s).toContain("03010" + "040820261219");
    expect(crcOk(s)).toBe(true);
  });

  it("omits 26/04 when no expiry is given", () => {
    const s = buildPayNowPayload({
      uen: "53312345A",
      payeeName: "Vendor",
      amountCents: 450,
      reference: "1",
    });
    expect(s).not.toContain("0408");
  });

  it("uses the SGT date across the UTC midnight boundary", () => {
    expect(payNowExpiryDate(new Date("2026-12-18T10:00:00Z"))).toBe("20261219");
    expect(payNowExpiryDate(new Date("2026-12-18T16:30:00Z"))).toBe("20261220");
  });

  it("is never earlier than the checkout expiry", () => {
    const now = new Date("2026-12-18T10:00:00Z");
    expect(payNowExpiryDate(now, new Date("2026-12-18T10:30:00Z"))).toBe(
      "20261219",
    );
    expect(payNowExpiryDate(now, new Date("2026-12-25T16:30:00Z"))).toBe(
      "20261226",
    );
  });
});

describe("sanitizePayeeName", () => {
  it.each([
    ["Kopitiam Cart (staging)", "Kopitiam Cart staging"],
    ["Tom's  Noodle & Co.", "Toms Noodle Co"],
    ["  A   B  ", "A B"],
    ["咖啡", FALLBACK_PAYEE_NAME],
    ["", FALLBACK_PAYEE_NAME],
    ["!!!", FALLBACK_PAYEE_NAME],
    ["Abcdefghij Abcdefghij Abcdefghij", "Abcdefghij Abcdefghij Abc"],
    ["Abcdefghij Abcdefghij XYZW", "Abcdefghij Abcdefghij XYZ"],
  ])("%j -> %j", (input, out) => {
    expect(sanitizePayeeName(input)).toBe(out);
  });

  it("is applied to tag 59 with a valid CRC", () => {
    const s = buildPayNowPayload({
      uen: "53312345A",
      payeeName: "Kopitiam Cart (staging)",
      amountCents: 450,
      reference: "1",
    });
    expect(s).toContain("5921Kopitiam Cart staging");
    expect(crcOk(s)).toBe(true);
  });
});
