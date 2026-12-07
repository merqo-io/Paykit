"use server";

import { getVendorSession } from "@/lib/vendor-session";
import { uuidSchema } from "@/lib/api-schemas";
import type { TxStatus } from "@/lib/types";

/** Current status of one of the vendor's own transactions, or null when it is not theirs. */
export async function counterStatusAction(
  transactionId: string,
): Promise<TxStatus | null> {
  const { supabase, user } = await getVendorSession();
  if (!uuidSchema.safeParse(transactionId).success) return null;
  const { data } = await supabase
    .from("transactions")
    .select("status")
    .eq("id", transactionId)
    .eq("vendor_id", user.id)
    .maybeSingle();
  return data?.status ?? null;
}
