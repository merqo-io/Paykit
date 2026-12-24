import { TRANSACTION_WITH_TOKEN_COLUMNS } from "@/lib/columns";
import { derivePayToken } from "@/lib/pay-token";
import type { createServerClient } from "@/lib/supabase/server";

type VendorClient = Awaited<ReturnType<typeof createServerClient>>;

// The customer sees these on the pay page. Neutral on purpose: the title is
// stored on the transaction, where a customer's name could not be erased with
// the rest of their details.
export const BOOKING_PAY_TITLE = {
  deposit: "Booking deposit",
  balance: "Booking balance",
} as const;

/**
 * The hosted pay page path of each of the vendor's payments, or null for one
 * whose stored hash does not open with the derived token, so it needs a link
 * created. A payment that could not be checked is left out. Server only: the
 * path holds the pay token, and the stored hash never leaves this function.
 */
export async function readBookingPayPaths(
  supabase: VendorClient,
  vendorId: string,
  transactionIds: string[],
): Promise<Record<string, string | null>> {
  if (transactionIds.length === 0) return {};
  const { data, error } = await supabase
    .from("transactions")
    .select(TRANSACTION_WITH_TOKEN_COLUMNS)
    .eq("vendor_id", vendorId)
    .in("id", transactionIds);
  if (error) {
    console.error("booking pay link: read failed", error.message);
    return {};
  }
  try {
    return Object.fromEntries(
      (data ?? []).map((row) => {
        const { token, hash } = derivePayToken(row.id);
        return [
          row.id,
          row.pay_token_hash === hash ? `/pay/${row.id}?k=${token}` : null,
        ];
      }),
    );
  } catch {
    console.error("booking pay link: pay token unavailable");
    return {};
  }
}
