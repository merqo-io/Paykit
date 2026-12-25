"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { AsyncSubmitButton, FormError } from "@merqo/ui";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  Button,
} from "@merqo/ui/primitives";

import { removeCustomerDetailsAction } from "../privacy-actions";

export function RemoveCustomerDetailsDialog({
  bookingId,
  warnRefund,
  warnReason,
}: {
  bookingId: string;
  /** A received payment is not fully refunded, or that could not be checked. */
  warnRefund: boolean;
  /** A typed refund reason stays, and may name the customer. */
  warnReason: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function onConfirm() {
    setError(null);
    start(async () => {
      const result = await removeCustomerDetailsAction(bookingId);
      if (result.status === "error") {
        setError(result.message ?? "Could not remove the details. Try again.");
        return;
      }
      toast.success("Customer details removed");
      setOpen(false);
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setError(null);
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="rounded-xl">
          Remove customer details
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Remove customer details?</DialogTitle>
          <DialogDescription>This can&rsquo;t be undone.</DialogDescription>
        </DialogHeader>
        <div className="space-y-2 text-sm">
          <p>
            Removed: name, phone, the linked inquiry&rsquo;s message and payment
            screenshots.
          </p>
          <p>
            Kept for tax records: amounts, dates, payments and any refunds. A
            cancellation reason you typed stays too.
          </p>
          {warnRefund && (
            <p className="font-medium text-destructive">
              Refund first if you still need to contact this customer.
            </p>
          )}
          {warnReason && (
            <p className="text-muted-foreground">
              Refund reasons you typed stay and may contain personal details.
            </p>
          )}
        </div>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            onConfirm();
          }}
        >
          {error && <FormError message={error} />}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              className="rounded-xl"
              onClick={() => setOpen(false)}
            >
              Keep details
            </Button>
            <AsyncSubmitButton
              pending={pending}
              pendingChildren="Removing…"
              className="rounded-xl bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Remove details
            </AsyncSubmitButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
