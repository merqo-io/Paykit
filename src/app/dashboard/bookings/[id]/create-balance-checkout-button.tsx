"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@merqo/ui/primitives";

import { createBalanceCheckoutAction } from "../actions";
import { toastText } from "../toast-text";
import { PaymentSetupLink } from "../payment-setup-link";

export function CreateBalanceCheckoutButton({
  bookingId,
}: {
  bookingId: string;
}) {
  const [pending, start] = useTransition();

  function onClick() {
    start(async () => {
      const result = await createBalanceCheckoutAction(bookingId);
      if (result.status === "error") {
        toast.error(
          toastText(
            result.message ??
              "Could not create the balance payment. Try again.",
          ),
          result.needsSetup
            ? { description: <PaymentSetupLink />, duration: 10_000 }
            : undefined,
        );
        return;
      }
      toast.success("Balance payment created");
    });
  }

  return (
    <Button size="sm" disabled={pending} onClick={onClick}>
      {pending ? "Creating…" : "Create balance payment"}
    </Button>
  );
}
