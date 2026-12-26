import {
  freeRevenueWindow,
  isPaidPlan,
  type DayTotal,
} from "@/lib/free-limits";
import { vendorMetricsWindow } from "@/lib/merqo-vendor-metrics";
import { readAllRows } from "@/lib/read-all-rows";
import type { createServiceClient } from "@/lib/supabase/server";
import type { VendorPlan } from "@/lib/types";

const DAY_MS = 86_400_000;
const BALANCE_DUE_DAYS = 7;
const COMING_UP_LIMIT = 3;

type ServiceClient = Awaited<ReturnType<typeof createServiceClient>>;

export type OverviewSale = {
  amount_cents: number;
  kit_slug: string;
  created_at: string;
};

export type OverviewRefund = {
  refunded_amount_cents: number;
  transactions: { created_at: string };
};

export type OverviewBalance = {
  id: string;
  balance_amount_cents: number;
  balance_due_date: string;
  event_date: string;
};

export type OverviewBooking = {
  id: string;
  event_date: string;
  status: string;
  balance_amount_cents: number;
};

export type OverviewInput = {
  plan: VendorPlan;
  now: Date;
  /** Confirmed payments of every kit made inside the plan's window. */
  sales: OverviewSale[];
  /** Refunds of those payments, whenever recorded. */
  refunds: OverviewRefund[];
  hasSales: boolean;
  waiting: { amount_cents: number }[];
  newInquiries: { count: number; eventDate: string | null };
  /** Ordered by due date, then id. */
  balances: OverviewBalance[];
  /** Ordered by event date, then id. */
  comingUp: OverviewBooking[];
  paymentsReady: boolean;
};

export type Overview = {
  sales: { today: DayTotal; yesterday: DayTotal; week: DayTotal | null };
  refunds: { today: number; yesterday: number; week: number | null };
  has_sales: boolean;
  todo: {
    waiting: { count: number; cents: number };
    new_inquiries: { count: number; event_date: string | null };
    balances_due: {
      count: number;
      cents: number;
      next: {
        booking_id: string;
        due_date: string;
        event_date: string;
        cents: number;
      } | null;
    };
  };
  coming_up: {
    booking_id: string;
    event_date: string;
    balance_cents: number;
  }[];
  setup: { payments_ready: boolean };
};

const sum = <T>(rows: T[], cents: (row: T) => number) =>
  rows.reduce((total, row) => total + cents(row), 0);

export function buildOverview(input: OverviewInput): Overview {
  const { plan, now, sales, refunds, waiting, balances, newInquiries } = input;
  const window = freeRevenueWindow(now);
  const todayStart = Date.parse(window.todayStartIso);
  const yesterdayStart = Date.parse(window.startIso);
  const end = Date.parse(window.endIso);
  const weekStart = Date.parse(vendorMetricsWindow("pro", now).startIso);
  const between = (iso: string, from: number, to: number) => {
    const at = Date.parse(iso);
    return at >= from && at < to;
  };

  const salesIn = (from: number, to: number): DayTotal => {
    // QKit reports its own orders to the hub, so counting them here doubles them.
    const rows = sales.filter(
      (s) => s.kit_slug !== "qkit" && between(s.created_at, from, to),
    );
    return { cents: sum(rows, (s) => s.amount_cents), count: rows.length };
  };
  // QKit never sees refunds, so those on its payments are reported here.
  const refundsIn = (from: number, to: number) =>
    sum(
      refunds.filter((r) => between(r.transactions.created_at, from, to)),
      (r) => r.refunded_amount_cents,
    );
  const paid = isPaidPlan(plan);
  const next = balances[0];

  return {
    sales: {
      today: salesIn(todayStart, end),
      yesterday: salesIn(yesterdayStart, todayStart),
      week: paid ? salesIn(weekStart, end) : null,
    },
    refunds: {
      today: refundsIn(todayStart, end),
      yesterday: refundsIn(yesterdayStart, todayStart),
      week: paid ? refundsIn(weekStart, end) : null,
    },
    has_sales: input.hasSales,
    todo: {
      waiting: {
        count: waiting.length,
        cents: sum(waiting, (w) => w.amount_cents),
      },
      new_inquiries: {
        count: newInquiries.count,
        event_date: newInquiries.count === 1 ? newInquiries.eventDate : null,
      },
      balances_due: {
        count: balances.length,
        cents: sum(balances, (b) => b.balance_amount_cents),
        next: next
          ? {
              booking_id: next.id,
              due_date: next.balance_due_date,
              event_date: next.event_date,
              cents: next.balance_amount_cents,
            }
          : null,
      },
    },
    coming_up: input.comingUp.map((b) => ({
      booking_id: b.id,
      event_date: b.event_date,
      balance_cents: b.status === "fully_paid" ? 0 : b.balance_amount_cents,
    })),
    setup: { payments_ready: input.paymentsReady },
  };
}

