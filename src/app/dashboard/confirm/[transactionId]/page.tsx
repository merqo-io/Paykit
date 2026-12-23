import type { Metadata } from "next";
import { ElevatedCard, Money } from "@merqo/ui";
import { uuidSchema } from "@/lib/api-schemas";
import { getVendorSession } from "@/lib/vendor-session";
import { pathWithSearch, familyReturnUrl } from "@/lib/return-to";
import { requireOwnTransaction } from "@/lib/vendor-transaction";
import { loadVendorProof } from "@/lib/ledger-proof";
import { amountHint, amountHintTone } from "@/lib/amount-hint";
// eslint-disable-next-line no-restricted-imports -- signing the private proof URL needs the service role; ownership is checked first
import { createServiceClient } from "@/lib/supabase/server";
import type { Transaction } from "@/lib/types";
import { PageShell } from "@/components/page-shell";
import { TransactionStatusBadge } from "../../transactions/transaction-status-badge";
import { DoneNotice } from "../done-notice";
import { ResolveButtons } from "../resolve-buttons";

export const metadata: Metadata = { title: "Confirm payment" };

type Evidence = NonNullable<
  Extract<
    Awaited<ReturnType<typeof loadVendorProof>>,
    { status: "ok" }
  >["evidence"]
>;

async function loadEvidence(
  tx: Transaction,
  supabase: Awaited<ReturnType<typeof getVendorSession>>["supabase"],
  vendorId: string,
): Promise<Evidence | null> {
  if (tx.status === "pending") return null;
  const proof = await loadVendorProof(
    supabase,
    await createServiceClient(),
    vendorId,
    tx.id,
  );
  return proof.status === "ok" ? proof.evidence : null;
}

function ProofSection({
  tx,
  evidence,
}: {
  tx: Transaction;
  evidence: Evidence | null;
}) {
  const match = evidence?.signals.amount_match ?? null;
  const hint = amountHint(match);
  const duplicate = evidence?.signals.duplicate_of;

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
        <p className="text-center text-base font-medium text-warning">
          No screenshot. Check your bank before you accept.
        </p>
      )}
      {(hint || duplicate) && (
        <div className="space-y-1 text-center text-base font-medium">
          {hint && <p className={amountHintTone(match) ?? undefined}>{hint}</p>}
          {duplicate && (
            <p className="text-destructive">
              Same screenshot as another payment: {duplicate.order_ref}
            </p>
          )}
        </div>
      )}
    </>
  );
}

/** Why accepting deserves a second look, or undefined for a claim backed by a clean screenshot. */
function acceptWarning(
  tx: Transaction,
  evidence: Evidence | null,
): string | undefined {
  if (tx.status !== "claimed")
    return "The customer has not marked this as paid.";
  if (!evidence?.proof_url) return "There is no payment screenshot.";
  const reasons = [
    evidence.signals.amount_match === false &&
      "The amount was not found in the screenshot.",
    evidence.signals.duplicate_of &&
      "This screenshot is the same as another payment's.",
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
  const evidence = await loadEvidence(tx, supabase, user.id);
  const returnTo = familyReturnUrl(rawSearch.return_to) ?? undefined;
  const doneLink = paykitLink(tx.order_ref);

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
              <TransactionStatusBadge status={tx.status} />
            ) : (
              <span className="text-muted-foreground capitalize">
                {tx.status}
              </span>
            )}
          </div>
        </div>

        <ProofSection tx={tx} evidence={evidence} />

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
            acceptWarning={acceptWarning(tx, evidence)}
            doneLink={doneLink}
          />
        )}
      </ElevatedCard>
    </PageShell>
  );
}
