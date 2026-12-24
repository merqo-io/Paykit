"use server";

import { revalidatePath } from "next/cache";
import { formatMoney } from "@merqo/ui";
import { dollarsToCents } from "@/lib/money";
import { getVendorSession } from "@/lib/vendor-session";
// eslint-disable-next-line no-restricted-imports -- RLS has no client policy for this write; the caller is verified first
import { createServiceClient } from "@/lib/supabase/server";
import { createCheckout } from "@/lib/checkout";
import { BOOKING_PAY_TITLE } from "@/lib/booking-pay-link";
import { readVendorPlan } from "@/lib/vendor-entitlement";
import {
  createBookingInputSchema,
  cancelBookingInputSchema,
  createBalanceCheckoutInputSchema,
  rescheduleBookingInputSchema,
} from "@/lib/schemas";
import { recordAudit } from "@/lib/admin-audit";
import { linkInquiryToBooking } from "@/lib/inquiry-link";
import { inquiryStatusUpdateSchema } from "@/lib/inquiry-schemas";
import { NEEDS_SETUP_STATUS } from "./needs-setup-status";

export type BookingActionState = {
  status: "idle" | "ok" | "error";
  message?: string;
  /** The vendor's payment details are missing or incomplete, so retrying alone cannot work. */
  needsSetup?: boolean;
};

const KIT_SLUG = "paykit";

/** Creates the deposit checkout and links it to the booking. */
async function linkDepositCheckout(
  vendorId: string,
  bookingId: string,
  amountCents: number,
): Promise<"linked" | "needs_setup" | "failed"> {
  try {
    const checkout = await createCheckout({
      vendorId,
      kitSlug: KIT_SLUG,
      orderRef: `booking:${bookingId}:deposit`,
      amountCents,
      hostedPay: { returnUrl: null, title: BOOKING_PAY_TITLE.deposit },
    });
    if (!checkout.ok) {
      return checkout.status === NEEDS_SETUP_STATUS ? "needs_setup" : "failed";
    }
    const service = await createServiceClient();
    const { data: linked, error: linkError } = await service.rpc(
      "link_booking_deposit",
      {
        p_booking_id: bookingId,
        p_vendor_id: vendorId,
        p_transaction_id: checkout.transaction_id,
      },
    );
    return !linkError && linked ? "linked" : "failed";
  } catch {
    console.error("createBookingAction: deposit checkout unavailable");
    return "failed";
  }
}

async function linkSourceInquiry(
  userId: string,
  rawInquiryId: FormDataEntryValue | null,
  bookingId: string,
): Promise<void> {
  const inquiryId =
    inquiryStatusUpdateSchema.shape.inquiry_id.safeParse(rawInquiryId);
  if (!inquiryId.success) return;
  try {
    await linkInquiryToBooking(userId, inquiryId.data, bookingId);
  } catch {
    console.error("createBookingAction: inquiry link unavailable");
  }
  revalidatePath(`/dashboard/bookings/inquiries/${inquiryId.data}`);
}

