import { formatMoney } from "@merqo/ui";
import { freeRevenueWindow } from "@/lib/free-limits";
import type { VendorPlan } from "@/lib/types";

const DAY_MS = 86_400_000;
const PAID_DAYS = 7;

export type MetricsPayment = {
  id: string;
  amount_cents: number;
};

export type MetricsRefund = {
  transaction_id: string;
  refunded_amount_cents: number;
};

export type VendorMetric = {
  key: string;
  label: string;
  value: string;
  hint?: string;
};

/**
 * The `created_at` window of the payments the tile counts, in Singapore days.
 * Free is held to today because paykit hides longer totals from that plan.
 */
export function vendorMetricsWindow(
  plan: VendorPlan,
  now: Date,
): { startIso: string; endIso: string } {
  const { todayStartIso, endIso } = freeRevenueWindow(now);
  if (plan !== "pro") return { startIso: todayStartIso, endIso };
  const startMs = Date.parse(todayStartIso) - (PAID_DAYS - 1) * DAY_MS;
  return { startIso: new Date(startMs).toISOString(), endIso };
}

/**
 * `payments` are the confirmed payments made inside the plan's window. A refund
 * reduces the period of the payment it belongs to, so it is matched by payment
 * rather than by the day it was recorded, and the payment still counts.
 */
export function computeVendorMetrics(input: {
  plan: VendorPlan;
  payments: MetricsPayment[];
  refunds: MetricsRefund[];
  waitingCount: number;
}): VendorMetric[] {
  const { plan, payments, refunds, waitingCount } = input;
  const gross = payments.reduce((sum, p) => sum + p.amount_cents, 0);
  const refunded = refunds.reduce((sum, r) => sum + r.refunded_amount_cents, 0);
  const paid = plan === "pro";

  return [
    {
      key: paid ? "collected_7d" : "collected_today",
      label: paid ? "Collected, last 7 days" : "Collected today",
      value: formatMoney(gross - refunded),
      hint: paid
        ? "Confirmed payments made in the last 7 days, less refunds"
        : "Confirmed payments made today, less refunds",
    },
    {
      key: paid ? "confirmed_payments_7d" : "confirmed_payments_today",
      label: paid
        ? "Confirmed payments made in last 7 days"
        : "Confirmed payments made today",
      value: String(payments.length),
    },
    {
      key: "waiting_to_confirm",
      label: "Waiting for you to confirm",
      value: String(waitingCount),
    },
  ];
}
