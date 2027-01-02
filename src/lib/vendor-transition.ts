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

/** Who decided, and the ownership column the guarded update is held to. */
type Decider =
  | { by: "vendor_dashboard"; scope: { column: "vendor_id"; value: string } }
  | { by: "vendor_kit"; scope: { column: "kit_slug"; value: string } };

/** Moves a row already checked as the vendor's. A status the move cannot start
 *  from is `not_allowed` unless it is the target, so no one is told a payment was
 *  accepted when it was not; for a kit a still-movable row means a failed write. */
export async function decideTransaction(
  service: ServiceClient,
  current: Transaction,
  decision: VendorDecision,
  { by, scope }: Decider,
): Promise<VendorTransitionResult> {
  const rule = RULES[decision];
  const { changed } = rule.transition(current.status);
  if (!changed) {
    return current.status === rule.target
      ? { status: "ok", row: current }
      : { status: "not_allowed" };
  }

  const result = await applyGuardedTransition(service, {
    id: current.id,
    scope,
    from: rule.from,
    patch: rule.patch(),
    audit: rule.audit,
    detail: { by },
  });
  if (result.outcome === "unavailable") return { status: "unavailable" };
  if (result.outcome === "applied") return { status: "ok", row: result.row };
  if (!result.row) return { status: "not_found" };
  if (result.row.status === rule.target) {
    return { status: "ok", row: result.row };
  }
  return by === "vendor_kit" && rule.from.includes(result.row.status)
    ? { status: "unavailable" }
    : { status: "not_allowed" };
}

/**
 * Confirms or declines one of the vendor's own transactions from the
 * dashboard. Ownership is read through the vendor's RLS-scoped client
 * first because the guarded update runs as the service role.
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

  const result = await decideTransaction(db.service, current, decision, {
    by: "vendor_dashboard",
    scope: { column: "vendor_id", value: vendorId },
  });
  if (result.status === "ok" && result.row !== current) {
    revalidatePath("/dashboard", "layout");
  }
  return result;
}
