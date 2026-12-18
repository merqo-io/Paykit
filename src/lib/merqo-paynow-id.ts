export type PaynowId = { uen: string | null; mobile: string | null };

type PaynowProxyRow = { uen: string | null; mobile: string | null };

// Merqo compares these across kits to block repeat trials, so the shape must match its own normalizer.
export function normalizeUen(raw: string | null): string | null {
  const uen = (raw ?? "").replace(/\s+/g, "").toUpperCase();
  return uen === "" ? null : uen;
}

export function normalizeMobile(raw: string | null): string | null {
  let digits = (raw ?? "").replace(/\D/g, "");
  if (digits.length === 10 && digits.startsWith("65")) digits = digits.slice(2);
  return /^\d{8}$/.test(digits) ? digits : null;
}

export function paynowIdFromConfig(
  row: PaynowProxyRow | null,
): PaynowId | null {
  if (!row) return null;
  return { uen: normalizeUen(row.uen), mobile: normalizeMobile(row.mobile) };
}
