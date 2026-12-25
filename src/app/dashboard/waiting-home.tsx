"use client";

import Link from "next/link";
import { formatMoney, StatTile } from "@merqo/ui";
import { useHomeWaiting } from "./waiting-provider";
import { LOAD_FAILED } from "./waiting-reading";

type ServerRead = {
  /** Home's own server read; both are null when it failed. */
  count: number | null;
  cents: number | null;
  readAt: number;
};

function caption(count: number | null): string {
  if (count === null) return LOAD_FAILED;
  if (count === 0) return "Nothing to confirm right now.";
  const noun = count === 1 ? "payment" : "payments";
  return `${count} ${noun} marked paid by customers`;
}

export function WaitingTile({ count, cents, readAt }: ServerRead) {
  const waiting = useHomeWaiting(count, cents, readAt);
  return (
    <StatTile
      label="Waiting for you to confirm"
      value={waiting.cents === null ? "—" : formatMoney(waiting.cents)}
      caption={caption(waiting.count)}
      card
    />
  );
}

export function WaitingLink({ count, cents, readAt }: ServerRead) {
  const waiting = useHomeWaiting(count, cents, readAt);
  // An unread queue may hold payments, so only a known count changes the link.
  const hasWaiting = waiting.count !== null && waiting.count > 0;
  return (
    <Link
      href={
        hasWaiting
          ? "/dashboard/transactions?status=claimed"
          : "/dashboard/transactions"
      }
      className="mt-4 inline-block text-sm underline underline-offset-4"
    >
      {hasWaiting ? "Review these payments" : "View payments"}
    </Link>
  );
}
