import { describe, it, expect } from "vitest";
import { checkoutKind, samePayNowIgnoringReference } from "./checkout-kind";
import { buildPayNowPayload } from "./payments/paynow";
const make = (payeeName = "Vendor", mobile = false) =>
  buildPayNowPayload({
    ...(mobile ? { mobile: "+6591234567" } : { uen: "53312345A" }),
    payeeName,
    reference: "order1",
    amountCents: 450,
    rawName: true,
  });
describe("readable bill numbers", () => {
  const withRef = (reference: string) =>
    buildPayNowPayload({
      uen: "53312345A",
      payeeName: "Vendor",
      reference,
      amountCents: 450,
    });

  it("still classifies a payload carrying a readable reference as qr", () => {
    expect(
      checkoutKind({ qr_payload: withRef("007-18DEC"), amount_cents: 450 }),
    ).toBe("qr");
  });

  it("treats payloads differing only in reference as the same checkout", () => {
    expect(
      samePayNowIgnoringReference(withRef("007-18DEC"), withRef("order1")),
    ).toBe(true);
  });

  it("does not match payloads that differ in amount or are malformed", () => {
    const other = buildPayNowPayload({
      uen: "53312345A",
      payeeName: "Vendor",
      reference: "007-18DEC",
      amountCents: 500,
    });
    expect(samePayNowIgnoringReference(withRef("007-18DEC"), other)).toBe(
      false,
    );
    expect(samePayNowIgnoringReference("2699x", "2699x")).toBe(false);
  });

  it("does not match payloads for a different UEN", () => {
    const other = buildPayNowPayload({
      uen: "53399999B",
      payeeName: "Vendor",
      reference: "007-18DEC",
      amountCents: 450,
    });
    expect(samePayNowIgnoringReference(withRef("007-18DEC"), other)).toBe(
      false,
    );
  });
});
describe("legacy checkout kind proof", () => {
  it.each([
    ["Vendor", false],
    ["咖啡", true],
  ] as const)("preserves canonical PayNow %s", (name, mobile) =>
    expect(
      checkoutKind({ qr_payload: make(name, mobile), amount_cents: 450 }),
    ).toBe("qr"),
  );
  it.each([
    "https://pay.example/image.png",
    "000201",
    "000201000201",
    make().slice(0, -1) + "X",
    make().slice(0, -8),
    "2699x",
  ])("does not guess malformed or ambiguous kind", (qr_payload) =>
    expect(checkoutKind({ qr_payload, amount_cents: 450 })).toBeNull(),
  );
  it("rejects stored amount mismatch", () =>
    expect(checkoutKind({ qr_payload: make(), amount_cents: 451 })).toBeNull());
  it.each(["qr", "link", "image"] as const)(
    "honors immutable explicit %s",
    (checkout_kind) =>
      expect(
        checkoutKind({
          checkout_kind,
          qr_payload: "stored",
          amount_cents: 450,
        }),
      ).toBe(checkout_kind),
  );
});

describe("payload format generations", () => {
  const base = {
    uen: "53312345A",
    reference: "order1",
    amountCents: 450,
  };
  const legacy = buildPayNowPayload({
    ...base,
    payeeName: "Kopitiam Cart (staging)",
    rawName: true,
  });
  const current = buildPayNowPayload({
    ...base,
    payeeName: "Kopitiam Cart (staging)",
    expiry: "20261219",
  });

  it("classifies a stored pre-expiry payload with a raw name as qr", () => {
    expect(legacy).toContain("Kopitiam Cart (staging)");
    expect(checkoutKind({ qr_payload: legacy, amount_cents: 450 })).toBe("qr");
  });

  it("classifies a payload with expiry and a sanitised name as qr", () => {
    expect(current).toContain("0408" + "20261219");
    expect(checkoutKind({ qr_payload: current, amount_cents: 450 })).toBe("qr");
  });

  it("rejects an expiry payload whose name was not sanitised", () => {
    const raw = buildPayNowPayload({
      ...base,
      payeeName: "Kopitiam Cart (staging)",
      expiry: "20261219",
      rawName: true,
    });
    expect(checkoutKind({ qr_payload: raw, amount_cents: 450 })).toBeNull();
  });

  it("rejects tampered payloads of either generation", () => {
    for (const p of [legacy, current]) {
      expect(
        checkoutKind({
          qr_payload: p.replace("4.50", "9.50"),
          amount_cents: 450,
        }),
      ).toBeNull();
      expect(checkoutKind({ qr_payload: p, amount_cents: 500 })).toBeNull();
    }
  });

  it("treats a legacy stored payload and its current rebuild as the same checkout", () => {
    expect(samePayNowIgnoringReference(legacy, current)).toBe(true);
  });

  it("still distinguishes different UENs across generations", () => {
    const other = buildPayNowPayload({
      ...base,
      uen: "53399999B",
      payeeName: "Kopitiam Cart (staging)",
      expiry: "20261219",
    });
    expect(samePayNowIgnoringReference(legacy, other)).toBe(false);
  });
});
