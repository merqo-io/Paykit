import { after } from "next/server";
import { formatMoney } from "@merqo/ui";
import { bookingIdOf } from "@/lib/cancelled-booking";
import type { createServiceClient } from "@/lib/supabase/server";
import type { Transaction } from "@/lib/types";
import { sendVendorAlert } from "@/lib/vendor-alert";

type ServiceClient = Awaited<ReturnType<typeof createServiceClient>>;

/** Plain text: merqo sends it with no parse mode. No link, so an alert never sends a vendor anywhere. */
export function bookingClaimAlertText(
  customerName: string,
  kind: "deposit" | "balance",
  amountCents: number,
): string {
  return `${customerName} says they paid the ${kind} of ${formatMoney(amountCents)} for a booking. Check your bank before confirming in PayKit.`;
}

/**
 * The service client bypasses RLS, so the read is pinned to the payment's
 * vendor. The money may have arrived whether or not the name can be read.
 */
async function readCustomerName(
  supabase: ServiceClient,
  bookingId: string,
  vendorId: string,
): Promise<string> {
  try {
    const { data, error } = await supabase
      .from("bookings")
      .select("customer_name")
      .eq("id", bookingId)
      .eq("vendor_id", vendorId)
      .maybeSingle();
    if (!error && data) return data.customer_name;
  } catch {
    // Reported below, together with an error result and a missing row.
  }
  console.error("booking claim alert: booking read failed", bookingId);
  return "A customer";
}

/**
 * Tells the vendor a booking deposit or balance was reported as paid. Other
 * payments send nothing: a calling kit alerts its own vendors. Runs after the
 * response has gone out, so it never delays or decides the claim.
 */
export function scheduleBookingClaimAlert(
  supabase: ServiceClient,
  tx: Transaction,
): void {
  const bookingId = bookingIdOf(tx);
  if (!bookingId) return;
  const kind = tx.order_ref.toLowerCase().endsWith(":balance")
    ? "balance"
    : "deposit";
  try {
    after(async () => {
      const name = await readCustomerName(supabase, bookingId, tx.vendor_id);
      await sendVendorAlert(
        tx.vendor_id,
        bookingClaimAlertText(name, kind, tx.amount_cents),
      );
    });
  } catch {
    // `after` throws where there is no request to outlive. The claim has
    // already committed, so it must still be answered.
    console.error("booking claim alert: not scheduled", tx.id);
  }
}
