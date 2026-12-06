"use client";

import { useState, useTransition } from "react";
import { FormError } from "@merqo/ui";
import { Button } from "@merqo/ui/primitives";
import { resolvePaymentAction, type ResolveState } from "./actions";
import { DoneNotice } from "./done-notice";

export function ResolveButtons({
  transactionId,
  canDecline,
  returnTo,
  acceptLabel = "Accept payment",
}: {
  transactionId: string;
  canDecline: boolean;
  returnTo?: string;
  acceptLabel?: string;
}) {
  const [state, setState] = useState<ResolveState | null>(null);
  const [pending, startTransition] = useTransition();

  function run(decision: "confirm" | "decline") {
    startTransition(async () => {
      setState(await resolvePaymentAction(transactionId, decision, returnTo));
    });
  }

  if (state?.status === "done") {
    return (
      <DoneNotice
        message={
          state.outcome === "confirmed"
            ? "Payment accepted."
            : "Payment declined. The customer can try again."
        }
        backTo={returnTo}
      />
    );
  }

  return (
    <div className="space-y-3">
      {state?.status === "error" && <FormError message={state.message} />}
      <Button
        size="lg"
        className="h-14 w-full text-lg"
        disabled={pending}
        onClick={() => run("confirm")}
      >
        {acceptLabel}
      </Button>
      {canDecline && (
        <Button
          size="lg"
          variant="outline"
          className="h-14 w-full text-lg"
          disabled={pending}
          onClick={() => run("decline")}
        >
          Decline
        </Button>
      )}
    </div>
  );
}
