import { revalidatePath } from "next/cache";
import type {
  createServerClient,
  createServiceClient,
} from "@/lib/supabase/server";
import { TRANSACTION_COLUMNS } from "@/lib/columns";
import { applyGuardedTransition } from "@/lib/guarded-transition";
import { confirmTransition, unclaimTransition } from "@/lib/tx-state";
import type { Transaction, TxStatus } from "@/lib/types";

type VendorClient = Awaited<ReturnType<typeof createServerClient>>;
type ServiceClient = Awaited<ReturnType<typeof createServiceClient>>;

export type VendorDecision = "confirm" | "decline";

export type VendorTransitionResult =
  | { status: "ok"; row: Transaction }
  | { status: "not_found" | "unavailable" | "not_allowed" };

const RULES = {
  confirm: {
    transition: confirmTransition,
    from: ["pending", "claimed"] as TxStatus[],
    target: "confirmed" as const,
    patch: () => ({
      status: "confirmed" as const,
      confirmed_at: new Date().toISOString(),
    }),
    audit: "confirmed" as const,
  },
  decline: {
    transition: unclaimTransition,
    from: ["claimed"] as TxStatus[],
    target: "pending" as const,
    patch: () => ({ status: "pending" as const, claimed_at: null }),
    audit: "unclaimed" as const,
  },
};

/**
 * Confirms or declines one of the vendor's own transactions from the
 * dashboard, with the same status moves, audit rows and kit callback as the
 * kit API routes. Ownership is read through the vendor's RLS-scoped client
 * first because the guarded update runs as the service role. Unlike the kit
 * routes, a status the move cannot start from (e.g. expired) is `not_allowed`
 * rather than a 200 no-op, so the vendor is never told it was accepted.
 */
export async function applyVendorDecision(
  db: { vendor: VendorClient; service: ServiceClient },
  vendorId: string,
  transactionId: string,
  decision: VendorDecision,
): Promise<VendorTransitionResult> {
  const { data: current, error } = await db.vendor
    .from("transactions")
    .select(TRANSACTION_COLUMNS)
    .eq("id", transactionId)
    .eq("vendor_id", vendorId)
    .maybeSingle();
  if (error) {
    console.error("vendor decision: read failed", error.message);
    return { status: "unavailable" };
  }
  if (!current) return { status: "not_found" };

  const rule = RULES[decision];
  const { changed } = rule.transition(current.status);
  if (!changed) {
    return current.status === rule.target
      ? { status: "ok", row: current }
      : { status: "not_allowed" };
  }

  const result = await applyGuardedTransition(db.service, {
    id: transactionId,
    scope: { column: "vendor_id", value: vendorId },
    from: rule.from,
    patch: rule.patch(),
    audit: rule.audit,
    detail: { by: "vendor_dashboard" },
  });
  if (result.outcome === "unavailable") return { status: "unavailable" };
  if (result.outcome === "lost") {
    if (!result.row) return { status: "not_found" };
    return result.row.status === rule.target
      ? { status: "ok", row: result.row }
      : { status: "not_allowed" };
  }
  revalidatePath("/dashboard", "layout");
  return { status: "ok", row: result.row };
}
