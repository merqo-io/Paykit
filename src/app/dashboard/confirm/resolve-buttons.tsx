"use client";

import { useState, useTransition } from "react";
import { FormError } from "@merqo/ui";
import { Button } from "@merqo/ui/primitives";
import { resolvePaymentAction, type ResolveState } from "./actions";
import { DoneNotice } from "./done-notice";

function AcceptCheck({
  warning,
  onAccept,
  onBack,
}: {
  warning: string;
  onAccept: () => void;
  onBack: () => void;
}) {
  return (
    <div className="space-y-3">
      <p role="alert" className="text-center text-base font-medium">
        {warning} Accepting can&rsquo;t be undone.
      </p>
      <Button size="lg" className="h-14 w-full text-lg" onClick={onAccept}>
        Yes, accept payment
      </Button>
      <Button
        size="lg"
        variant="outline"
        className="h-14 w-full text-lg"
        onClick={onBack}
      >
        Go back
      </Button>
    </div>
  );
}

function ResolvedNotice({
  accepted,
  returnTo,
  doneLink,
}: {
  accepted: boolean;
  returnTo?: string;
  doneLink?: { href: string; label: string };
}) {
  return (
    <DoneNotice
      message={
        accepted
          ? "Payment accepted."
          : "Payment declined. The customer can try again."
      }
      backTo={returnTo ?? doneLink?.href}
      backLabel={returnTo ? undefined : doneLink?.label}
      tone={accepted ? "success" : "neutral"}
    />
  );
}

export function ResolveButtons({
  transactionId,
  canDecline,
  returnTo,
  acceptLabel = "Accept payment",
  acceptWarning,
  doneLink,
}: {
  transactionId: string;
  canDecline: boolean;
  returnTo?: string;
  acceptLabel?: string;
  /** Why this payment looks unproven; when set, accepting takes a second tap. */
  acceptWarning?: string;
  /** Where the done notice leads when there is no `returnTo`. */
  doneLink?: { href: string; label: string };
}) {
  const [state, setState] = useState<ResolveState | null>(null);
  const [pending, startTransition] = useTransition();
  const [asking, setAsking] = useState(false);

  function run(decision: "confirm" | "decline") {
    setAsking(false);
    startTransition(async () => {
      setState(await resolvePaymentAction(transactionId, decision, returnTo));
    });
  }

  if (state?.status === "done") {
    return (
      <ResolvedNotice
        accepted={state.outcome === "confirmed"}
        returnTo={returnTo}
        doneLink={doneLink}
      />
    );
  }

  if (asking && acceptWarning) {
    return (
      <AcceptCheck
        warning={acceptWarning}
        onAccept={() => run("confirm")}
        onBack={() => setAsking(false)}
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
        aria-busy={pending || undefined}
        onClick={() => (acceptWarning ? setAsking(true) : run("confirm"))}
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
