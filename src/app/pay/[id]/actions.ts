"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
// eslint-disable-next-line no-restricted-imports -- anonymous customer flow; the pay token or public form id is the credential
import { createServiceClient } from "@/lib/supabase/server";
import { claimTransaction } from "@/lib/claim";
import {
  hostedPayAllowed,
  isWellFormedHostedRef,
  loadHostedPayment,
} from "@/lib/hosted-pay";
import { readHostedBookingState } from "@/lib/hosted-booking";
import { isHostedExpired } from "@/lib/hosted-expiry";
import { readProofFile } from "@/lib/proof-file";
import { clientIp } from "@/lib/rate-limit";
import { hostedPayRefSchema } from "@/lib/schemas";
import type { ActionResult } from "@merqo/ui/kit-api";
import type { TxStatus } from "@/lib/types";
import { CANCELLED_NOTICE } from "./notice";

// These two actions are the hosted pay page's whole write and read surface.
// Nobody is signed in: the pay token is the authorization, checked by
// loadHostedPayment on every call. Each answers with a status and the return
// address and nothing else about the transaction.

const INVALID_LINK = "This payment link is no longer valid.";
const TRY_AGAIN = "Could not record payment. Try again.";
const TOO_MANY =
  "Could not record payment. Too many attempts, wait a minute and try again.";

const EXPIRED =
  "This order has expired. Do not pay for it. Ask the stall to place it again.";

export type HostedClaimResult =
  | ActionResult<{ returnUrl: string | null }>
  | { success: false; error: string; expired: true }
  | { success: false; error: string; cancelled: true };

export type HostedPaymentStatus = {
  status: TxStatus;
  returnUrl: string | null;
  /** The booking this unpaid payment belongs to has been cancelled. */
  cancelled?: true;
};

function proofError(status: 400 | 413): string {
  return status === 413
    ? "That image is too large. Try a screenshot instead of a photo."
    : "Upload a screenshot or photo (JPEG, PNG or WebP).";
}

// Read at claim time: the page may have been open since before the booking was
// cancelled.
async function bookingRefusal(
  supabase: Parameters<typeof readHostedBookingState>[0],
  row: Parameters<typeof readHostedBookingState>[1],
): Promise<HostedClaimResult | null> {
  const booking = await readHostedBookingState(supabase, row);
  if (booking === "unavailable") return { success: false, error: TRY_AGAIN };
  if (booking === "payable") return null;
  return {
    success: false,
    error: `${CANCELLED_NOTICE.title}. ${CANCELLED_NOTICE.detail}`,
    cancelled: true,
  };
}

/**
 * The customer's "I've paid": stores their payment screenshot with the
 * transaction and marks it claimed. A claim is the customer's word and the
 * screenshot is something for the vendor to look at; neither says money
 * arrived.
 *
 * A pending order past its expiry, or of a cancelled booking, is refused; a
 * claimed or confirmed one is not, because the customer may already have paid.
 *
 * A wrong token and an unknown id get the same answer. Anything that fails
 * before the claim commits leaves the transaction pending, so the customer
 * can try again.
 */
export async function claimHostedPayment(
  id: unknown,
  token: unknown,
  formData: unknown,
): Promise<HostedClaimResult> {
  const ref = hostedPayRefSchema.safeParse({ id, token });
  if (!ref.success || !isWellFormedHostedRef(ref.data.id, ref.data.token))
    return { success: false, error: INVALID_LINK };
  if (!(formData instanceof FormData))
    return { success: false, error: "A payment screenshot is required." };

  const supabase = await createServiceClient();
  const ip = clientIp(await headers());
  const access = await hostedPayAllowed(supabase, "claim", ip, ref.data.token);
  if (access === "limited") return { success: false, error: TOO_MANY };
  if (access === "unavailable") return { success: false, error: TRY_AGAIN };

  const read = await loadHostedPayment(supabase, ref.data.id, ref.data.token);
  if (!read.ok)
    return {
      success: false,
      error: read.reason === "not_found" ? INVALID_LINK : TRY_AGAIN,
    };

  const refused = await bookingRefusal(supabase, read.row);
  if (refused) return refused;

  // Re-checked here because the page may have rendered before the deadline.
  if (isHostedExpired(read.row.status, read.row.expires_at))
    return { success: false, error: EXPIRED, expired: true };

  const files = formData.getAll("proof");
  if (files.length !== 1 || typeof files[0] === "string")
    return { success: false, error: "A payment screenshot is required." };
  const proof = await readProofFile(files[0]);
  if (!proof.ok) return { success: false, error: proofError(proof.status) };

  const outcome = await claimTransaction(supabase, read.row, proof.proof, {
    kitSlug: read.row.kit_slug,
    detail: { via: "pay_page" },
  });
  if (!outcome.ok || outcome.row.status === "pending")
    return { success: false, error: TRY_AGAIN };

  revalidatePath("/dashboard", "layout");
  return { success: true, returnUrl: read.payment.returnUrl };
}

/**
 * What the open pay page polls: has this payment been claimed or confirmed
 * yet, by any route. Null when the link is not valid, the call was rate
 * limited, or the database could not be read; the page then simply asks
 * again later.
 */
export async function getHostedPaymentStatus(
  id: unknown,
  token: unknown,
): Promise<HostedPaymentStatus | null> {
  const ref = hostedPayRefSchema.safeParse({ id, token });
  if (!ref.success || !isWellFormedHostedRef(ref.data.id, ref.data.token))
    return null;

  const supabase = await createServiceClient();
  const ip = clientIp(await headers());
  const access = await hostedPayAllowed(supabase, "status", ip, ref.data.token);
  if (access !== "allowed") return null;

  const read = await loadHostedPayment(supabase, ref.data.id, ref.data.token);
  if (!read.ok) return null;
  const booking = await readHostedBookingState(supabase, read.row);
  if (booking === "unavailable") return null;
  if (booking === "cancelled")
    return { status: read.payment.status, returnUrl: null, cancelled: true };
  return { status: read.payment.status, returnUrl: read.payment.returnUrl };
}
