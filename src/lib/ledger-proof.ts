import type {
  createServerClient,
  createServiceClient,
} from "@/lib/supabase/server";
import type { CheckoutEvidence } from "@/lib/api-schemas";
import {
  loadCheckedEvidence,
  type CheckedEvidence,
} from "@/lib/payment-evidence";

type VendorClient = Awaited<ReturnType<typeof createServerClient>>;
type ServiceClient = Awaited<ReturnType<typeof createServiceClient>>;

/** Which of these transactions have a stored screenshot; RLS scopes it to the vendor. */
export async function transactionIdsWithProof(
  supabase: VendorClient,
  transactionIds: string[],
): Promise<Set<string>> {
  if (transactionIds.length === 0) return new Set();
  const { data, error } = await supabase
    .from("payment_evidence")
    .select("transaction_id")
    .eq("kind", "screenshot")
    .in("transaction_id", transactionIds);
  if (error) {
    console.error("ledger proof: read failed", error.message);
    return new Set();
  }
  return new Set((data ?? []).map((row) => row.transaction_id));
}

export type VendorProof =
  | {
      status: "ok";
      evidence: CheckoutEvidence;
      duplicateUnchecked: boolean;
    }
  | { status: "not_found" | "unavailable" };

/** What the vendor can be shown of the evidence that was read. */
export function toVendorProof(checked: CheckedEvidence | null): VendorProof {
  if (!checked || checked.proofUnsigned) return { status: "unavailable" };
  const { evidence, duplicateUnchecked } = checked;
  if (!evidence.proof_url) return { status: "not_found" };
  return { status: "ok", evidence, duplicateUnchecked };
}

/**
 * Evidence for one of the vendor's own transactions. The signing client is
 * the service role, so ownership is checked here against the vendor id first.
 */
export async function loadVendorProof(
  vendorSupabase: VendorClient,
  serviceSupabase: ServiceClient,
  vendorId: string,
  transactionId: string,
): Promise<VendorProof> {
  const { data: tx, error } = await vendorSupabase
    .from("transactions")
    .select("id, vendor_id")
    .eq("id", transactionId)
    .eq("vendor_id", vendorId)
    .maybeSingle();
  if (error) {
    console.error("ledger proof: transaction read failed", error.message);
    return { status: "unavailable" };
  }
  if (!tx || tx.vendor_id !== vendorId) return { status: "not_found" };

  return toVendorProof(await loadCheckedEvidence(serviceSupabase, tx));
}
