import { checkoutKind } from "@/lib/checkout-kind";
import { crc16, payNowExpiryDate, tlv } from "@/lib/payments/paynow";
import { fields } from "@/lib/payments/tlv";

function serialise(map: Map<string, string>): string {
  return [...map].map(([id, value]) => tlv(id, value)).join("");
}

/**
 * A stored PayNow payload with its expiry (26/04) moved to the date a checkout
 * made `now` would carry, for showing a QR that is paid long after it was
 * made. Never an earlier date than the stored one. Every other field is kept
 * byte for byte and the CRC recomputed; a payload that does not verify as
 * PayNow for this amount is returned as it is.
 */
export function refreshPayNowExpiry(
  payload: string,
  amountCents: number,
  now: Date = new Date(),
): string {
  // No checkout_kind: a stored "qr" label would skip the verification.
  if (
    checkoutKind({ qr_payload: payload, amount_cents: amountCents }) !== "qr"
  ) {
    return payload;
  }
  const top = fields(payload);
  const merchant = fields(top.get("26") ?? "");
  const wanted = payNowExpiryDate(now);
  const stored = merchant.get("04") ?? "";
  // A missing 04 is appended after 03, where buildPayNowPayload writes it.
  merchant.set("04", stored > wanted ? stored : wanted);
  top.set("26", serialise(merchant));
  top.delete("63");
  const body = serialise(top) + "6304";
  return body + crc16(body).toString(16).toUpperCase().padStart(4, "0");
}
