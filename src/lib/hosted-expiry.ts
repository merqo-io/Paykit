import type { TxStatus } from "@/lib/types";

/**
 * Whether the calling kit has given up on an unclaimed order. Only a pending
 * payment can expire: once claimed or confirmed the customer may already have
 * paid, so the vendor decides. No expiry means no limit. Kept free of server
 * imports so the client pay panel can use it.
 */
export function isHostedExpired(
  status: TxStatus,
  expiresAt: string | null | undefined,
  now: number = Date.now(),
): boolean {
  if (status !== "pending" || !expiresAt) return false;
  const at = Date.parse(expiresAt);
  return Number.isFinite(at) && at <= now;
}
