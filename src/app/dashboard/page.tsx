import type { Metadata } from "next";
import Link from "next/link";
import { getVendorSession } from "@/lib/vendor-session";
import {
  claimedTxSummary,
  confirmedTotals,
  hasConfirmedTransaction,
  queryTransactions,
  type Takings,
} from "@/lib/transactions";
import { isPaidPlan } from "@/lib/free-limits";
import { readVendorPlan } from "@/lib/vendor-entitlement";
import { deriveOnboarding } from "@/lib/onboarding";
import { OnboardingChecklist } from "@/components/onboarding-checklist";
import { getConfig } from "./config/actions";
import type { VendorPaymentConfig } from "@/lib/types";
import { TransactionStatusBadge } from "./transactions/transaction-status-badge";
import { RefundedNote } from "./transactions/refunded-note";
import { refundedCentsByTransaction } from "./transactions/refunded-totals";
import {
  DataTable,
  EmptyState,
  ElevatedCard,
  PageContainer,
  PageHeader,
  Section,
  StatTile,
  Money,
  Timestamp,
  formatMoney,
  sgDayKey,
  startOfSgDay,
} from "@merqo/ui";
import { buttonVariants } from "@merqo/ui/primitives";

export const metadata: Metadata = {
  title: "Dashboard",
};

// Middle-mask an identifier (UEN/mobile) for the dashboard summary card —
// enough for a vendor to recognize their own config at a glance without
// putting the full number on screen. Values too short to usefully mask
// (shouldn't happen given the config form's own validation, but keep this
// total) fall back to a fixed-width mask.
function maskIdentifier(value: string): string {
  if (value.length <= 4) return "••••";
  return `${value.slice(0, 2)}••••${value.slice(-2)}`;
}

function paymentMethodSummary(config: VendorPaymentConfig): {
  kindLabel: string;
  identifier: string;
} {
  if (config.kind === "paynow") {
    const raw = config.uen ?? config.mobile ?? "";
    return {
      kindLabel: "PayNow QR",
      identifier: raw ? maskIdentifier(raw) : "Not set",
    };
  }
  return {
    kindLabel: "Payment link or QR image",
    identifier: config.label ?? "Not set",
  };
}

const LOAD_FAILED_CAPTION = "Could not load. Refresh to try again.";

function confirmedTile(totals: Takings | undefined, noun: string) {
  if (!totals) return { value: "—", caption: LOAD_FAILED_CAPTION };
  return {
    value: formatMoney(totals.cents),
    caption: `${totals.count} ${noun}${totals.count === 1 ? "" : "s"}`,
  };
}

function waitingTile(waiting: Takings | null) {
  if (!waiting) return { value: "—", caption: LOAD_FAILED_CAPTION };
  const noun = waiting.count === 1 ? "payment" : "payments";
  return {
    value: formatMoney(waiting.cents),
    caption:
      waiting.count === 0
        ? "Nothing to confirm right now."
        : `${waiting.count} ${noun} marked paid by customers`,
  };
}

async function loadOnboarding(
  vendorId: string,
  configKind: VendorPaymentConfig["kind"] | null,
  prefs: {
    tour_seen_at: string | null;
    onboarding_dismissed_at: string | null;
    qr_previewed_at: string | null;
  } | null,
) {
  const dismissedAt = prefs?.onboarding_dismissed_at ?? null;
  const tourSeenAt = prefs?.tour_seen_at ?? null;
  // Mirrors deriveOnboarding's eligibility so the extra read is skipped for
  // vendors who will never see the checklist.
  const eligible =
    dismissedAt === null && (tourSeenAt === null || configKind === null);

  // Step 3 is derived: any confirmed payment at all, not just this month's.
  const hasConfirmed = eligible
    ? await hasConfirmedTransaction(vendorId)
    : false;

  // tour_seen_at is deliberately not written on Home: it only marks vendors who
  // finished the retired tour, so stamping it on first visit would hide the
  // checklist from every new vendor.
  return deriveOnboarding({
    configKind,
    qrPreviewedAt: prefs?.qr_previewed_at ?? null,
    hasConfirmedPayment: hasConfirmed,
    dismissedAt,
    tourSeenAt,
  });
}

