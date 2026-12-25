"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { CopyButton } from "@merqo/ui";
import { Button } from "@merqo/ui/primitives";

import { toastText } from "../toast-text";
import { createPaymentLinkAction } from "./pay-link-actions";

const FAILED = "Could not create the payment link. Try again.";

/** `path` is null for a payment that has no hosted pay page yet. */
export function PaymentLink({
  bookingId,
  transactionId,
  label,
  path,
}: {
  bookingId: string;
  transactionId: string;
  label: string;
  path: string | null;
}) {
  const [pending, start] = useTransition();
  const kind = label.toLowerCase();

  if (path === null) {
    return (
      <Button
        variant="outline"
        className="mt-3 min-h-11 w-full rounded-xl print:hidden"
        disabled={pending}
        aria-label={pending ? undefined : `Create payment link: ${kind}`}
        onClick={() =>
          start(async () => {
            try {
              const result = await createPaymentLinkAction(
                bookingId,
                transactionId,
              );
              if (result.status === "error")
                toast.error(toastText(result.message ?? FAILED));
            } catch {
              toast.error(toastText(FAILED));
            }
          })
        }
      >
        {pending ? "Creating…" : "Create payment link"}
      </Button>
    );
  }
  return (
    // CopyButton wraps its button in an inline-flex span, hence the [&>span].
    <div className="mt-3 space-y-1 print:hidden [&>span]:w-full">
      {/* CopyButton takes a static value, so the origin is read at render;
          the guard covers the server pass, where the value is never copied. */}
      <CopyButton
        value={
          typeof window === "undefined" ? "" : window.location.origin + path
        }
        label="Copy payment link"
        aria-label={`Copy payment link: ${kind}`}
        className="min-h-11 w-full rounded-xl"
        onCopied={() => toast.success("Payment link copied")}
        onError={() => toast.error("Could not copy the payment link")}
      />
      <p className="text-xs text-muted-foreground">
        Send this link to your customer.
      </p>
    </div>
  );
}
