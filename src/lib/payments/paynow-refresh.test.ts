import { describe, it, expect } from "vitest";
import { checkoutKind, samePayNowIgnoringReference } from "@/lib/checkout-kind";
import { buildPayNowPayload } from "./paynow";
import { refreshPayNowExpiry } from "./paynow-refresh";
import { fields } from "./tlv";

// 04:00 on 2 Jun in Singapore, so a checkout made now expires on 3 Jun.
const NOW = new Date("2026-06-01T20:00:00Z");
const AMOUNT = 30000;

const base = {
  uen: "201912345A",
  payeeName: "Kopi Cart",
  amountCents: AMOUNT,
  reference: "booking:abc:deposit",
  expiry: "20260110",
};

const withExpiry = (expiry: string) => buildPayNowPayload({ ...base, expiry });

describe("refreshPayNowExpiry", () => {
  it.each([
    ["a UEN", {}],
    ["a mobile", { uen: undefined, mobile: "+6591234567" }],
    ["a multibyte payee name", { payeeName: "Kopi 咖啡 Cart" }],
  ])(
    "moves an expired date forward and nothing else, for %s",
    (_name, over) => {
      const args = { ...base, ...over };
      const stored = buildPayNowPayload(args);
      const shown = refreshPayNowExpiry(stored, AMOUNT, NOW);
      expect(shown).toBe(buildPayNowPayload({ ...args, expiry: "20260603" }));
      expect(checkoutKind({ qr_payload: shown, amount_cents: AMOUNT })).toBe(
        "qr",
      );
      expect(samePayNowIgnoringReference(stored, shown)).toBe(true);
    },
  );

  it("never brings a later date forward", () => {
    const stored = withExpiry("20270101");
    expect(refreshPayNowExpiry(stored, AMOUNT, NOW)).toBe(stored);
  });

  it("adds the date to a payload made before there was one", () => {
    const args = { ...base, expiry: undefined, rawName: true };
    const stored = buildPayNowPayload(args);
    const shown = refreshPayNowExpiry(stored, AMOUNT, NOW);
    expect(shown).toBe(buildPayNowPayload({ ...args, expiry: "20260603" }));
    expect([...fields(fields(shown).get("26")!).keys()]).toEqual([
      "00",
      "01",
      "02",
      "03",
      "04",
    ]);
    expect(checkoutKind({ qr_payload: shown, amount_cents: AMOUNT })).toBe(
      "qr",
    );
    expect(samePayNowIgnoringReference(stored, shown)).toBe(true);
  });

  it.each([
    ["not TLV", "not a payload"],
    ["a link", "https://pay.example/x"],
    ["a wrong CRC", withExpiry("20260110").slice(0, -4) + "0000"],
  ])("returns %s unchanged", (_name, payload) => {
    expect(refreshPayNowExpiry(payload, AMOUNT, NOW)).toBe(payload);
  });

  it("returns a payload for another amount unchanged", () => {
    const stored = withExpiry("20260110");
    expect(refreshPayNowExpiry(stored, AMOUNT + 1, NOW)).toBe(stored);
  });
});