export default async function DashboardPage() {
  const { supabase, user } = await getVendorSession("/dashboard");

  const now = new Date();
  const todayStartIso = startOfSgDay(now).toISOString();
  const monthStartIso = startOfSgDay(
    `${sgDayKey(now).slice(0, 7)}-01`,
  ).toISOString();

  const [config, toConfirm, confirmed, recent, { data: prefs }] =
    await Promise.all([
      getConfig(),
      claimedTxSummary(user.id),
      confirmedTotals(user.id, { monthStartIso, todayStartIso }),
      queryTransactions(user.id, { page: 1, pageSize: 5 }),
      supabase
        .from("vendor_prefs")
        .select("tour_seen_at, onboarding_dismissed_at, qr_previewed_at")
        .eq("vendor_id", user.id)
        .maybeSingle(),
    ]);

  // The ledger only honours `q` for paid plans, so Free rows link unfiltered.
  const isPaid = isPaidPlan(await readVendorPlan(supabase, user.id));

  const onboarding = await loadOnboarding(user.id, config?.kind ?? null, prefs);

  if (!config) {
    return (
      <PageContainer width="form">
        <PageHeader responsive title="Home" />
        <OnboardingChecklist state={onboarding} />
        <ElevatedCard as="section" className="space-y-3 p-6">
          <h2 className="text-xl font-semibold">
            Add your PayNow details to start taking payments
          </h2>
          <p className="text-sm text-muted-foreground">
            Customers scan your QR in their bank app. You confirm each payment
            here once it lands in your account.
          </p>
          <Link
            href="/dashboard/config"
            className={buttonVariants({ size: "lg" })}
          >
            Set up payments
          </Link>
        </ElevatedCard>
      </PageContainer>
    );
  }

  const refundedCents = await refundedCentsByTransaction(
    supabase,
    recent.rows.map((tx) => tx.id),
  );
  // An unread queue may hold payments, so only a known count changes the link.
  const hasWaiting = toConfirm !== null && toConfirm.count > 0;
  const methodSummary = paymentMethodSummary(config);
  return (
    <PageContainer>
      <PageHeader responsive title="Home" />

      <OnboardingChecklist state={onboarding} />

      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        <StatTile
          label="Confirmed today"
          {...confirmedTile(confirmed?.today, "payment")}
          card
        />

        <StatTile
          label="Waiting for you to confirm"
          {...waitingTile(toConfirm)}
          card
        />

        <div data-tour="tx-count">
          <StatTile
            label="Confirmed this month"
            {...confirmedTile(confirmed?.month, "confirmed payment")}
            card
          />
        </div>
      </div>

      <Link
        href={
          hasWaiting
            ? "/dashboard/transactions?status=claimed"
            : "/dashboard/transactions"
        }
        className="mt-4 inline-block text-sm underline underline-offset-4"
      >
        {hasWaiting ? "Review these payments" : "View payments"}
      </Link>

      <Section title="Recent payments" className="mt-8">
        <DataTable
          rows={recent.rows}
          getRowKey={(tx) => tx.id}
          emptyState={<EmptyState title="No payments yet." />}
          columns={[
            {
              header: "Amount",
              align: "end",
              cell: (tx) => (
                // No per-payment page exists yet, so a row opens the ledger (filtered to its reference on paid plans).
                <Link
                  href={
                    isPaid
                      ? `/dashboard/transactions?q=${encodeURIComponent(tx.order_ref)}`
                      : "/dashboard/transactions"
                  }
                  className="-my-2 inline-flex min-h-11 items-center font-medium underline-offset-4 hover:underline"
                >
                  <Money cents={tx.amount_cents} />
                </Link>
              ),
            },
            {
              header: "Kit",
              // Dropped on phones so Amount, Status and Date fit at 390px.
              className: "hidden sm:table-cell",
              cell: (tx) => tx.kit_slug,
            },
            {
              header: "Status",
              cell: (tx) => (
                <div className="flex flex-col items-start gap-1">
                  <TransactionStatusBadge status={tx.status} />
                  <RefundedNote tx={tx} refundedCents={refundedCents} />
                </div>
              ),
            },
            {
              header: "Date",
              align: "end",
              cell: (tx) => <Timestamp value={tx.created_at} variant="date" />,
            },
          ]}
        />
        {recent.rows.length > 0 && (
          <Link
            href="/dashboard/transactions"
            className="inline-block text-sm underline underline-offset-4"
          >
            View all payments
          </Link>
        )}
      </Section>

      <Section title="Payment method" className="mt-8">
        <p className="truncate text-sm font-medium">
          {`${methodSummary.kindLabel} · ${methodSummary.identifier}`}
        </p>
        <Link
          href="/dashboard/config"
          className="inline-block text-sm underline underline-offset-4"
        >
          Edit payment setup
        </Link>
      </Section>
    </PageContainer>
  );
}