async function readInput(
  supabase: ServiceClient,
  vendorId: string,
  plan: VendorPlan,
  now: Date,
): Promise<OverviewInput> {
  const { startIso: yesterdayStartIso, endIso } = freeRevenueWindow(now);
  const startIso = isPaidPlan(plan)
    ? vendorMetricsWindow(plan, now).startIso
    : yesterdayStartIso;
  // The start of tomorrow in Singapore is 16:00 UTC on today's Singapore date.
  const today = endIso.slice(0, 10);
  const dueBy = new Date(Date.parse(endIso) + BALANCE_DUE_DAYS * DAY_MS)
    .toISOString()
    .slice(0, 10);

  // The service role bypasses RLS, so every read is scoped to the vendor here.
  const [
    sales,
    refunds,
    anySale,
    waiting,
    inquiries,
    balances,
    comingUp,
    config,
  ] = await Promise.all([
    readAllRows<OverviewSale>((from, to) =>
      supabase
        .from("transactions")
        .select("amount_cents, kit_slug, created_at")
        .eq("vendor_id", vendorId)
        .eq("status", "confirmed")
        .gte("created_at", startIso)
        .lt("created_at", endIso)
        .order("id")
        .range(from, to),
    ),
    readAllRows<OverviewRefund>((from, to) =>
      supabase
        .from("refunds")
        .select("refunded_amount_cents, transactions!inner(created_at)")
        .eq("transactions.vendor_id", vendorId)
        .eq("transactions.status", "confirmed")
        .gte("transactions.created_at", startIso)
        .lt("transactions.created_at", endIso)
        .order("id")
        .range(from, to),
    ),
    supabase
      .from("transactions")
      .select("id")
      .eq("vendor_id", vendorId)
      .eq("status", "confirmed")
      .limit(1),
    readAllRows<{ amount_cents: number }>((from, to) =>
      supabase
        .from("transactions")
        .select("amount_cents")
        .eq("vendor_id", vendorId)
        .eq("status", "claimed")
        .order("id")
        .range(from, to),
    ),
    supabase
      .from("inquiries")
      .select("event_date", { count: "exact" })
      .eq("vendor_id", vendorId)
      .eq("status", "new")
      .limit(1),
    readAllRows<OverviewBalance>((from, to) =>
      supabase
        .from("bookings")
        .select("id, balance_amount_cents, balance_due_date, event_date")
        .eq("vendor_id", vendorId)
        .eq("status", "deposit_paid")
        .lte("balance_due_date", dueBy)
        .order("balance_due_date")
        .order("id")
        .range(from, to),
    ),
    supabase
      .from("bookings")
      .select("id, event_date, status, balance_amount_cents")
      .eq("vendor_id", vendorId)
      .in("status", ["deposit_paid", "fully_paid"])
      .gte("event_date", today)
      .order("event_date")
      .order("id")
      .limit(COMING_UP_LIMIT),
    // Same rule as checkout and onboarding: a saved config means payable.
    supabase
      .from("vendor_payment_config")
      .select("kind")
      .eq("vendor_id", vendorId)
      .maybeSingle(),
  ]);

  const failed =
    anySale.error ?? inquiries.error ?? comingUp.error ?? config.error;
  if (failed) throw new Error(failed.message);
  if (!anySale.data || !inquiries.data || !comingUp.data) {
    throw new Error("data missing");
  }
  if (inquiries.count === null) throw new Error("count missing");

  return {
    plan,
    now,
    sales,
    refunds,
    hasSales: anySale.data.length > 0,
    waiting,
    newInquiries: {
      count: inquiries.count,
      eventDate: inquiries.data[0]?.event_date ?? null,
    },
    balances,
    comingUp: comingUp.data,
    paymentsReady: config.data !== null,
  };
}

/**
 * The hub's overview figures, or null when any read fails: a partial answer
 * would show a failed read as zero. Never rejects, so metrics still go out.
 */
export async function readOverview(
  supabase: ServiceClient,
  vendorId: string,
  plan: VendorPlan,
  now: Date,
): Promise<Overview | null> {
  try {
    return buildOverview(await readInput(supabase, vendorId, plan, now));
  } catch (error) {
    console.error(
      "paykit vendor-metrics: overview read failed",
      error instanceof Error ? error.message : error,
    );
    return null;
  }
}
