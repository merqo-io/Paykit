"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { AsyncSubmitButton, FormError, formatMoney } from "@merqo/ui";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  Button,
  Label,
  Textarea,
} from "@merqo/ui/primitives";

import { cancelBookingAction } from "../actions";
import { MoneyField } from "../field";
import type { Transaction } from "@/lib/types";

// A refund only makes sense against a single, unambiguous transaction — if
// both deposit and balance are already confirmed, this dialog doesn't try
// to guess which one; the vendor can still file a refund per-transaction
// from the transactions page's own existing refund action.
function refundableTransaction(
  depositTx: Transaction | null,
  balanceTx: Transaction | null,
): Transaction | null {
  const confirmed = [depositTx, balanceTx].filter(
    (tx): tx is Transaction => tx?.status === "confirmed",
  );
  return confirmed.length === 1 ? confirmed[0] : null;
}

/** The refund part of the dialog, shown when exactly one payment can be refunded. */
function RefundSection({
  isPro,
  leftCents,
  value,
  error,
  onChange,
}: {
  isPro: boolean;
  /** Null when the refunded totals could not be read. */
  leftCents: number | null;
  value: string;
  error: string | null;
  onChange: (value: string) => void;
}) {
  if (!isPro) {
    return (
      <p
        id="cancel_refund_hint"
        className="rounded-xl border border-dashed p-3 text-sm text-muted-foreground"
      >
        Refund tracking comes with Pro.{" "}
        <Link href="/dashboard/plan" className="underline underline-offset-4">
          See plans
        </Link>
        . You can still cancel this booking.
      </p>
    );
  }
  if (leftCents === null) {
    return (
      <p className="text-sm text-muted-foreground">
        Refunds could not load, so a refund cannot be added here. You can still
        cancel this booking.
      </p>
    );
  }
  if (leftCents === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        This payment is already fully refunded.
      </p>
    );
  }
  return (
    <MoneyField
      id="cancel_refund_amount"
      label="Refund amount (optional)"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder="0.00"
      hint={`Up to ${formatMoney(leftCents)}`}
      error={error}
    />
  );
}

export function CancelBookingDialog({
  bookingId,
  depositTx = null,
  balanceTx = null,
  isPro = true,
  refundedCents = {},
}: {
  bookingId: string;
  depositTx?: Transaction | null;
  balanceTx?: Transaction | null;
  /** Refund tracking is Pro-gated; free vendors see a hint instead. */
  isPro?: boolean;
  /** Cents already refunded, per transaction id; null when they could not be read. */
  refundedCents?: Record<string, number> | null;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [refundAmount, setRefundAmount] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [amountError, setAmountError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const refundTx = refundableTransaction(depositTx, balanceTx);
  // With the totals unread, how much is left is unknown, so none is offered.
  const refundUnknown = refundedCents === null;
  const refundLeftCents =
    refundTx && !refundUnknown
      ? Math.max(refundTx.amount_cents - (refundedCents[refundTx.id] ?? 0), 0)
      : 0;

  function onConfirm() {
    setError(null);
    setAmountError(null);
    const wantsRefund =
      refundLeftCents > 0 && isPro && refundAmount.trim() !== "";
    // Validated as cents: a sum that rounds to nothing would be dropped unsaved.
    const amountCents = Math.round(Number(refundAmount) * 100);
    if (wantsRefund && !(Number.isFinite(amountCents) && amountCents >= 1)) {
      setAmountError("Enter an amount greater than 0.");
      return;
    }
    if (wantsRefund && amountCents > refundLeftCents) {
      setAmountError(
        `The most you can refund is ${formatMoney(refundLeftCents)}.`,
      );
      return;
    }
    start(async () => {
      const refund =
        refundTx && wantsRefund
          ? { transactionId: refundTx.id, amountCents }
          : undefined;
      const result = refund
        ? await cancelBookingAction(bookingId, reason, refund)
        : await cancelBookingAction(bookingId, reason);
      if (result.status === "error") {
        setError(result.message ?? "Could not cancel the booking. Try again.");
        return;
      }
      toast.success(result.message ?? "Booking cancelled");
      setReason("");
      setRefundAmount("");
      setOpen(false);
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="rounded-xl">
          Cancel booking
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Cancel this booking?</DialogTitle>
          <DialogDescription>
            This only marks the booking cancelled. It never changes the status
            of any payment already made.
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          // Enter in a text field would otherwise submit a half-typed refund
          // amount; only an explicit tap on the confirm button may cancel.
          onKeyDown={(e) => {
            if (e.key === "Enter" && e.target instanceof HTMLInputElement) {
              e.preventDefault();
            }
          }}
          onSubmit={(e) => {
            e.preventDefault();
            onConfirm();
          }}
        >
          <div className="space-y-2">
            <Label htmlFor="cancel_reason">Reason (optional)</Label>
            <Textarea
              id="cancel_reason"
              className="rounded-xl shadow-none"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>
          {refundTx && (
            <RefundSection
              isPro={isPro}
              leftCents={refundUnknown ? null : refundLeftCents}
              value={refundAmount}
              error={amountError}
              onChange={(value) => {
                setRefundAmount(value);
                setAmountError(null);
              }}
            />
          )}
          {error && <FormError message={error} />}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              className="rounded-xl"
              onClick={() => setOpen(false)}
            >
              Keep booking
            </Button>
            <AsyncSubmitButton
              pending={pending}
              pendingChildren="Cancelling…"
              className="rounded-xl bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Confirm cancellation
            </AsyncSubmitButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
