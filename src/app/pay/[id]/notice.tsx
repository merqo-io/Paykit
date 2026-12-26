export const EXPIRED_NOTICE = {
  title: "This order has expired",
  detail:
    "The stall stopped holding this order. Do not pay for it. Ask the stall to place it again.",
} as const;

export const CANCELLED_NOTICE = {
  title: "This booking was cancelled",
  detail: "Do not pay. If you already paid, contact the seller.",
} as const;

// Claimed means the customer's word only, so this must not read as finished:
// the seller can still decline, and the open page is how the customer hears.
export function claimedNotice(sellerName: string | null, stale = false) {
  const next = "Keep this page open to see the answer.";
  return {
    title: "Checking your payment",
    detail: `${sellerName ?? "The seller"} has been told and is checking. This page updates by itself.`,
    next: stale
      ? `${next} If this page does not change, refresh it or ask the seller.`
      : next,
  };
}

export function confirmedNotice(sellerName: string | null) {
  return {
    title: "Payment received",
    detail: `${sellerName ?? "The seller"} received your payment. You can close this page.`,
    next: `Need a receipt or something looks wrong? Ask ${sellerName ?? "the seller"}.`,
  };
}

/**
 * The one full-width message the pay page shows when there is no payment to
 * act on (claimed, confirmed, declined after expiry, expired, cancelled, too many tries, could not load, link not valid).
 * `next` is the buyer's next step when the detail alone doesn't give one. The
 * caller supplies the surrounding `main`.
 */
export function Notice({
  title,
  detail,
  next,
}: {
  title: string;
  detail: string;
  next?: string;
}) {
  return (
    <section className="mx-auto flex max-w-sm flex-col gap-2 px-5 py-8 break-words">
      <h1 className="font-display text-xl font-semibold text-balance">
        {title}
      </h1>
      <p className="text-base text-muted-foreground">{detail}</p>
      {next && <p className="text-base">{next}</p>}
    </section>
  );
}

export function declineCopy(sellerName: string | null) {
  return {
    title: `${sellerName ?? "The seller"} could not confirm your payment.`,
    paid: `Already paid? Do not pay again. Show ${sellerName ?? "the seller"} the payment in your bank app`,
  };
}

// An expired order takes no new claim, but the plain expired notice says "do
// not pay", which misleads someone who already has.
export function DeclinedExpiredNotice({
  sellerName,
}: {
  sellerName: string | null;
}) {
  const { title, paid } = declineCopy(sellerName);
  return (
    <div role="alert">
      <Notice
        title={title}
        detail={`${paid}.`}
        next={`This order has expired. Talk to ${sellerName ?? "the seller"}.`}
      />
    </div>
  );
}
