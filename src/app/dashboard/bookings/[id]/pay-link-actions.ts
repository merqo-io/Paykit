"use server";

import { revalidatePath } from "next/cache";
import { getVendorSession } from "@/lib/vendor-session";
// eslint-disable-next-line no-restricted-imports -- RLS has no client policy for this write; the caller is verified first
import { createServiceClient } from "@/lib/supabase/server";
import { BOOKING_PAY_TITLE } from "@/lib/booking-pay-link";
import { derivePayToken } from "@/lib/pay-token";
import { createPayLinkInputSchema } from "@/lib/schemas";
import type { BookingActionState } from "../actions";

const NOT_FOUND = "Could not find that payment. Refresh and try again.";
const FAILED = "Could not create the payment link. Try again.";

/**
 * Gives an unpaid booking payment a hosted pay page. Only the pay page columns
 * are written, so the stored QR and amount stay as the checkout made them.
 */
export async function createPaymentLinkAction(
  bookingId: string,
  transactionId: string,
): Promise<BookingActionState> {
  const parsed = createPayLinkInputSchema.safeParse({
    booking_id: bookingId,
    transaction_id: transactionId,
  });
  if (!parsed.success) return { status: "error", message: NOT_FOUND };
  const { supabase, user } = await getVendorSession();

  try {
    const { data: booking, error: readError } = await supabase
      .from("bookings")
      .select("id, status, deposit_transaction_id, balance_transaction_id")
      .eq("id", parsed.data.booking_id)
      .maybeSingle();
    if (readError || !booking) return { status: "error", message: NOT_FOUND };
    if (booking.status === "cancelled") {
      return {
        status: "error",
        message: "Could not create a link for a cancelled booking.",
      };
    }
    const id = parsed.data.transaction_id;
    let title: string;
    if (id === booking.deposit_transaction_id) {
      title = BOOKING_PAY_TITLE.deposit;
    } else if (id === booking.balance_transaction_id) {
      title = BOOKING_PAY_TITLE.balance;
    } else {
      return { status: "error", message: NOT_FOUND };
    }

    const service = await createServiceClient();
    const { data: written, error } = await service
      .from("transactions")
      .update({
        pay_token_hash: derivePayToken(id).hash,
        return_url: null,
        pay_title: title,
      })
      .eq("id", id)
      .eq("vendor_id", user.id)
      .eq("status", "pending")
      .select("id");
    if (error) {
      console.error("createPaymentLinkAction: write failed", error.message);
      return { status: "error", message: FAILED };
    }
    revalidatePath(`/dashboard/bookings/${booking.id}`);
    if ((written ?? []).length !== 1) {
      return {
        status: "error",
        message: "This payment is no longer waiting to be paid.",
      };
    }
    return { status: "ok" };
  } catch {
    console.error("createPaymentLinkAction: pay link unavailable");
    return { status: "error", message: FAILED };
  }
}
