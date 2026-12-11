"use client";

import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type ReactNode,
  type RefObject,
} from "react";
import QRCode from "react-qr-code";
import { Check, Download, ImageUp } from "lucide-react";
import {
  FormError,
  Money,
  resizeToWebp,
  useAsyncAction,
  usePolling,
} from "@merqo/ui";
import { Button, buttonVariants, cn } from "@merqo/ui/primitives";

import { callHandler } from "@/lib/utils";
import { isHostedExpired } from "@/lib/hosted-expiry";
import type { HostedPayment } from "@/lib/hosted-pay";
import { claimHostedPayment, getHostedPaymentStatus } from "./actions";
import { leaveTo } from "./leave";
import { EXPIRED_NOTICE, Notice } from "./notice";
import { renderSvgToPngBlob } from "./qr-image";

const POLL_MS = 5000;
const TICK_MS = 30_000;
const PROOF_ERROR_ID = "payment-proof-error";
const PROOF_MAX_BYTES = 1024 * 1024;
const PROOF_TYPES = ["image/webp", "image/jpeg", "image/png"];

interface Proof {
  file: File;
  // Null where the browser cannot make one; the file name still shows.
  previewUrl: string | null;
}

function previewUrlFor(file: File): string | null {
  return typeof URL.createObjectURL === "function"
    ? URL.createObjectURL(file)
    : null;
}

function releasePreview(proof: Proof | null) {
  if (proof?.previewUrl) URL.revokeObjectURL(proof.previewUrl);
}

// The same limits the server enforces, checked here so an unsupported or
// oversized file is refused before the upload round trip.
function proofProblem(file: File): string | null {
  if (file.size === 0) return "The payment screenshot is empty.";
  if (file.size > PROOF_MAX_BYTES)
    return "That image is too large. Try a screenshot instead of a photo.";
  if (!PROOF_TYPES.includes(file.type))
    return "Upload a screenshot or photo (JPEG, PNG or WebP).";
  return null;
}

function headingFor(view: NonNullable<HostedPayment["view"]>): string {
  if (view.type === "link") return "Pay online";
  if (view.type === "qr") return "Scan to pay with PayNow";
  return "Scan to pay";
}

