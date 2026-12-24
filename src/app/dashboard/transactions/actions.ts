"use server";

import { revalidatePath } from "next/cache";
import { dollarsToCents } from "@/lib/money";
import { getVendorSession } from "@/lib/vendor-session";
import { issueRefundInputSchema } from "@/lib/schemas";
import { recordAudit } from "@/lib/admin-audit";
// eslint-disable-next-line no-restricted-imports -- signing the private proof URL needs the service role; ownership is checked first
import { createServiceClient } from "@/lib/supabase/server";
import { uuidSchema, type CheckoutEvidenceResponse } from "@/lib/api-schemas";
import { loadVendorProof } from "@/lib/ledger-proof";

export type RefundState = { status: "idle" | "ok" | "error"; message?: string };

// Relies on the `refunds_insert_own` RLS policy (Task 4) to be the real
// enforcement: it checks ownership, `transactions.status = 'confirmed'`, and
// `vendor_is_entitled()` (the entitlement cache) at the DB layer via `with check`. This
// action only validates shape/UX — never trust a client-supplied "I'm Pro"
// flag, and never widen the policy to make this insert succeed.
export async function issueRefundAction(
  _prev: RefundState,
  formData: FormData,
): Promise<RefundState> {
  const { supabase, user } = await getVendorSession();
  const parsed = issueRefundInputSchema.safeParse({
    transaction_id: formData.get("transaction_id") ?? "",
    refunded_amount_cents: dollarsToCents(formData.get("refunded_amount")),
    reason: formData.get("reason") ?? "",
  });
  if (!parsed.success) {
    return {
      status: "error",
      message:
        parsed.error.issues[0]?.message ?? "Enter a valid refund amount.",
    };
  }

  const { error } = await supabase.from("refunds").insert({
    transaction_id: parsed.data.transaction_id,
    refunded_amount_cents: parsed.data.refunded_amount_cents,
    reason: parsed.data.reason || null,
    created_by: user.id,
  });
  if (error) {
    console.error("issueRefundAction failed", error.message);
    return {
      status: "error",
      message:
        "Could not record the refund. Check the payment is received and you're on Pro. Try again.",
    };
  }

  await recordAudit(user.id, "record_refund", parsed.data.transaction_id, {
    refunded_amount_cents: parsed.data.refunded_amount_cents,
    reason: parsed.data.reason || null,
  });

  revalidatePath("/dashboard/transactions");
  return { status: "ok" };
}

export type ProofState =
  | {
      status: "ok";
      evidence: CheckoutEvidenceResponse;
      duplicateUnchecked: boolean;
    }
  | { status: "error"; message: string };

// The signed link is made per open and never stored, so it can't outlive its
// 300s expiry in the page or a cache.
export async function loadPaymentProofAction(
  transactionId: string,
): Promise<ProofState> {
  const { supabase, user } = await getVendorSession();
  if (!uuidSchema.safeParse(transactionId).success) {
    return { status: "error", message: "Screenshot not found." };
  }
  const result = await loadVendorProof(
    supabase,
    await createServiceClient(),
    user.id,
    transactionId,
  );
  if (result.status === "ok") return result;
  return {
    status: "error",
    message:
      result.status === "not_found"
        ? "Screenshot not found."
        : "Could not load the screenshot. Try again.",
  };
}
