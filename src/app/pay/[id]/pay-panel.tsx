"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
} from "react";
import { Money, resizeToWebp, useAsyncAction, usePolling } from "@merqo/ui";
import { Card } from "@merqo/ui/primitives";

import { callHandler } from "@/lib/utils";
import { isHostedExpired } from "@/lib/hosted-expiry";
import type { HostedPayment } from "@/lib/hosted-pay";
import { claimHostedPayment, getHostedPaymentStatus } from "./actions";
import { leaveTo } from "./leave";
import {
  CANCELLED_NOTICE,
  claimedNotice,
  confirmedNotice,
  declineCopy,
  DeclinedExpiredNotice,
  EXPIRED_NOTICE,
  Notice,
} from "./notice";
import {
  ClaimControls,
  PayCode,
  ProofSummary,
  ProofUpload,
  type Proof,
} from "./pay-steps";
import { renderSvgToPngBlob } from "./qr-image";

const POLL_MS = 5000;
// A seller who has not answered in this long is likely busy: ask less often.
const SLOW_AFTER_MS = 2 * 60 * 1000;
const SLOW_POLL_MS = 20_000;
const STALE_AFTER_FAILURES = 5;
const TICK_MS = 1000;
const PROOF_MAX_BYTES = 1024 * 1024;
const PROOF_TYPES = ["image/webp", "image/jpeg", "image/png"];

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

// What the pay page knows about the payment. A seller's decline moves a
// claimed payment back to pending, so "declined" is only ever claimed followed
// by open again, never a status of its own.
type Phase = "open" | "claimed" | "confirmed";

function UnavailableNotice({ sellerName }: { sellerName: string | null }) {
  return (
    <Notice
      title="Could not load payment"
      detail="This payment could not be shown."
      next={`Ask ${sellerName ?? "the seller"} to show a new QR.`}
    />
  );
}

function DeclinedAlert({ sellerName }: { sellerName: string | null }) {
  const { title, paid } = declineCopy(sellerName);
  return (
    <Card role="alert" className="gap-2 border-destructive p-4 break-words">
      <p className="text-base font-semibold">{title}</p>
      <p className="text-base">{paid}, or send a clearer screenshot.</p>
    </Card>
  );
}

// The payment can move on somewhere else while this page is open (the seller's
// own screen). A kit's customer is sent back as soon as it leaves pending;
// everyone else stays until the seller confirms or declines.
function useLiveStatus(
  id: string,
  token: string,
  initialPhase: Phase,
  onDeclined: () => void,
) {
  const [phase, setPhase] = useState(initialPhase);
  const [left, setLeft] = useState(false);
  const [slow, setSlow] = useState(false);
  const [stale, setStale] = useState(false);
  const [cancelled, setCancelled] = useState(false);
  const failuresRef = useRef(0);
  const phaseRef = useRef(initialPhase);
  const versionRef = useRef(0);
  const moveTo = useCallback((next: Phase) => {
    if (phaseRef.current === next) return;
    phaseRef.current = next;
    versionRef.current += 1;
    failuresRef.current = 0;
    setStale(false);
    setPhase(next);
  }, []);
  useEffect(() => {
    if (phase !== "claimed") return;
    const due = setTimeout(() => setSlow(true), SLOW_AFTER_MS);
    return () => {
      clearTimeout(due);
      setSlow(false);
    };
  }, [phase]);
  const live = !left && !cancelled && phase !== "confirmed";
  usePolling(
    async () => {
      const asked = versionRef.current;
      const current = await getHostedPaymentStatus(id, token).catch(() => null);
      // An answer asked for before the page moved on is out of date: a
      // "pending" read from before the claim committed is not a decline.
      if (asked !== versionRef.current) return;
      // No answer says nothing about the payment; after a run of them the
      // waiting customer is told the page may be stuck.
      if (!current) {
        if (phaseRef.current !== "claimed") return;
        failuresRef.current += 1;
        if (failuresRef.current >= STALE_AFTER_FAILURES) setStale(true);
        return;
      }
      failuresRef.current = 0;
      setStale(false);
      if (current.cancelled) setCancelled(true);
      else if (current.status === "pending") {
        if (phaseRef.current !== "claimed") return;
        moveTo("open");
        onDeclined();
      } else if (current.returnUrl) {
        setLeft(true);
        leaveTo(current.returnUrl);
      } else moveTo(current.status);
    },
    { intervalMs: slow ? SLOW_POLL_MS : POLL_MS, enabled: live },
  );
  return { phase, stale, moveTo, cancelled, setCancelled };
}

function formatRemaining(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = String(total % 60).padStart(2, "0");
  return h > 0
    ? `${h}:${String(m).padStart(2, "0")}:${sec}`
    : `${String(m).padStart(2, "0")}:${sec}`;
}

