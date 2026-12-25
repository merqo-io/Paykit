import { bookingIdOf } from "@/lib/cancelled-booking";
import { refreshPayNowExpiry } from "@/lib/payments/paynow-refresh";
import type { Transaction } from "@/lib/types";

/**
 * The PayNow payload to show for a payment. A booking is paid days or weeks
 * after its checkout was made, so its QR is shown with a current expiry date;
 * the stored row is not touched. Every other payment shows what is stored.
 */
export function displayQrPayload(
  tx: Pick<
    Transaction,
    "kit_slug" | "order_ref" | "qr_payload" | "amount_cents"
  >,
): string {
  return bookingIdOf(tx)
    ? refreshPayNowExpiry(tx.qr_payload, tx.amount_cents)
    : tx.qr_payload;
}
