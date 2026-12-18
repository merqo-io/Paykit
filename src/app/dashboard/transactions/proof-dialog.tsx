"use client";

import { useState, useTransition } from "react";
import { FormError } from "@merqo/ui";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@merqo/ui/primitives";

import { amountHint, amountHintTone } from "@/lib/amount-hint";
import { loadPaymentProofAction, type ProofState } from "./actions";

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
  const hint = evidence ? amountHint(evidence.signals.amount_match) : null;
  const hintTone = evidence
    ? amountHintTone(evidence.signals.amount_match)
    : null;
  const duplicate = evidence?.signals.duplicate_of;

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
          {pending && <p className="text-sm text-muted-foreground">Loading…</p>}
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
          {evidence && (
            <div className="space-y-1 text-sm">
              {hint && <p className={hintTone ?? undefined}>{hint}</p>}
              {duplicate && (
                <p className="text-destructive">
                  Same screenshot as another payment: {duplicate.order_ref}
                </p>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