export async function createBookingAction(
  _prev: BookingActionState,
  formData: FormData,
): Promise<BookingActionState> {
  const { supabase, user } = await getVendorSession();

  const parsed = createBookingInputSchema.safeParse({
    customer_name: formData.get("customer_name") ?? "",
    customer_phone: formData.get("customer_phone") ?? "",
    event_date: formData.get("event_date") ?? "",
    balance_due_date: formData.get("balance_due_date") ?? "",
    total_amount_cents: dollarsToCents(formData.get("total_amount")),
    deposit_amount_cents: dollarsToCents(formData.get("deposit_amount")),
    balance_amount_cents: dollarsToCents(formData.get("balance_amount")),
  });
  if (!parsed.success) {
    return {
      status: "error",
      message:
        parsed.error.issues[0]?.message ?? "Check the details and try again",
    };
  }

  const { data: booking, error: insertError } = await supabase
    .from("bookings")
    .insert({
      vendor_id: user.id,
      customer_name: parsed.data.customer_name,
      customer_phone: parsed.data.customer_phone || null,
      event_date: parsed.data.event_date,
      total_amount_cents: parsed.data.total_amount_cents,
      deposit_amount_cents: parsed.data.deposit_amount_cents,
      balance_amount_cents: parsed.data.balance_amount_cents,
      balance_due_date: parsed.data.balance_due_date,
    })
    .select("id")
    .single();
  if (insertError || !booking) {
    console.error("createBookingAction: insert failed", insertError?.message);
    return { status: "error", message: "Could not create booking. Try again." };
  }

  await linkSourceInquiry(user.id, formData.get("inquiry_id"), booking.id);

  const deposit = await linkDepositCheckout(
    user.id,
    booking.id,
    parsed.data.deposit_amount_cents,
  );
  if (deposit !== "linked") {
    revalidatePath("/dashboard/bookings");
    if (deposit === "needs_setup") {
      return {
        status: "ok",
        needsSetup: true,
        message:
          "Booking saved. Set up payment details first, then open it to create the deposit payment.",
      };
    }
    return {
      status: "ok",
      message: "Booking saved. Open it and retry the deposit payment.",
    };
  }

  try {
    await recordAudit(user.id, "create_booking", booking.id, {
      event_date: parsed.data.event_date,
      total_amount_cents: parsed.data.total_amount_cents,
      deposit_amount_cents: parsed.data.deposit_amount_cents,
      balance_amount_cents: parsed.data.balance_amount_cents,
    });
  } catch {
    console.error("createBookingAction: audit unavailable");
  }

  revalidatePath("/dashboard/bookings");
  return { status: "ok" };
}

export async function createBalanceCheckoutAction(
  bookingId: string,
): Promise<BookingActionState> {
  const { supabase, user } = await getVendorSession();

  const parsed = createBalanceCheckoutInputSchema.safeParse({
    booking_id: bookingId,
  });
  if (!parsed.success) {
    return {
      status: "error",
      message: "Could not find that booking. Try again.",
    };
  }

  const { data: booking, error: readError } = await supabase
    .from("bookings")
    .select(
      "id, status, balance_amount_cents, deposit_transaction_id, balance_transaction_id",
    )
    .eq("id", parsed.data.booking_id)
    .maybeSingle();
  if (readError || !booking) {
    return {
      status: "error",
      message: "Could not find that booking. Try again.",
    };
  }
  if (booking.status === "cancelled") {
    return {
      status: "error",
      message: "Could not create a payment for a cancelled booking.",
    };
  }
  if (!booking.deposit_transaction_id) {
    return {
      status: "error",
      message: "Create the deposit payment before the balance payment.",
    };
  }
  if (booking.balance_transaction_id) {
    return { status: "error", message: "Balance payment already created." };
  }

  try {
    const checkout = await createCheckout({
      vendorId: user.id,
      kitSlug: KIT_SLUG,
      orderRef: `booking:${booking.id}:balance`,
      amountCents: booking.balance_amount_cents,
      hostedPay: { returnUrl: null, title: BOOKING_PAY_TITLE.balance },
    });
    if (!checkout.ok) {
      if (checkout.status === NEEDS_SETUP_STATUS) {
        return {
          status: "error",
          needsSetup: true,
          message: "Set up payment details first.",
        };
      }
      return {
        status: "error",
        message: "Could not create the balance payment. Try again.",
      };
    }
    const service = await createServiceClient();
    const { data: linked, error } = await service.rpc("link_booking_balance", {
      p_booking_id: booking.id,
      p_vendor_id: user.id,
      p_transaction_id: checkout.transaction_id,
    });
    if (error || !linked) {
      return {
        status: "error",
        message: "Could not link the balance payment. Try again.",
      };
    }
  } catch {
    console.error("createBalanceCheckoutAction: checkout unavailable");
    return {
      status: "error",
      message: "Could not prepare the balance payment. Try again.",
    };
  }
  try {
    await recordAudit(user.id, "create_balance_checkout", booking.id, {
      amount_cents: booking.balance_amount_cents,
    });
  } catch {
    console.error("createBalanceCheckoutAction: audit unavailable");
  }

  revalidatePath(`/dashboard/bookings/${booking.id}`);
  revalidatePath("/dashboard/bookings");
  return { status: "ok" };
}

// A booking a vendor cancels or reschedules may have had its deposit (or,
// rarer, its balance) already confirmed — this refunds that specific
// transaction, reusing `refunds`' own entitlement/confirmed/ownership `with check`
// (see `issueRefundAction`) rather than a second enforcement path.
type BookingRefund = { transactionId: string; amountCents: number };

