import { NextResponse } from "next/server";
import { z } from "zod";
import { listAllUsers } from "@/lib/list-all-users";
import { bearerOk } from "@/lib/merqo-auth";
import { readOverview } from "@/lib/merqo-overview";
import {
  computeVendorMetrics,
  vendorMetricsWindow,
  type MetricsPayment,
  type MetricsRefund,
} from "@/lib/merqo-vendor-metrics";
import { readAllRowsResult } from "@/lib/read-all-rows";
import { createServiceClient } from "@/lib/supabase/server";
import type { VendorPlan } from "@/lib/types";
import { readVendorPlan } from "@/lib/vendor-entitlement";

export const revalidate = 0;

/** Under the hub's 2000 ms timeout, so a slow overview cannot cost the metrics. */
const OVERVIEW_DEADLINE_MS = 1500;

const querySchema = z.object({ email: z.email() });

type ServiceClient = Awaited<ReturnType<typeof createServiceClient>>;

function upstreamUnavailable(message: string) {
  console.error("paykit vendor-metrics: read failed", message);
  return NextResponse.json({ error: "Upstream unavailable" }, { status: 503 });
}

async function beforeDeadline<T>(work: Promise<T>, deadlineAt: number) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const expired = new Promise<null>((resolve) => {
    timer = setTimeout(
      () => {
        console.error("paykit vendor-metrics: overview deadline passed");
        resolve(null);
      },
      Math.max(0, deadlineAt - Date.now()),
    );
  });
  try {
    return await Promise.race([work, expired]);
  } finally {
    clearTimeout(timer);
  }
}

async function readFigures(
  supabase: ServiceClient,
  vendorId: string,
  plan: VendorPlan,
  now: Date,
) {
  const { startIso, endIso } = vendorMetricsWindow(plan, now);
  const [paymentsRes, refundsRes, waitingRes] = await Promise.all([
    readAllRowsResult<MetricsPayment>((from, to) =>
      supabase
        .from("transactions")
        .select("id, amount_cents")
        .eq("vendor_id", vendorId)
        .eq("status", "confirmed")
        .gte("created_at", startIso)
        .lt("created_at", endIso)
        .order("id")
        .range(from, to),
    ),
    // refunds has no vendor_id and the service role bypasses RLS, so the inner
    // join on the payment is what scopes these rows to the vendor.
    readAllRowsResult<MetricsRefund>((from, to) =>
      supabase
        .from("refunds")
        .select(
          "refunded_amount_cents, transactions!inner(vendor_id, status, created_at)",
        )
        .eq("transactions.vendor_id", vendorId)
        .eq("transactions.status", "confirmed")
        .gte("transactions.created_at", startIso)
        .lt("transactions.created_at", endIso)
        .order("id")
        .range(from, to),
    ),
    supabase
      .from("transactions")
      .select("id", { count: "exact", head: true })
      .eq("vendor_id", vendorId)
      .eq("status", "claimed"),
  ]);
  if (paymentsRes.error) return { error: paymentsRes.error.message };
  if (refundsRes.error) return { error: refundsRes.error.message };
  if (waitingRes.error || waitingRes.count === null) {
    return { error: waitingRes.error?.message ?? "count missing" };
  }
  return {
    error: null,
    payments: paymentsRes.data ?? [],
    refunds: refundsRes.data ?? [],
    waitingCount: waitingRes.count,
  };
}

export async function GET(request: Request) {
  if (!bearerOk(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const deadlineAt = Date.now() + OVERVIEW_DEADLINE_MS;

  const { searchParams } = new URL(request.url);
  const parsed = querySchema.safeParse({
    email: searchParams.get("email") ?? "",
  });
  if (!parsed.success) {
    return NextResponse.json({ error: "email required" }, { status: 400 });
  }

  const supabase = await createServiceClient();

  const usersRes = await listAllUsers(supabase);
  if (usersRes.error) {
    return upstreamUnavailable(usersRes.error.message);
  }

  const key = parsed.data.email.toLowerCase();
  const user = (usersRes.data?.users ?? []).find(
    (u) => u.email?.toLowerCase() === key,
  );
  if (!user) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const now = new Date();
  // An unknown plan cannot be defaulted: either default shows the wrong period.
  const plan = await readVendorPlan(supabase, user.id, now);
  if (plan === null) return upstreamUnavailable("entitlement read failed");

  const [figures, overview] = await Promise.all([
    readFigures(supabase, user.id, plan, now),
    beforeDeadline(readOverview(supabase, user.id, plan, now), deadlineAt),
  ]);
  if (figures.error !== null) return upstreamUnavailable(figures.error);

  return NextResponse.json({
    product: "paykit",
    generated_at: now.toISOString(),
    metrics: computeVendorMetrics({
      plan,
      payments: figures.payments,
      refunds: figures.refunds,
      waitingCount: figures.waitingCount,
    }),
    ...(overview && { overview }),
  });
}
