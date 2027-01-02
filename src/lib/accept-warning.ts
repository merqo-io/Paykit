import { DUPLICATE_UNCHECKED_WARNING } from "@/lib/amount-hint";
import type { VendorProof } from "@/lib/ledger-proof";

/**
 * Why accepting a payment deserves a second look, or undefined when there is
 * nothing to warn about: a claim backed by a clean screenshot, or a status
 * that offers no Accept. `proof` is not read for an unclaimed payment.
 */
export function acceptWarning(
  status: string,
  proof: VendorProof | null,
): string | undefined {
  if (status === "pending") return "The customer has not marked this as paid.";
  if (status !== "claimed") return undefined;
  if (proof?.status === "unavailable")
    return "The payment screenshot could not be loaded.";
  if (proof?.status !== "ok") return "There is no payment screenshot.";
  const { signals } = proof.evidence;
  const reasons = [
    signals.amount_match === false &&
      "The amount was not found in the screenshot.",
    signals.duplicate_of && "This screenshot is the same as another payment's.",
    proof.duplicateUnchecked && DUPLICATE_UNCHECKED_WARNING,
  ].filter(Boolean);
  return reasons.length > 0 ? reasons.join(" ") : undefined;
}
