"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { getVendorSession } from "@/lib/vendor-session";
// eslint-disable-next-line no-restricted-imports -- the guarded update needs the service role; ownership is checked first
import { createServiceClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/api-schemas";
import { familyReturnUrl } from "@/lib/return-to";
import { applyVendorDecision } from "@/lib/vendor-transition";

export type ResolveState =
  | { status: "done"; outcome: "confirmed" | "declined" }
  | { status: "error"; message: string };

const inputSchema = z.object({
  transactionId: uuidSchema,
  decision: z.enum(["confirm", "decline"]),
});

/** Accept or decline a payment; sends the vendor to a validated `return_to` when there is one. */
export async function resolvePaymentAction(
  transactionId: string,
  decision: "confirm" | "decline",
  returnTo?: string,
): Promise<ResolveState> {
  const { supabase, user } = await getVendorSession();
  const parsed = inputSchema.safeParse({ transactionId, decision });
  if (!parsed.success)
    return { status: "error", message: "Payment not found." };

  const result = await applyVendorDecision(
    { vendor: supabase, service: await createServiceClient() },
    user.id,
    parsed.data.transactionId,
    parsed.data.decision,
  );
  if (result.status === "not_found")
    return { status: "error", message: "Payment not found." };
  if (result.status === "not_allowed")
    return {
      status: "error",
      message: "This payment changed. Reload to see its status.",
    };
  if (result.status === "unavailable")
    return { status: "error", message: "Could not save. Try again." };

  const back = familyReturnUrl(returnTo);
  if (back) redirect(back);
  return {
    status: "done",
    outcome: parsed.data.decision === "confirm" ? "confirmed" : "declined",
  };
}
