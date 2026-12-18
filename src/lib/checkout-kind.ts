import { fields } from "@/lib/payments/tlv";
import { buildPayNowPayload, sanitizePayeeName } from "@/lib/payments/paynow";
type Kind = "qr" | "link" | "image";
/** Drops the expiry and sanitises the name so payloads from before and after
 * those changes compare on their remaining fields. Accepted gap: names that
 * sanitise to the same string ("A&B" vs "AB", or two CJK-only names that both
 * become MERCHANT) compare equal on replay; proxy, amount and the other tags
 * are still compared. */
function comparable(payload: string): Map<string, string> {
  const top = fields(payload);
  const merchant = fields(top.get("26") ?? "");
  merchant.delete("04");
  top.set("26", [...merchant].map(([id, v]) => `${id}=${v}`).join("|"));
  top.set("59", sanitizePayeeName(top.get("59") ?? ""));
  return top;
}

/** True when two PayNow payloads differ at most in the bill number (tag 62),
 * the expiry date (26/04), the payee name's sanitising (tag 59) and the CRC
 * (tag 63) that covers them, so a replay of a checkout stored before expiry
 * and sanitising existed is not a configuration change. Unparseable payloads
 * never match. */
// buildPayNowPayload only ever emits sub-tag 01 inside tag 62, so ignoring all
// of tag 62 ignores nothing but the bill number.
export function samePayNowIgnoringReference(a: string, b: string): boolean {
  try {
    const left = comparable(a);
    const right = comparable(b);
    for (const m of [left, right]) {
      m.delete("62");
      m.delete("63");
    }
    return (
      left.size === right.size &&
      [...left].every(([id, value]) => right.get(id) === value)
    );
  } catch {
    return false;
  }
}
function validExpiry(expiry: string | undefined): boolean {
  return expiry === undefined || /^\d{8}$/.test(expiry);
}
/** Rebuilding proves a historical PayNow payload's fields, UTF-8 lengths and
 * CRC without relying on current vendor configuration. Old URLs stay unknown.
 * A payload without 26/04 predates expiry and name sanitising, so it must
 * rebuild with its raw name; one with 26/04 must rebuild sanitised. */
export function checkoutKind(tx: {
  checkout_kind?: Kind | null;
  qr_payload: string;
  amount_cents: number;
}): Kind | null {
  if (tx.checkout_kind) return tx.checkout_kind;
  try {
    const top = fields(tx.qr_payload);
    const merchant = fields(top.get("26") ?? "");
    const additional = fields(top.get("62") ?? "");
    const proxy = merchant.get("02"),
      proxyType = merchant.get("01");
    const payeeName = top.get("59"),
      reference = additional.get("01");
    if (
      !proxy ||
      !payeeName ||
      reference === undefined ||
      (proxyType !== "2" && proxyType !== "0") ||
      !Number.isSafeInteger(tx.amount_cents) ||
      tx.amount_cents <= 0
    )
      return null;
    const expiry = merchant.get("04");
    if (!validExpiry(expiry)) return null;
    const rebuilt = buildPayNowPayload({
      ...(proxyType === "2" ? { uen: proxy } : { mobile: proxy }),
      payeeName,
      reference,
      amountCents: tx.amount_cents,
      expiry,
      rawName: expiry === undefined,
    });
    return rebuilt === tx.qr_payload ? "qr" : null;
  } catch {
    return null;
  }
}
