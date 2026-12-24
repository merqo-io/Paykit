import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
// eslint-disable-next-line no-restricted-imports -- anonymous customer flow; the pay token or public form id is the credential
import { createServiceClient } from "@/lib/supabase/server";
import {
  hostedPayAllowed,
  isWellFormedHostedRef,
  loadHostedPayment,
  wasDeclinedByVendor,
} from "@/lib/hosted-pay";
import {
  readHostedBookingState,
  type HostedBookingState,
} from "@/lib/hosted-booking";
import { isHostedExpired } from "@/lib/hosted-expiry";
import { clientIp } from "@/lib/rate-limit";
import {
  CANCELLED_NOTICE,
  confirmedNotice,
  DeclinedExpiredNotice,
  EXPIRED_NOTICE,
  Notice,
} from "./notice";
import { PayPanel } from "./pay-panel";

interface Props {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ k?: string | string[] }>;
}

export const dynamic = "force-dynamic";

// The link is a customer's own: keep it out of search results, and out of
// the Referer header of anything the page links to.
export const metadata: Metadata = {
  title: "Pay",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

function PageNotice(props: { title: string; detail: string; next?: string }) {
  return (
    <main>
      <Notice {...props} />
    </main>
  );
}

function RetryNotice({ booking = false }: { booking?: boolean }) {
  return (
    <PageNotice
      title="Could not load payment"
      detail="Refresh this page in a moment. If you have already paid, do not pay again."
      next={
        booking
          ? "Still not loading? Contact the seller."
          : "Still not loading? Ask the stall to show a new QR."
      }
    />
  );
}

// What replaces the payment when its booking does not allow collecting it.
function bookingNotice(state: HostedBookingState) {
  if (state === "unavailable") return <RetryNotice booking />;
  if (state === "cancelled") return <PageNotice {...CANCELLED_NOTICE} />;
  return null;
}

// The expired notice says "do not pay", which is wrong for someone whose
// payment was declined, so it is not shown while that is unknown.
function ExpiredOrder({
  declined,
  sellerName,
}: {
  declined: boolean | null;
  sellerName: string | null;
}) {
  if (declined === null) return <RetryNotice />;
  if (!declined) return <PageNotice {...EXPIRED_NOTICE} />;
  return (
    <main>
      <DeclinedExpiredNotice sellerName={sellerName} />
    </main>
  );
}

/**
 * The hosted pay page: where a calling kit sends its customer to pay. Public,
 * with no sign-in. The `k` token in the link is the whole authorization, so
 * a transaction id by itself opens nothing, and every way of not having the
 * right token gets the same 404.
 */
export default async function PayPage({ params, searchParams }: Props) {
  const { id } = await params;
  const { k } = await searchParams;
  if (typeof k !== "string" || !isWellFormedHostedRef(id, k)) notFound();

  const supabase = await createServiceClient();
  const ip = clientIp(await headers());
  const access = await hostedPayAllowed(supabase, "view", ip, k);
  if (access === "limited")
    return (
      <PageNotice
        title="Too many tries"
        detail="This page was opened too many times."
        next="Wait a minute, then refresh it."
      />
    );
  if (access === "unavailable") return <RetryNotice />;

  const read = await loadHostedPayment(supabase, id, k);
  if (!read.ok) {
    if (read.reason === "not_found") notFound();
    return <RetryNotice />;
  }

  const { payment } = read;
  if (payment.status !== "pending") {
    if (payment.returnUrl) redirect(payment.returnUrl);
    if (payment.status === "confirmed")
      return <PageNotice {...confirmedNotice(payment.sellerName)} />;
  }

  const blocked = bookingNotice(
    await readHostedBookingState(supabase, read.row),
  );
  if (blocked) return blocked;

  const declined =
    payment.status === "pending"
      ? await wasDeclinedByVendor(supabase, payment.id)
      : false;

  if (isHostedExpired(payment.status, payment.expiresAt))
    return <ExpiredOrder declined={declined} sellerName={payment.sellerName} />;

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col px-5 py-6">
      <PayPanel
        id={payment.id}
        token={k}
        title={payment.title}
        sellerName={payment.sellerName}
        amountCents={payment.amountCents}
        expiresAt={payment.expiresAt}
        view={payment.view}
        // A claimed payment keeps the live panel, so a reload still hears
        // the seller's answer.
        initialClaimed={payment.status === "claimed" || undefined}
        initialDeclined={declined || undefined}
      />
    </main>
  );
}