type ServiceOrRlsClient = Awaited<
  ReturnType<typeof getVendorSession>
>["supabase"];

const ALREADY_CANCELLED_REFUND =
  "This booking is already cancelled. Record the refund from Payments.";
const REFUND_CHECK_FAILED =
  "Could not check the refund, so the booking has not been cancelled. Try again.";

/**
 * Why this refund cannot be recorded, or null when it can. Cancelling cannot
 * be undone, so whatever the refunds table would reject is caught before it.
 */
async function refundBlocker(
  supabase: ServiceOrRlsClient,
  userId: string,
  booking: {
    status: string;
    deposit_transaction_id: string | null;
    balance_transaction_id: string | null;
  },
  requested: {
    refund_transaction_id?: string;
    refund_amount_cents?: number;
  },
): Promise<string | null> {
  const {
    refund_transaction_id: transactionId,
    refund_amount_cents: amountCents,
  } = requested;
  if (!transactionId || !amountCents) return null;
  // A tab opened before the cancellation must not look like it saved a refund.
  if (booking.status === "cancelled") {
    return ALREADY_CANCELLED_REFUND;
  }
  if (
    transactionId !== booking.deposit_transaction_id &&
    transactionId !== booking.balance_transaction_id
  ) {
    return "That payment is not part of this booking, so it has not been cancelled.";
  }
  const [payment, refunds, plan] = await Promise.all([
    supabase
      .from("transactions")
      .select("status, amount_cents")
      .eq("id", transactionId)
      .maybeSingle(),
    supabase
      .from("refunds")
      .select("refunded_amount_cents")
      .eq("transaction_id", transactionId),
    readVendorPlan(supabase, userId),
  ]);
  if (payment.error || !payment.data || refunds.error || plan === null) {
    return REFUND_CHECK_FAILED;
  }
  if (plan === "free") {
    return "Refund tracking comes with Pro, so the booking has not been cancelled. Clear the refund amount to cancel it.";
  }
  if (payment.data.status !== "confirmed") {
    return "Only a received payment can be refunded, so the booking has not been cancelled.";
  }
  const refunded = (refunds.data ?? []).reduce(
    (sum, row) => sum + row.refunded_amount_cents,
    0,
  );
  const left = Math.max(payment.data.amount_cents - refunded, 0);
  if (amountCents > left) {
    return `The most you can refund is ${formatMoney(left)}. The booking has not been cancelled.`;
  }
  return null;
}

/** Null when the cancellation carries no refund, else whether the insert landed. */
async function recordCancellationRefund(
  supabase: ServiceOrRlsClient,
  userId: string,
  data: {
    refund_transaction_id?: string;
    refund_amount_cents?: number;
    reason?: string;
  },
): Promise<boolean | null> {
  if (!data.refund_transaction_id || !data.refund_amount_cents) return null;
  const { error } = await supabase.from("refunds").insert({
    transaction_id: data.refund_transaction_id,
    refunded_amount_cents: data.refund_amount_cents,
    reason: data.reason || null,
    created_by: userId,
  });
  if (error) {
    console.error("cancelBookingAction: refund insert failed", error.message);
  }
  return !error;
}

async function auditCancellation(
  userId: string,
  data: {
    booking_id: string;
    reason?: string;
    refund_transaction_id?: string;
    refund_amount_cents?: number;
  },
  refundRecorded: boolean | null,
): Promise<void> {
  await recordAudit(userId, "cancel_booking", data.booking_id, {
    reason: data.reason || null,
    refund_transaction_id: data.refund_transaction_id ?? null,
    refund_amount_cents: data.refund_amount_cents ?? null,
    refund_recorded: refundRecorded,
  });
}

function lostCancel(refundTransactionId?: string): BookingActionState {
  return refundTransactionId
    ? { status: "error", message: ALREADY_CANCELLED_REFUND }
    : { status: "ok" };
}

