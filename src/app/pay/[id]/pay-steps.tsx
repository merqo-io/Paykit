"use client";

import {
  useState,
  type ChangeEvent,
  type ReactNode,
  type RefObject,
} from "react";
import QRCode from "react-qr-code";
import { Check, Download, ImageUp } from "lucide-react";
import { FormError } from "@merqo/ui";
import { Button, buttonVariants, cn } from "@merqo/ui/primitives";

import type { HostedPayment } from "@/lib/hosted-pay";
import { payNowProxyType } from "@/lib/payments/tlv";

const PROOF_ERROR_ID = "payment-proof-error";

export interface Proof {
  file: File;
  // Null where the browser cannot make one; the file name still shows.
  previewUrl: string | null;
}

function InlineError({ id, message }: { id?: string; message: string }) {
  return <FormError id={id} message={message} className="text-center" />;
}

function ImageQr({ url }: { url: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <p
        role="alert"
        className="mx-auto max-w-xs text-center text-base text-muted-foreground"
      >
        Could not load the payment QR. Check your connection and refresh, or ask
        the seller to show their QR.
      </p>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- seller-supplied QR URL, host unknown to next/image
    <img
      src={url}
      alt="Payment QR"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="mx-auto w-44 rounded-2xl border border-border"
    />
  );
}

// One numbered step of the three. The number is decoration for sighted
// customers; a screen reader hears "Step 2, done:" from the hidden text.
export function Step({
  n,
  title,
  done = false,
  children,
}: {
  n: number;
  title: string;
  done?: boolean;
  children: ReactNode;
}) {
  return (
    <li className="space-y-3">
      <h2 className="flex items-center gap-2 text-base font-semibold">
        <span
          aria-hidden
          className={cn(
            "flex size-7 shrink-0 items-center justify-center rounded-full border text-base",
            done
              ? "border-success bg-success text-background"
              : "border-border text-muted-foreground",
          )}
        >
          {done ? <Check className="size-4" /> : n}
        </span>
        <span className="sr-only">{`Step ${n}${done ? ", done" : ""}:`}</span>{" "}
        {title}
      </h2>
      {children}
    </li>
  );
}

export function ProofSummary({ proof }: { proof: Proof }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-border bg-card p-2">
      {proof.previewUrl && (
        // eslint-disable-next-line @next/next/no-img-element -- local blob preview
        <img
          src={proof.previewUrl}
          alt=""
          className="h-14 w-11 shrink-0 rounded-md object-cover"
        />
      )}
      <div className="min-w-0 text-left">
        <p className="text-base font-semibold">Screenshot attached</p>
        <p className="truncate text-base text-muted-foreground">
          {proof.file.name}
        </p>
      </div>
    </div>
  );
}

export function ProofUpload({
  proof,
  photoError,
  highlighted,
  inputRef,
  onChange,
}: {
  proof: Proof | null;
  photoError: string | null;
  highlighted: boolean;
  inputRef: RefObject<HTMLInputElement | null>;
  onChange: (e: ChangeEvent<HTMLInputElement>) => void;
}) {
  return (
    <>
      {/* A real file input, hidden from sight and reached through its
          label, so the phone offers the photo library as well as the
          camera: a payment made on this phone is a saved screenshot. */}
      <input
        ref={inputRef}
        id="payment-proof"
        type="file"
        accept="image/*"
        onChange={onChange}
        aria-invalid={photoError ? true : undefined}
        aria-describedby={photoError ? PROOF_ERROR_ID : undefined}
        className="peer sr-only"
      />
      <label
        htmlFor="payment-proof"
        className={cn(
          buttonVariants({ variant: highlighted ? "default" : "outline" }),
          "h-12 w-full cursor-pointer rounded-lg text-base peer-focus-visible:ring-[3px] peer-focus-visible:ring-ring",
        )}
      >
        <ImageUp className="size-4" aria-hidden />
        {proof ? "Upload a different screenshot" : "Upload payment screenshot"}
      </label>
      {photoError && <InlineError id={PROOF_ERROR_ID} message={photoError} />}
    </>
  );
}

// Step 1: the payment code. A PayNow QR the customer can save, the seller's
// own QR image, or a link that opens the seller's payment page.
export function PayCode({
  view,
  qrWrapperRef,
  saving,
  saveError,
  onSave,
  highlighted,
}: {
  view: NonNullable<HostedPayment["view"]>;
  qrWrapperRef: RefObject<HTMLDivElement | null>;
  saving: boolean;
  saveError: string | null;
  onSave: () => void;
  highlighted: boolean;
}) {
  if (view.type === "image") return <ImageQr url={view.url} />;
  if (view.type === "link") {
    return (
      <Button
        asChild
        variant={highlighted ? "default" : "outline"}
        className="h-12 w-full rounded-lg text-base"
      >
        <a href={view.url} target="_blank" rel="noopener noreferrer">
          {view.label}
        </a>
      </Button>
    );
  }
  return (
    <>
      {/* True white in dark mode too: scanners need the QR contrast. */}
      <div
        ref={qrWrapperRef}
        className="mx-auto w-fit rounded-2xl border border-border bg-white p-4"
      >
        <QRCode value={view.payload} size={220} title="PayNow QR code" />
      </div>
      <Button
        variant="outline"
        className="mx-auto flex h-12 w-fit items-center gap-2 rounded-lg text-base"
        disabled={saving}
        aria-busy={saving || undefined}
        onClick={onSave}
      >
        <Download className="size-4" aria-hidden />
        {saving ? "Saving…" : "Save QR image"}
      </Button>
      {saveError && <InlineError message={saveError} />}
      <p className="mx-auto max-w-xs text-center text-base text-muted-foreground">
        On this phone? Save the QR, then open your banking app and scan it from
        your photos.
      </p>
      {payNowProxyType(view.payload) === "mobile" && (
        <p className="mx-auto max-w-xs text-center text-base text-muted-foreground">
          Scan with your bank app (DBS, UOB, OCBC, PayLah!). Google Pay may not
          accept this QR.
        </p>
      )}
    </>
  );
}

// Step 3: the claim. Filled once a screenshot is attached, and reads
// "Sending…" while the claim is on its way.
export function ClaimControls({
  busy,
  ready,
  claimError,
  onSubmit,
}: {
  busy: boolean;
  ready: boolean;
  claimError: string | null;
  onSubmit: () => void;
}) {
  return (
    <div className="space-y-2">
      <Button
        variant={ready ? "default" : "outline"}
        className="h-12 w-full rounded-lg text-base"
        disabled={busy}
        aria-busy={busy || undefined}
        onClick={onSubmit}
      >
        {busy ? "Sending…" : "I've paid"}
      </Button>
      {claimError && <InlineError message={claimError} />}
      <p className="text-center text-base text-muted-foreground">
        The seller checks your screenshot, then you go back to your order.
      </p>
    </div>
  );
}
