import type { Metadata } from "next";
import { ElevatedCard, Money } from "@merqo/ui";
import { uuidSchema } from "@/lib/api-schemas";
import { readCancelledPaymentIds } from "@/lib/cancelled-booking";
import { getVendorSession } from "@/lib/vendor-session";
import { pathWithSearch, familyReturnUrl } from "@/lib/return-to";
import { requireOwnTransaction } from "@/lib/vendor-transaction";
import { loadVendorProof } from "@/lib/ledger-proof";
import {
  amountHint,
  amountHintTone,
  DUPLICATE_UNCHECKED_WARNING,
} from "@/lib/amount-hint";
// eslint-disable-next-line no-restricted-imports -- signing the private proof URL needs the service role; ownership is checked first
import { createServiceClient } from "@/lib/supabase/server";
import type { Transaction } from "@/lib/types";
import { PageShell } from "@/components/page-shell";
import { TransactionStatusBadge } from "../../transactions/transaction-status-badge";
import { DoneNotice } from "../done-notice";
import { ResolveButtons } from "../resolve-buttons";

export const metadata: Metadata = { title: "Confirm payment" };

type Proof = Awaited<ReturnType<typeof loadVendorProof>>;

/** Null for a pending payment, which has no screenshot to read. */
async function loadProof(
  tx: Transaction,
  supabase: Awaited<ReturnType<typeof getVendorSession>>["supabase"],
  vendorId: string,
): Promise<Proof | null> {
  if (tx.status === "pending") return null;
  return loadVendorProof(
    supabase,
    await createServiceClient(),
    vendorId,
    tx.id,
  );
}

function MissingScreenshot({ unavailable }: { unavailable: boolean }) {
  return (
    <p className="text-center text-base font-medium text-warning">
      {unavailable ? "Screenshot could not be loaded." : "No screenshot."} Check
      your bank before you accept.
    </p>
  );
}

function Signals({
  signals,
}: {
  signals: Extract<Proof, { status: "ok" }>["evidence"]["signals"];
}) {
  const hint = amountHint(signals.amount_match);
  const duplicate = signals.duplicate_of;
  if (!hint && !duplicate) return null;
  return (
    <div className="space-y-1 text-center text-base font-medium">
      {hint && (
        <p className={amountHintTone(signals.amount_match) ?? undefined}>
          {hint}
        </p>
      )}
      {duplicate && (
        <p className="text-destructive">
          Same screenshot as another payment: {duplicate.order_ref}
        </p>
      )}
    </div>
  );
}

function ProofSection({ tx, proof }: { tx: Transaction; proof: Proof | null }) {
  const evidence = proof?.status === "ok" ? proof.evidence : null;

  return (
    <>
      {evidence?.proof_url && (
        // eslint-disable-next-line @next/next/no-img-element -- short-lived signed storage URL, not optimisable by next/image
        <img
          src={evidence.proof_url}
          alt="Customer payment screenshot"
          referrerPolicy="no-referrer"
          className="max-h-[50vh] w-full rounded-md border border-border object-contain"
        />
      )}
      {tx.status === "claimed" && !evidence?.proof_url && (
        <MissingScreenshot unavailable={proof?.status === "unavailable"} />
      )}
      {evidence && <Signals signals={evidence.signals} />}
    </>
  );
}

/** Why accepting deserves a second look, or undefined for a claim backed by a clean screenshot. */
function acceptWarning(
  tx: Transaction,
  proof: Proof | null,
): string | undefined {
  if (tx.status !== "claimed")
    return "The customer has not marked this as paid.";
  if (proof?.status === "unavailable")
    return "The payment screenshot could not be loaded.";
  if (proof?.status !== "ok") return "There is no payment screenshot.";
  const { signals } = proof.evidence;
  const reasons = [
    signals.amount_match === false &&
      "The amount was not found in the screenshot.",
    signals.duplicate_of && "This screenshot is the same as another payment's.",
    proof.duplicateUnchecked && DUPLICATE_UNCHECKED_WARNING,
  ].filter(Boolean);
  return reasons.length > 0 ? reasons.join(" ") : undefined;
}

// Where a vendor who did not arrive from another app goes once this is settled.
function paykitLink(orderRef: string): { href: string; label: string } {
  const [kind, id, part, ...rest] = orderRef.split(":");
  const isBooking =
    kind === "booking" &&
    (part === "deposit" || part === "balance") &&
    rest.length === 0 &&
    uuidSchema.safeParse(id).success;
  return isBooking
    ? { href: `/dashboard/bookings/${id}`, label: "Back to booking" }
    : {
        href: "/dashboard/transactions?status=claimed",
        label: "Back to payments",
      };
}

const KNOWN_STATUSES = new Set(["pending", "claimed", "confirmed"]);

export default async function ConfirmPage({
  params,
  searchParams,
}: {
  params: Promise<{ transactionId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ transactionId }, rawSearch] = await Promise.all([
    params,
    searchParams,
  ]);
  const { supabase, user } = await getVendorSession(
    pathWithSearch(`/dashboard/confirm/${transactionId}`, rawSearch),
  );
  const tx = await requireOwnTransaction(supabase, user.id, transactionId);
  const proof = await loadProof(tx, supabase, user.id);
  const returnTo = familyReturnUrl(rawSearch.return_to) ?? undefined;
  const doneLink = paykitLink(tx.order_ref);
  const cancelledIds = await readCancelledPaymentIds(supabase, [tx]);

  return (
    <PageShell title="Confirm payment" width="form">
      <ElevatedCard as="section" className="space-y-5 p-5">
        <div className="space-y-1 text-center">
          <p className="text-4xl font-semibold">
            <Money cents={tx.amount_cents} />
          </p>
          <p className="text-muted-foreground">Order {tx.order_ref}</p>
          <div className="flex justify-center">
            {KNOWN_STATUSES.has(tx.status) ? (
              <TransactionStatusBadge
                status={tx.status}
                bookingCancelled={cancelledIds.includes(tx.id)}
              />
            ) : (
              <span className="text-muted-foreground capitalize">
                {tx.status}
              </span>
            )}
          </div>
        </div>

        <ProofSection tx={tx} proof={proof} />

        {tx.status === "confirmed" && (
          <DoneNotice
            message="Payment accepted."
            backTo={returnTo ?? doneLink.href}
            backLabel={returnTo ? undefined : doneLink.label}
          />
        )}
        {(tx.status === "pending" || tx.status === "claimed") && (
          <ResolveButtons
            transactionId={tx.id}
            canDecline={tx.status === "claimed"}
            returnTo={returnTo}
            acceptWarning={acceptWarning(tx, proof)}
            doneLink={doneLink}
          />
        )}
      </ElevatedCard>
    </PageShell>
  );
}