// Owns the per-second clock so only this line re-renders each tick, not the
// QR the customer may be saving. The clock starts after mount, so server and
// first client render match.
function PayWithin({
  expiresAt,
  onLapsed,
}: {
  expiresAt: string | null;
  onLapsed: () => void;
}) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    if (!expiresAt) return;
    const tick = () => {
      const t = Date.now();
      if (isHostedExpired("pending", expiresAt, t)) onLapsed();
      else setNow(t);
    };
    const first = setTimeout(tick, 0);
    // Timers cap at 2^31 ms; the 1 s tick covers anything further out.
    const due = setTimeout(
      tick,
      Math.min(
        Math.max(Date.parse(expiresAt) - Date.now(), 0) + 1,
        2 ** 31 - 1,
      ),
    );
    const timer = setInterval(tick, TICK_MS);
    return () => {
      clearTimeout(first);
      clearTimeout(due);
      clearInterval(timer);
    };
  }, [expiresAt, onLapsed]);
  if (!expiresAt || now === null) return null;
  return (
    <p className="font-mono text-[13px] text-muted-foreground tabular-nums">
      Pay within {formatRemaining(Date.parse(expiresAt) - now)}
    </p>
  );
}

function AmountBlock({
  heading,
  title,
  sellerName,
  amountCents,
  expiresAt,
  onLapsed,
}: {
  heading: string;
  title: string | null;
  sellerName: string | null;
  amountCents: number;
  expiresAt: string | null;
  onLapsed: () => void;
}) {
  return (
    <header className="flex flex-col items-center gap-1 text-center">
      <h1 className="text-[13px] font-medium text-muted-foreground">
        {heading}
      </h1>
      {title && (
        <p className="font-display text-xl font-semibold break-words text-balance">
          {title}
        </p>
      )}
      <p className="font-mono text-4xl font-bold">
        <Money cents={amountCents} />
      </p>
      {sellerName && (
        <p className="text-[13px] break-words text-muted-foreground">
          Paying {sellerName}
        </p>
      )}
      <PayWithin expiresAt={expiresAt} onLapsed={onLapsed} />
    </header>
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
  initialClaimed = false,
  initialDeclined = false,
}: {
  id: string;
  token: string;
  title: string | null;
  sellerName: string | null;
  amountCents: number;
  expiresAt: string | null;
  view: HostedPayment["view"];
  initialClaimed?: boolean;
  initialDeclined?: boolean;
}) {
  const { pending: busy, run } = useAsyncAction(callHandler);
  const [proof, setProof] = useState<Proof | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [claimError, setClaimError] = useState<string | null>(null);
  const [declined, setDeclined] = useState(initialDeclined);
  const [refused, setRefused] = useState(false);
  const [lapsed, setLapsed] = useState(false);
  const qrWrapperRef = useRef<HTMLDivElement>(null);
  const proofInputRef = useRef<HTMLInputElement>(null);
  const proofRef = useRef<Proof | null>(null);

  function replaceProof(next: Proof | null) {
    releasePreview(proofRef.current);
    proofRef.current = next;
    setProof(next);
  }

  useEffect(() => () => releasePreview(proofRef.current), []);

  const { phase, stale, moveTo, cancelled, setCancelled } = useLiveStatus(
    id,
    token,
    initialClaimed ? "claimed" : "open",
    () => {
      // The declined screenshot must not be sent again unnoticed.
      replaceProof(null);
      setPhotoError(null);
      setClaimError(null);
      setDeclined(true);
      // Known here, before the panel would otherwise show the QR again.
      if (isHostedExpired("pending", expiresAt)) setLapsed(true);
    },
  );
  const onLapsed = useCallback(() => setLapsed(true), []);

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
      // Takes the customer to the upload they skipped, which may be off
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
          else if ("cancelled" in res) setCancelled(true);
          else setClaimError(res.error);
          return;
        }
        if (res.returnUrl) leaveTo(res.returnUrl);
        else moveTo("claimed");
      } catch {
        setClaimError("Could not mark as paid. Try again.");
      }
    });
  }

  // Ahead of the phase: a claim the seller declines after cancelling leaves
  // nothing to wait for.
  if (cancelled) {
    return (
      <div role="alert">
        <Notice {...CANCELLED_NOTICE} />
      </div>
    );
  }

  if (phase !== "open") {
    const notice =
      phase === "claimed"
        ? claimedNotice(sellerName, stale)
        : confirmedNotice(sellerName);
    return (
      <div role="status">
        <Notice {...notice} />
      </div>
    );
  }

  if (refused || lapsed) {
    return declined ? (
      <DeclinedExpiredNotice sellerName={sellerName} />
    ) : (
      <Notice {...EXPIRED_NOTICE} />
    );
  }

  if (!view) return <UnavailableNotice sellerName={sellerName} />;

  // One filled button at a time, on the step the customer is up to: pay,
  // then attach the screenshot, then say so.
  const payIsNext = view.type === "link" && !proof;
  const attachIsNext = view.type !== "link" && !proof;

  return (
    <section className="flex flex-col gap-4">
      {declined && <DeclinedAlert sellerName={sellerName} />}
      <AmountBlock
        heading={headingFor(view)}
        title={title}
        sellerName={sellerName}
        amountCents={amountCents}
        expiresAt={expiresAt}
        onLapsed={onLapsed}
      />

      <PayCode
        view={view}
        qrWrapperRef={qrWrapperRef}
        saving={saving}
        saveError={saveError}
        onSave={saveQrImage}
        highlighted={payIsNext}
      />

      <div className="flex flex-col gap-2">
        {proof && <ProofSummary proof={proof} />}
        <ProofUpload
          proof={proof}
          photoError={photoError}
          highlighted={attachIsNext}
          inputRef={proofInputRef}
          onChange={onFileSelected}
        />
      </div>

      <ClaimControls
        busy={busy}
        ready={proof !== null}
        claimError={claimError}
        onSubmit={submit}
      />
    </section>
  );
}
