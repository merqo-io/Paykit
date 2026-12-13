"use client";

import { useState } from "react";
import Link from "next/link";
import QRCode from "react-qr-code";
import { Money, usePolling } from "@merqo/ui";
import { Button } from "@merqo/ui/primitives";
import type { TxStatus } from "@/lib/types";
import { DoneNotice } from "../confirm/done-notice";
import { ResolveButtons } from "../confirm/resolve-buttons";
import { counterStatusAction } from "./actions";

const POLL_MS = 3000;

// What the vendor reads under the QR while the order is open. A claim is
// the moment that needs them, so it gets the warning tone and a way to the
// screenshot; waiting stays quiet.
function OpenStatus({
  status,
  confirmHref,
}: {
  status: "pending" | "claimed";
  confirmHref?: string;
}) {
  if (status === "claimed") {
    return (
      <div
        role="status"
        className="space-y-3 rounded-lg border border-warning/40 bg-warning/12 p-4 text-center"
      >
        <p className="text-lg font-semibold text-warning">
          Customer says they paid.
        </p>
        <p className="text-base">
          Check their screenshot or your bank before you mark it paid.
        </p>
        {confirmHref && (
          <Button asChild variant="outline" size="lg" className="h-12 w-full">
            <Link href={confirmHref}>Check screenshot</Link>
          </Button>
        )}
      </div>
    );
  }
  return (
    <div role="status" className="space-y-1 text-center">
      <p className="text-lg text-muted-foreground">Waiting for payment.</p>
      <p className="text-base text-muted-foreground">
        Mark it paid only once the money shows in your bank.
      </p>
    </div>
  );
}

function UpdatesStopped() {
  return (
    <div
      role="alert"
      className="flex w-full items-center justify-between gap-3 rounded-lg border border-border p-3"
    >
      <p className="text-base">Updates stopped. Refresh to see the latest.</p>
      <Button
        variant="outline"
        className="h-11 shrink-0"
        onClick={() => window.location.reload()}
      >
        Refresh
      </Button>
    </div>
  );
}

export function CounterView({
  transactionId,
  payload,
  amountCents,
  orderRef,
  initialStatus,
  returnTo,
  confirmHref,
}: {
  transactionId: string;
  payload: string;
  amountCents: number;
  orderRef: string;
  initialStatus: TxStatus;
  returnTo?: string;
  confirmHref?: string;
}) {
  const [status, setStatus] = useState<TxStatus>(initialStatus);
  const [stalled, setStalled] = useState(false);

  // A failed poll or a lost row ends polling for good (stalled), so a
  // rejected tick is caught here instead of being retried by usePolling.
  usePolling(
    async () => {
      try {
        const next = await counterStatusAction(transactionId);
        if (next) setStatus(next);
        else setStalled(true);
      } catch {
        setStalled(true);
      }
    },
    {
      intervalMs: POLL_MS,
      enabled: (status === "pending" || status === "claimed") && !stalled,
    },
  );

  return (
    <div className="mx-auto flex w-full max-w-md flex-col items-center gap-5 py-4">
      <p className="text-5xl font-semibold">
        <Money cents={amountCents} />
      </p>
      <p className="text-muted-foreground">Order {orderRef}</p>
      {/* True white in dark mode too: scanners need the QR contrast. */}
      <div className="w-full rounded-xl bg-white p-4">
        <QRCode
          value={payload}
          className="h-auto w-full"
          viewBox="0 0 256 256"
          title={`PayNow QR for order ${orderRef}`}
        />
      </div>
      {status === "confirmed" && (
        <DoneNotice message="Payment received." backTo={returnTo} />
      )}
      {(status === "pending" || status === "claimed") && (
        <div className="w-full space-y-3">
          {stalled && <UpdatesStopped />}
          <OpenStatus status={status} confirmHref={confirmHref} />
          <ResolveButtons
            transactionId={transactionId}
            canDecline={false}
            returnTo={returnTo}
            acceptLabel="Mark paid"
          />
        </div>
      )}
    </div>
  );
}
