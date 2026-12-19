export const EXPIRED_NOTICE = {
  title: "This order has expired",
  detail:
    "The stall stopped holding this order. Do not pay for it. Ask the stall to place it again.",
} as const;

/**
 * The one full-width message the pay page shows when there is no payment to
 * act on (recorded, expired, too many tries, could not load, link not valid).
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
    <section className="mx-auto flex max-w-sm flex-col gap-2 px-5 py-8">
      <h1 className="font-display text-xl font-semibold text-balance">
        {title}
      </h1>
      <p className="text-base text-muted-foreground">{detail}</p>
      {next && <p className="text-base">{next}</p>}
    </section>
  );
}
