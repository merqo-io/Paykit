export const EXPIRED_NOTICE = {
  title: "This order has expired",
  detail:
    "The stall stopped holding this order. Do not pay for it. Ask the stall to place it again.",
} as const;

// Claimed means the customer's word only, so this must not read as finished:
// the seller can still decline, and the open page is how the customer hears.
export function claimedNotice(sellerName: string | null) {
  return {
    title: "Checking your payment",
    detail: `${sellerName ?? "The seller"} has been told and is checking. This page updates by itself.`,
    next: "Keep this page open to see the answer.",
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
 * act on (claimed, confirmed, declined after expiry, expired, too many tries, could not load, link not valid).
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
