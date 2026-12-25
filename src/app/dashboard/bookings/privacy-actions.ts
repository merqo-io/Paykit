"use server";

import { revalidatePath } from "next/cache";
import { getVendorSession } from "@/lib/vendor-session";
import { removeCustomerDetailsInputSchema } from "@/lib/schemas";
import type { BookingActionState } from "./actions";

const FAILED = "Could not remove the details. Try again.";

// Keyed by the messages `remove_booking_customer_details` raises.
const REFUSALS = new Map([
  ["booking_not_found", "Could not find that booking. Try again."],
  [
    "booking_not_finished",
    "Details can be removed once the booking is cancelled or fully paid.",
  ],
  [
    "payment_claimed",
    "A payment is waiting to be checked. Confirm or reject it first.",
  ],
]);

export async function removeCustomerDetailsAction(
  bookingId: string,
): Promise<BookingActionState> {
  const { supabase } = await getVendorSession();
  const parsed = removeCustomerDetailsInputSchema.safeParse({
    booking_id: bookingId,
  });
  if (!parsed.success) {
    return { status: "error", message: REFUSALS.get("booking_not_found") };
  }

  const { error } = await supabase.rpc("remove_booking_customer_details", {
    p_booking_id: parsed.data.booking_id,
  });
  if (error) {
    const refusal = REFUSALS.get(error.message);
    if (!refusal) console.error("removeCustomerDetails failed", error.code);
    return { status: "error", message: refusal ?? FAILED };
  }

  // The name also shows on the lists, payments and inquiry pages.
  revalidatePath("/dashboard", "layout");
  return { status: "ok" };
}
