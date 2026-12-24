"use client";

import { useDeferredValue, useState, useTransition } from "react";
import { FormError, LiveRegion } from "@merqo/ui";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@merqo/ui/primitives";

import {
  amountHint,
  amountHintTone,
  DUPLICATE_UNCHECKED_WARNING,
} from "@/lib/amount-hint";
import { loadPaymentProofAction, type ProofState } from "./actions";

function EvidenceNotes({
  proof,
}: {
  proof: Extract<ProofState, { status: "ok" }>;
}) {
  const { amount_match, duplicate_of } = proof.evidence.signals;
  const hint = amountHint(amount_match);
  return (
    <div aria-hidden="true" className="space-y-1 text-sm">
      {hint && (
        <p className={amountHintTone(amount_match) ?? undefined}>{hint}</p>
      )}
      {duplicate_of && (
        <p className="text-destructive">
          Same screenshot as another payment: {duplicate_of.order_ref}
        </p>
      )}
      {proof.duplicateUnchecked && (
        <p className="text-warning">{DUPLICATE_UNCHECKED_WARNING}</p>
      )}
    </div>
  );
}

function announcement(pending: boolean, state: ProofState | null): string {
  if (pending) return "Loading…";
  // A failed load is announced by FormError's own alert.
  if (state?.status !== "ok") return "";
  const { amount_match, duplicate_of } = state.evidence.signals;
  return [
    "Screenshot loaded",
    amountHint(amount_match),
    duplicate_of &&
      `Same screenshot as another payment: ${duplicate_of.order_ref}`,
    state.duplicateUnchecked && DUPLICATE_UNCHECKED_WARNING,
  ]
    .filter(Boolean)
    .join(". ")
    .replaceAll("..", ".");
}

// The region mounts with the dialog, so it starts empty and takes its text in
// the next render: one inserted already filled is often not announced.
function Announcer({ message }: { message: string }) {
  return <LiveRegion message={useDeferredValue(message, "")} />;
}

export function ProofDialog({ transactionId }: { transactionId: string }) {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<ProofState | null>(null);
  const [pending, startTransition] = useTransition();

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (!next) {
      setState(null);
      return;
    }
    startTransition(async () => {
      setState(await loadPaymentProofAction(transactionId));
    });
  }

  const evidence = state?.status === "ok" ? state.evidence : null;
  return (
    <>
      <Button
        variant="outline"
        size="sm"
        onClick={() => handleOpenChange(true)}
      >
        View screenshot
      </Button>
      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Payment screenshot</DialogTitle>
            <DialogDescription>
              Uploaded by the customer. Check it against your bank before you
              confirm.
            </DialogDescription>
          </DialogHeader>
          <Announcer message={announcement(pending, state)} />
          {/* Visible copies of what the region says are hidden from screen
              readers, so nothing is read twice. */}
          {pending && (
            <p aria-hidden="true" className="text-sm text-muted-foreground">
              Loading…
            </p>
          )}
          {state?.status === "error" && <FormError message={state.message} />}
          {evidence?.proof_url && (
            // eslint-disable-next-line @next/next/no-img-element -- short-lived signed storage URL, not optimisable by next/image
            <img
              src={evidence.proof_url}
              alt="Customer payment screenshot"
              referrerPolicy="no-referrer"
              className="max-h-[60vh] w-full rounded-md border border-border object-contain"
            />
          )}
          {state?.status === "ok" && <EvidenceNotes proof={state} />}
        </DialogContent>
      </Dialog>
    </>
  );
}
