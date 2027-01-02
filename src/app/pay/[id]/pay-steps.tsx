"use client";

import { useState, type ChangeEvent, type RefObject } from "react";
import QRCode from "react-qr-code";
import { Check, Download, ImageUp } from "lucide-react";
import { FormError } from "@merqo/ui";
import { Button, Card, buttonVariants, cn } from "@merqo/ui/primitives";

import type { HostedPayment } from "@/lib/hosted-pay";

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
      <p role="alert" className="text-center text-base text-muted-foreground">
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
      className="mx-auto w-52 max-w-full rounded-xl border border-border"
    />
  );
}

// A status role so a screen reader hears the screenshot is attached the
// moment the row appears, in place of the old "Step 2, done" heading.
export function ProofSummary({ proof }: { proof: Proof }) {
  return (
    <div
      role="status"
      className="flex items-center gap-3 rounded-xl border border-border bg-card p-2"
    >
      {proof.previewUrl && (
        // eslint-disable-next-line @next/next/no-img-element -- local blob preview
        <img
          src={proof.previewUrl}
          alt=""
          className="h-12 w-9 shrink-0 rounded-md object-cover"
        />
      )}
      <div className="min-w-0 flex-1 text-left">
        <p className="text-base font-semibold">Screenshot attached</p>
        <p className="truncate text-[13px] text-muted-foreground">
          {proof.file.name}
        </p>
      </div>
      <Check
        className="mr-1 size-5 shrink-0 text-success"
        aria-hidden
        strokeWidth={3}
      />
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
  let uploadVariant: "default" | "ghost" | "outline" = "outline";
  if (highlighted) uploadVariant = "default";
  else if (proof) uploadVariant = "ghost";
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
          buttonVariants({ variant: uploadVariant }),
          "h-11 w-full cursor-pointer rounded-lg text-base peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-background",
        )}
      >
        <ImageUp className="size-4" aria-hidden />
        {proof ? "Upload a different screenshot" : "Upload payment screenshot"}
      </label>
      {photoError && <InlineError id={PROOF_ERROR_ID} message={photoError} />}
    </>
  );
}

// The payment code: a PayNow QR the customer can save, the seller's own QR
// image, or a link that opens the seller's payment page.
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
  if (view.type === "link") {
    return (
      <Button
        asChild
        variant={highlighted ? "default" : "outline"}
        className="h-11 w-full rounded-lg text-base"
      >
        <a href={view.url} target="_blank" rel="noopener noreferrer">
          {view.label}
        </a>
      </Button>
    );
  }
  if (view.type === "image") {
    return (
      <Card className="items-center gap-0 p-4">
        <ImageQr url={view.url} />
      </Card>
    );
  }
  return (
    <Card className="items-center gap-3 p-4">
      {/* True white in dark mode too: scanners need the QR contrast. */}
      <div
        ref={qrWrapperRef}
        className="w-fit rounded-xl border border-border bg-white p-3"
      >
        <QRCode value={view.payload} size={208} title="PayNow QR code" />
      </div>
      <Button
        variant="outline"
        className="h-11 w-full rounded-lg text-base"
        disabled={saving}
        aria-busy={saving || undefined}
        onClick={onSave}
      >
        <Download className="size-4" aria-hidden />
        {saving ? "Saving…" : "Save QR image"}
      </Button>
      {saveError && <InlineError message={saveError} />}
      <p className="text-center text-[13px] text-muted-foreground">
        On this phone? Save the QR, then scan it from your photos in your
        banking app.
      </p>
    </Card>
  );
}

// The claim: filled once a screenshot is attached, and reads "Sending…"
// while the claim is on its way.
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
    <div className="flex flex-col gap-2">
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
      <p className="text-center text-[13px] text-muted-foreground">
        The seller checks your screenshot.
      </p>
    </div>
  );
}