export async function cancelBookingAction(
  bookingId: string,
  reason?: string,
  refund?: BookingRefund,
): Promise<BookingActionState> {
  const { supabase, user } = await getVendorSession();

  const parsed = cancelBookingInputSchema.safeParse({
    booking_id: bookingId,
    reason: reason ?? "",
    refund_transaction_id: refund?.transactionId,
    refund_amount_cents: refund?.amountCents,
  });
  if (!parsed.success) {
    return {
      status: "error",
      message:
        parsed.error.issues[0]?.message ?? "Check the details and try again",
    };
  }

  // Read-then-write under RLS: an UPDATE on a booking that RLS filters out
  // (not this vendor's, or doesn't exist) returns `error: null` with zero
  // rows affected, not an error — a `.maybeSingle()` read first turns a
  // silent no-op into a real "not found", so a forged/stale id can't reach
  // `recordAudit` claiming a cancellation that never happened.
  const { data: booking, error: readError } = await supabase
    .from("bookings")
    .select("id, status, deposit_transaction_id, balance_transaction_id")
    .eq("id", parsed.data.booking_id)
    .maybeSingle();
  if (readError || !booking) {
    return {
      status: "error",
      message: "Could not find that booking. Try again.",
    };
  }
  const blocker = await refundBlocker(supabase, user.id, booking, parsed.data);
  if (blocker) return { status: "error", message: blocker };
  if (booking.status === "cancelled") return { status: "ok" };

  // The status guard lets only one of two concurrent cancels record a refund.
  const { data: cancelled, error: updateError } = await supabase
    .from("bookings")
    .update({ status: "cancelled" })
    .eq("id", parsed.data.booking_id)
    .neq("status", "cancelled")
    .select("id");
  if (updateError) {
    console.error("cancelBookingAction failed", updateError.message);
    return {
      status: "error",
      message: "Could not cancel the booking. Try again.",
    };
  }
  if (!cancelled?.length) return lostCancel(parsed.data.refund_transaction_id);

  const refundRecorded = await recordCancellationRefund(
    supabase,
    user.id,
    parsed.data,
  );

  await auditCancellation(user.id, parsed.data, refundRecorded);

  revalidatePath(`/dashboard/bookings/${parsed.data.booking_id}`);
  revalidatePath("/dashboard/bookings");
  return refundRecorded === false
    ? {
        status: "ok",
        message:
          "Booking cancelled, but the refund could not be recorded. Record it from Payments.",
      }
    : { status: "ok" };
}

export async function rescheduleBookingAction(
  bookingId: string,
  eventDate: string,
  balanceDueDate: string,
): Promise<BookingActionState> {
  const { supabase, user } = await getVendorSession();

  const parsed = rescheduleBookingInputSchema.safeParse({
    booking_id: bookingId,
    event_date: eventDate,
    balance_due_date: balanceDueDate,
  });
  if (!parsed.success) {
    return {
      status: "error",
      message:
        parsed.error.issues[0]?.message ?? "Check the details and try again",
    };
  }

  const { data: booking, error: readError } = await supabase
    .from("bookings")
    .select("id, status, event_date, balance_due_date")
    .eq("id", parsed.data.booking_id)
    .maybeSingle();
  if (readError || !booking) {
    return {
      status: "error",
      message: "Could not find that booking. Try again.",
    };
  }
  if (booking.status === "cancelled") {
    return {
      status: "error",
      message: "Cannot reschedule a cancelled booking.",
    };
  }

  // No new `status` value for "rescheduled" — the booking stays whatever
  // payment state it's already in (deposit already paid keeps counting),
  // avoiding a conflict with `sync_booking_status()`'s trigger, which only
  // knows about the deposit/balance/cancelled states.
  const { error: updateError } = await supabase
    .from("bookings")
    .update({
      event_date: parsed.data.event_date,
      balance_due_date: parsed.data.balance_due_date,
    })
    .eq("id", parsed.data.booking_id);
  if (updateError) {
    console.error("rescheduleBookingAction failed", updateError.message);
    return {
      status: "error",
      message: "Could not reschedule the booking. Try again.",
    };
  }

  await recordAudit(user.id, "reschedule_booking", parsed.data.booking_id, {
    previous_event_date: booking.event_date,
    previous_balance_due_date: booking.balance_due_date,
    new_event_date: parsed.data.event_date,
    new_balance_due_date: parsed.data.balance_due_date,
  });

  revalidatePath(`/dashboard/bookings/${parsed.data.booking_id}`);
  revalidatePath("/dashboard/bookings");
  return { status: "ok" };
}
