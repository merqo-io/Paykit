import { notFound } from "next/navigation";
import type { createServerClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/api-schemas";
import { TRANSACTION_COLUMNS } from "@/lib/columns";
import type { Transaction } from "@/lib/types";

type VendorClient = Awaited<ReturnType<typeof createServerClient>>;

/** One of the vendor's own transactions, or a 404 for a bad id, another vendor's row or a failed read. */
export async function requireOwnTransaction(
  supabase: VendorClient,
  vendorId: string,
  transactionId: string,
): Promise<Transaction> {
  if (!uuidSchema.safeParse(transactionId).success) notFound();
  const { data, error } = await supabase
    .from("transactions")
    .select(TRANSACTION_COLUMNS)
    .eq("id", transactionId)
    .eq("vendor_id", vendorId)
    .maybeSingle();
  if (error) console.error("vendor transaction: read failed", error.message);
  if (!data) notFound();
  return data;
}
