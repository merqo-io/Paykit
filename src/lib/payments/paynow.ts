// EMVCo-compliant PayNow QR payload builder. Pure — no I/O. paykit never
// touches funds; this only renders a QR the customer scans in their own bank
// app.

/**
 * CRC-16/CCITT-FALSE (poly 0x1021, init 0xFFFF) over the UTF-8 bytes of `s`.
 * Byte semantics (not charCodeAt) so a multibyte payee name produces the same
 * CRC a scanner computes over the QR's byte stream. ASCII is unaffected.
 */
export function crc16(s: string): number {
  const bytes = new TextEncoder().encode(s);
  let crc = 0xffff;
  for (let i = 0; i < bytes.length; i++) {
    crc ^= bytes[i] << 8;
    for (let b = 0; b < 8; b++) {
      crc = crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1;
      crc &= 0xffff;
    }
  }
  return crc;
}

/**
 * One EMVCo TLV field: 2-char id + 2-char zero-padded length + value. The
 * length counts UTF-8 BYTES (not UTF-16 code units), so a multibyte payee name
 * (e.g. a CJK stall name) declares the length the banking app actually parses.
 */
export function tlv(id: string, value: string): string {
  const byteLen = new TextEncoder().encode(value).length;
  return id + byteLen.toString().padStart(2, "0") + value;
}

export const FALLBACK_PAYEE_NAME = "MERCHANT";

const SGT_OFFSET_MS = 8 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Banking apps validate tag 59 strictly (Google Pay SG rejects punctuation and
 * non-ASCII), so only letters, digits and single spaces survive. A name with
 * nothing left, such as a CJK-only stall name, falls back to a fixed default.
 * The vendor's display name elsewhere in the UI is untouched.
 */
export function sanitizePayeeName(name: string): string {
  const cleaned = name
    .replace(/[^A-Za-z0-9 ]/g, "")
    .replace(/ +/g, " ")
    .trim()
    .slice(0, 25)
    .trim();
  return cleaned || FALLBACK_PAYEE_NAME;
}

/**
 * PayNow expiry sub-tag (26/04) as `YYYYMMDD` in Singapore time (UTC+8, no
 * DST). It is the SGT date of the later of now + 24h and the checkout's own
 * expiry, so the QR never lapses before the checkout does and a checkout
 * created just before SGT midnight still gets a full day.
 */
export function payNowExpiryDate(now: Date, checkoutExpiresAt?: Date): string {
  const latest = Math.max(
    now.getTime() + DAY_MS,
    checkoutExpiresAt?.getTime() ?? 0,
  );
  const sgt = new Date(latest + SGT_OFFSET_MS);
  const y = sgt.getUTCFullYear().toString().padStart(4, "0");
  const m = (sgt.getUTCMonth() + 1).toString().padStart(2, "0");
  const d = sgt.getUTCDate().toString().padStart(2, "0");
  return y + m + d;
}

/**
 * `expiry` (YYYYMMDD) adds sub-tag 04. `rawName: true` reproduces the format
 * emitted before name sanitising and expiry existed, so checkoutKind can
 * verify payloads already stored in that shape.
 */
export function buildPayNowPayload(args: {
  uen?: string;
  mobile?: string;
  payeeName: string;
  amountCents: number;
  reference: string;
  expiry?: string;
  rawName?: boolean;
}): string {
  const isUen = Boolean(args.uen);
  const proxyType = isUen ? "2" : "0";
  const proxyValue = (args.uen ?? args.mobile ?? "").trim();

  // Merchant account information template (ID 26) for PayNow. Amount is fixed
  // (editable flag "0") — every QR is a single-use, per-order dynamic code.
  const merchant = tlv(
    "26",
    tlv("00", "SG.PAYNOW") +
      tlv("01", proxyType) +
      tlv("02", proxyValue) +
      tlv("03", "0") +
      (args.expiry ? tlv("04", args.expiry) : ""),
  );

  const amount = (args.amountCents / 100).toFixed(2);

  const body =
    // payload format indicator
    tlv("00", "01") +
    // dynamic QR (single use)
    tlv("01", "12") +
    merchant +
    // merchant category code (unset)
    tlv("52", "0000") +
    // currency: SGD (ISO 4217 numeric)
    tlv("53", "702") +
    tlv("54", amount) +
    // country
    tlv("58", "SG") +
    // merchant name
    tlv(
      "59",
      args.rawName
        ? args.payeeName.slice(0, 25)
        : sanitizePayeeName(args.payeeName),
    ) +
    // merchant city
    tlv("60", "Singapore") +
    // additional data: bill ref
    tlv("62", tlv("01", args.reference.slice(0, 25)));

  // CRC is computed over the body plus the CRC tag+length ("6304").
  const withCrcTag = body + "6304";
  const crc = crc16(withCrcTag).toString(16).toUpperCase().padStart(4, "0");
  return withCrcTag + crc;
}
