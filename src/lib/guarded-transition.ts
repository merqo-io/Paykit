import { TRANSACTION_COLUMNS } from "@/lib/columns";
import {
  recordPaymentAudit,
  type PaymentAuditAction,
} from "@/lib/payment-audit";
import { schedulePaymentStatusCallback } from "@/lib/payment-status-callback";
import type { createServiceClient } from "@/lib/supabase/server";
import type { Json, Transaction, TxStatus } from "@/lib/types";

type ServiceClient = Awaited<ReturnType<typeof createServiceClient>>;

export type GuardedPatch = { status: TxStatus } & Partial<
  Pick<Transaction, "confirmed_at" | "claimed_at">
>;

export type GuardedResult =
  | { outcome: "applied"; row: Transaction }
  | { outcome: "lost"; row: Transaction | null }
  | { outcome: "unavailable" };

/**
 * Moves one transaction only while it is still in a `from` status, then writes
 * the audit row and schedules the kit callback. A lost race re-reads the row so
 * callers can tell "already there" from "moved somewhere else".
 */
export async function applyGuardedTransition(
  db: ServiceClient,
  opts: {
    id: string;
    scope: { column: "kit_slug" | "vendor_id"; value: string };
    from: readonly TxStatus[];
    patch: GuardedPatch;
    audit: PaymentAuditAction;
    detail?: Json;
  },
): Promise<GuardedResult> {
  const { id, scope } = opts;
  const { data: updated, error } = await db
    .from("transactions")
    .update(opts.patch)
    .eq("id", id)
    .eq(scope.column, scope.value)
    .in("status", [...opts.from])
    .select(TRANSACTION_COLUMNS)
    .single();

  if (error || !updated) {
    const { data: row, error: recheckError } = await db
      .from("transactions")
      .select(TRANSACTION_COLUMNS)
      .eq("id", id)
      .eq(scope.column, scope.value)
      .maybeSingle();
    if (recheckError) return { outcome: "unavailable" };
    return { outcome: "lost", row };
  }

  await recordPaymentAudit(db, {
    transactionId: id,
    kitSlug: updated.kit_slug,
    action: opts.audit,
    ...(opts.detail ? { detail: opts.detail } : {}),
  });
  schedulePaymentStatusCallback(updated);
  return { outcome: "applied", row: updated };
}