async function shareOrDownloadPng(blob: Blob): Promise<void> {
  const file = new File([blob], "payment-qr.png", { type: "image/png" });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") return;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "payment-qr.png";
  // Some browsers need the anchor in the document for the click to start a download.
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Revoking at once can cancel a download that is still starting.
  setTimeout(() => URL.revokeObjectURL(url), 0);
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
function Step({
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
        <span className="sr-only">{`Step ${n}${done ? ", done" : ""}: `}</span>
        {title}
      </h2>
      {children}
    </li>
  );
}

function ProofSummary({ proof }: { proof: Proof }) {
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

function ProofUpload({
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

function EndNotice({
  recorded,
  sellerName,
}: {
  recorded: boolean;
  sellerName: string | null;
}) {
  const who = sellerName ?? "the seller";
  if (recorded) {
    return (
      <Notice
        title="Payment recorded"
        detail={`${sellerName ?? "The seller"} has been told. You can close this page.`}
      />
    );
  }
  return (
    <Notice
      title="Could not load payment"
      detail="This payment could not be shown."
      next={`Ask ${who} to show a new QR.`}
    />
  );
}

// The payment can be confirmed from somewhere else while this page is
// open (the seller's own screen). When that happens the customer is done
// here, so the page moves them on without waiting for a tap. Returns whether
// the order is still open.
function useConfirmedElsewhere(
  id: string,
  token: string,
  enabled: boolean,
  onRecorded: () => void,
) {
  const [settled, setSettled] = useState(false);
  const live = enabled && !settled;
  usePolling(
    async () => {
      const current = await getHostedPaymentStatus(id, token).catch(() => null);
      if (!current || current.status === "pending") return;
      setSettled(true);
      if (current.returnUrl) leaveTo(current.returnUrl);
      else onRecorded();
    },
    { intervalMs: POLL_MS, enabled: live },
  );
  return live;
}

// The clock starts after mount, so server and first client render match.
function useExpiry(expiresAt: string | null, active: boolean) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    if (!expiresAt || !active) return;
    const first = setTimeout(() => setNow(Date.now()), 0);
    // Timers cap at 2^31 ms; the 30 s tick covers anything further out.
    const due = setTimeout(
      () => setNow(Date.now()),
      Math.min(
        Math.max(Date.parse(expiresAt) - Date.now(), 0) + 1,
        2 ** 31 - 1,
      ),
    );
    const timer = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => {
      clearTimeout(first);
      clearTimeout(due);
      clearInterval(timer);
    };
  }, [expiresAt, active]);
  const lapsed =
    active && now !== null && isHostedExpired("pending", expiresAt, now);
  return { now, lapsed };
}

function PayWithin({
  expiresAt,
  now,
}: {
  expiresAt: string | null;
  now: number | null;
}) {
  if (!expiresAt || now === null) return null;
  const minutes = Math.max(
    1,
    Math.ceil((Date.parse(expiresAt) - now) / 60_000),
  );
  return (
    <p className="text-base text-muted-foreground">
      Pay within {minutes} {minutes === 1 ? "min" : "mins"}
    </p>
  );
}

function AmountBlock({
  heading,
  title,
  sellerName,
  amountCents,
  expiresAt,
  now,
}: {
  heading: string;
  title: string | null;
  sellerName: string | null;
  amountCents: number;
  expiresAt: string | null;
  now: number | null;
}) {
  return (
    <>
      <header className="space-y-1 text-center">
        <h1 className="font-display text-xl font-semibold text-balance">
          {heading}
        </h1>
        {title && (
          <p className="break-words text-base text-muted-foreground">{title}</p>
        )}
      </header>

      <div className="space-y-1 text-center">
        {sellerName && (
          <p className="break-words text-xl font-semibold">
            Paying {sellerName}
          </p>
        )}
        <p className="font-mono text-4xl font-bold">
          <Money cents={amountCents} />
        </p>
        <PayWithin expiresAt={expiresAt} now={now} />
      </div>
    </>
  );
}

export function PayPanel({
  id,
  token,
  title,
  sellerName,
  amountCents,
  expiresAt,
  view,
}: {
  id: string;
  token: string;
  title: string | null;
  sellerName: string | null;
  amountCents: number;
  expiresAt: string | null;
  view: HostedPayment["view"];
}) {
  const { pending: busy, run } = useAsyncAction(callHandler);
  const [proof, setProof] = useState<Proof | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [claimError, setClaimError] = useState<string | null>(null);
  const [recorded, setRecorded] = useState(false);
  const [refused, setRefused] = useState(false);
  const qrWrapperRef = useRef<HTMLDivElement>(null);
  const proofInputRef = useRef<HTMLInputElement>(null);
  const proofRef = useRef<Proof | null>(null);

  function replaceProof(next: Proof | null) {
    releasePreview(proofRef.current);
    proofRef.current = next;
    setProof(next);
  }

  useEffect(() => () => releasePreview(proofRef.current), []);

  const live = useConfirmedElsewhere(id, token, !recorded, () =>
    setRecorded(true),
  );
  const { now, lapsed } = useExpiry(expiresAt, live);

  async function saveQrImage() {
    const svg = qrWrapperRef.current?.querySelector("svg");
    setSaveError(null);
    if (!svg) {
      setSaveError("Could not save the QR. Take a screenshot instead.");
      return;
    }
    setSaving(true);
    try {
      const blob = await renderSvgToPngBlob(svg as SVGSVGElement);
      await shareOrDownloadPng(blob);
    } catch {
      setSaveError("Could not save the QR. Take a screenshot instead.");
    } finally {
      setSaving(false);
    }
  }

  async function onFileSelected(e: ChangeEvent<HTMLInputElement>) {
    const selected = e.target.files?.[0];
    if (!selected) return;
    setPhotoError(null);
    setClaimError(null);
    let file: File;
    try {
      // The only resize the screenshot gets: the server cannot run a canvas.
      const resized = await resizeToWebp(selected, 1600);
      file =
        resized.blob instanceof File
          ? resized.blob
          : new File([resized.blob], selected.name, {
              type: resized.type,
              lastModified: selected.lastModified,
            });
    } catch {
      replaceProof(null);
      setPhotoError("Could not read that image. Try another screenshot.");
      return;
    }
    const problem = proofProblem(file);
    if (problem) {
      replaceProof(null);
      setPhotoError(problem);
      return;
    }
    replaceProof({ file, previewUrl: previewUrlFor(file) });
  }

  function submit() {
    if (!proof) {
      setPhotoError("A payment screenshot is required.");
      // Takes the customer back to the step they skipped, which may be off
      // screen on a small phone, and reads the error out with it.
      proofInputRef.current?.focus();
      return;
    }
    setClaimError(null);
    return run(async () => {
      try {
        const body = new FormData();
        body.append("proof", proof.file, "proof");
        const res = await claimHostedPayment(id, token, body);
        if (!res.success) {
          if ("expired" in res) setRefused(true);
          else setClaimError(res.error);
          return;
        }
        if (res.returnUrl) leaveTo(res.returnUrl);
        else setRecorded(true);
      } catch {
        setClaimError("Could not mark as paid. Try again.");
      }
    });
  }

  if (refused || lapsed) return <Notice {...EXPIRED_NOTICE} />;

  if (recorded || !view) {
    return <EndNotice recorded={recorded} sellerName={sellerName} />;
  }

  // One filled button at a time, on the step the customer is up to: pay,
  // then attach the screenshot, then say so.
  const payIsNext = view.type === "link" && !proof;
  const attachIsNext = view.type !== "link" && !proof;

  return (
    <section className="space-y-6 py-2">
      <AmountBlock
        heading={headingFor(view)}
        title={title}
        sellerName={sellerName}
        amountCents={amountCents}
        expiresAt={expiresAt}
        now={now}
      />

      <ol className="space-y-6">
        <Step n={1} title="Pay">
          {view.type === "qr" && (
            <>
              <div
                ref={qrWrapperRef}
                className="mx-auto w-fit rounded-2xl border border-border bg-white p-4"
              >
                <QRCode
                  value={view.payload}
                  size={220}
                  title="PayNow QR code"
                />
              </div>
              <Button
                variant="outline"
                className="mx-auto flex h-12 w-fit items-center gap-2 rounded-lg text-base"
                disabled={saving}
                aria-busy={saving || undefined}
                onClick={saveQrImage}
              >
                <Download className="size-4" aria-hidden />
                {saving ? "Saving…" : "Save QR image"}
              </Button>
              {saveError && <InlineError message={saveError} />}
              <p className="mx-auto max-w-xs text-center text-base text-muted-foreground">
                On this phone? Save the QR, then open your banking app and scan
                it from your photos.
              </p>
            </>
          )}
          {view.type === "image" && <ImageQr url={view.url} />}
          {view.type === "link" && (
            <Button
              asChild
              variant={payIsNext ? "default" : "outline"}
              className="h-12 w-full rounded-lg text-base"
            >
              <a href={view.url} target="_blank" rel="noopener noreferrer">
                {view.label}
              </a>
            </Button>
          )}
        </Step>

        <Step n={2} title="Add your payment screenshot" done={proof !== null}>
          <div className="space-y-2">
            {proof && <ProofSummary proof={proof} />}
            <ProofUpload
              proof={proof}
              photoError={photoError}
              highlighted={attachIsNext}
              inputRef={proofInputRef}
              onChange={onFileSelected}
            />
          </div>
        </Step>

        <Step n={3} title="Tell the seller">
          <div className="space-y-2">
            <Button
              variant={proof ? "default" : "outline"}
              className="h-12 w-full rounded-lg text-base"
              disabled={busy}
              aria-busy={busy || undefined}
              onClick={submit}
            >
              {busy ? "Sending…" : "I've paid"}
            </Button>
            {claimError && <InlineError message={claimError} />}
            <p className="text-center text-base text-muted-foreground">
              The seller checks your screenshot, then you go back to your order.
            </p>
          </div>
        </Step>
      </ol>
    </section>
  );
}
