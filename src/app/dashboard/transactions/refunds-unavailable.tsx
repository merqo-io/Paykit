/** Shown under a payment list whose refund markers could not be read. */
export function RefundsUnavailable() {
  return (
    <p role="alert" className="text-sm text-muted-foreground">
      Refunds could not load. Refresh to try again.
    </p>
  );
}
