"use client";

import { useEffect, useState } from "react";
import QRCode from "react-qr-code";
import { Money } from "@merqo/ui";
import type { TxStatus } from "@/lib/types";
import { DoneNotice } from "../confirm/done-notice";
import { ResolveButtons } from "../confirm/resolve-buttons";
import { counterStatusAction } from "./actions";

const POLL_MS = 3000;

export function CounterView({
  transactionId,
  payload,
  amountCents,
  orderRef,
  initialStatus,
  returnTo,
}: {
  transactionId: string;
  payload: string;
  amountCents: number;
  orderRef: string;
  initialStatus: TxStatus;
  returnTo?: string;
}) {
  const [status, setStatus] = useState<TxStatus>(initialStatus);

  useEffect(() => {
    if (status !== "pending" && status !== "claimed") return;
    const timer = setInterval(async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const next = await counterStatusAction(transactionId);
        if (next) setStatus(next);
        else clearInterval(timer);
      } catch {
        clearInterval(timer);
      }
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [status, transactionId]);

  return (
    <div className="mx-auto flex w-full max-w-md flex-col items-center gap-5 py-4">
      <p className="text-5xl font-semibold">
        <Money cents={amountCents} />
      </p>
      <p className="text-muted-foreground">Order {orderRef}</p>
      <div className="w-full rounded-xl bg-white p-4">
        <QRCode
          value={payload}
          className="h-auto w-full"
          viewBox="0 0 256 256"
        />
      </div>
      {status === "confirmed" && (
        <DoneNotice message="Payment received." backTo={returnTo} />
      )}
      {(status === "pending" || status === "claimed") && (
        <div className="w-full space-y-3">
          <p role="status" className="text-center text-muted-foreground">
            {status === "claimed"
              ? "Customer says they paid."
              : "Waiting for payment."}
          </p>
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
