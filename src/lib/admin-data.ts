import {
  adminVendorListHref,
  sliceAdminPage,
  type AdminVendorListState,
  type AdminVendorRow,
} from "@merqo/ui/admin";
import type {
  AdminAttentionItem,
  AdminOverviewAttentionItem,
  AuditLogEntry,
} from "@merqo/ui";
import { z } from "zod";

import { vendorActivity } from "@/lib/admin-activity";
import { attentionFor } from "@/lib/admin-attention";
import {
  readStallNames,
  vendorHref,
  type StallNames,
} from "@/lib/admin-stalls";
import { readAllRows, readAllRowsResult } from "@/lib/read-all-rows";
import { createServiceClient } from "@/lib/supabase/server";
import { listAllUsers } from "@/lib/list-all-users";
import { readAllVendorPlans, readVendorPlan } from "@/lib/vendor-entitlement";
import {
  buildVendorHealth,
  statusRank,
  type VendorStatus,
} from "@/lib/vendor-health";
import { CHECKOUT_LOOKUP_LIMIT, PER_ROUTE_LIMIT } from "@/lib/rate-limit";
import { MS_PER_DAY, MS_PER_HOUR } from "@/lib/utils";
import type { PaymentConfigKind, TxStatus, VendorPlan } from "@/lib/types";

type ServiceClient = Awaited<ReturnType<typeof createServiceClient>>;

export type PlatformTotals = {
  vendors: number;
  free_vendors: number;
  pro_vendors: number;
  transactions: number;
  confirmed_transactions: number;
  confirmed_volume_cents: number;
  /** Confirmed transactions in the trailing 7 days, and the prior 7 days (for a delta). */
  confirmed_7d: number;
  confirmed_prev_7d: number;
  /** Confirmed volume in the trailing 30 days, and the prior 30 days (for a delta). */
  confirmed_volume_cents_30d: number;
  confirmed_volume_cents_prev_30d: number;
  /** Refunds filed in the trailing 30 days — count and total amount. */
  refund_count_30d: number;
  refund_volume_cents_30d: number;
};

export type SecurityStats = {
  /** paykit.auth_failures rows in the trailing 24 hours. */
  failed_auth_24h: number;
  /** Distinct kit_slugs that hit the per-route rate limit in the trailing 24 hours. */
  rate_limited_kits_24h: number;
};

export type ActivityRow = {
  id: string;
  vendor_id: string;
  email: string | null;
  kit_slug: string;
  amount_cents: number;
  status: TxStatus;
  created_at: string;
  /** The vendor page, or null for a vendor that is not listed. */
  vendor_href: string | null;
};

export type AdminVendorListRow = AdminVendorRow & {
  status: VendorStatus;
  plan: VendorPlan;
  payeeName: string | null;
  transactionCount: number;
  createdAt: string;
  confirmedCount30d: number;
  refundCount30d: number;
  lastConfirmedAt: string | null;
};

export type VendorTriage = {
  /** Vendors needing attention then stuck ones, the overflow as one row each. */
  attention: AdminOverviewAttentionItem[];
  counts: Record<VendorStatus, number>;
  stallNamesFailed: boolean;
};

export type VendorPayment = {
  id: string;
  createdAt: string;
  amountCents: number;
  status: TxStatus;
  kitSlug: string;
};

export type VendorDetail = {
  name: string;
  email: string | null;
  status: VendorStatus;
  plan: VendorPlan;
  kind: PaymentConfigKind;
  payeeName: string | null;
  createdAt: string;
  confirmedCount: number;
  confirmedCount30d: number;
  refundCount30d: number;
  lastConfirmedAt: string | null;
  attention: AdminAttentionItem[];
  payments: VendorPayment[];
  activity: AuditLogEntry[];
  stallNamesFailed: boolean;
};

export const VENDOR_PAYMENT_LIMIT = 10;
export const OVERVIEW_ATTENTION_LIMIT = 5;
// The admin console spans every vendor, so it reads with the service-role
// client (RLS-exempt) rather than widening the per-vendor policies. Vendor
// identity lives on auth.users, resolved to email via the admin API — the
// primary "who is this vendor" identity, since payee_name is null for
// `kind='pointer'` rows (see the vendor_payment_config_kind_shape check in
// 0003_paykit_multi_method.sql) and can't stand in for every vendor alone.
async function emailByUserId(
  supabase: ServiceClient,
): Promise<Map<string, string | null>> {
  const { data } = await listAllUsers(supabase);
  return new Map((data?.users ?? []).map((u) => [u.id, u.email ?? null]));
}

/** Platform-wide totals for the overview stat tiles. */
export async function platformTotals(): Promise<PlatformTotals> {
  const supabase = await createServiceClient();
  const [vendors, transactions, refunds, plansRes] = await Promise.all([
    readAllRows((from, to) =>
      supabase
        .from("vendor_payment_config")
        .select("vendor_id")
        .order("vendor_id")
        .range(from, to),
    ),
    readAllRows((from, to) =>
      supabase
        .from("transactions")
        .select("id, status, amount_cents, created_at, confirmed_at")
        .order("id")
        .range(from, to),
    ),
    readAllRows((from, to) =>
      supabase
        .from("refunds")
        .select("refunded_amount_cents, created_at")
        .order("id")
        .range(from, to),
    ),
    readAllVendorPlans(supabase),
  ]);
  if (plansRes.error) throw new Error(`platformTotals: ${plansRes.error}`);
  const confirmed = transactions.filter((t) => t.status === "confirmed");

  const now = Date.now();
  const cutoff7d = now - 7 * MS_PER_DAY;
  const cutoff14d = now - 14 * MS_PER_DAY;
  const cutoff30d = now - 30 * MS_PER_DAY;
  const cutoff60d = now - 60 * MS_PER_DAY;
  const confirmedAt = (t: (typeof confirmed)[number]) =>
    Date.parse(t.confirmed_at ?? t.created_at);

  return {
    vendors: vendors.length,
    free_vendors: vendors.filter(
      (v) => (plansRes.plans.get(v.vendor_id) ?? "free") === "free",
    ).length,
    pro_vendors: vendors.filter(
      (v) => plansRes.plans.get(v.vendor_id) === "pro",
    ).length,
    transactions: transactions.length,
    confirmed_transactions: confirmed.length,
    confirmed_volume_cents: confirmed.reduce(
      (sum, t) => sum + t.amount_cents,
      0,
    ),
    confirmed_7d: confirmed.filter((t) => confirmedAt(t) >= cutoff7d).length,
    confirmed_prev_7d: confirmed.filter(
      (t) => confirmedAt(t) >= cutoff14d && confirmedAt(t) < cutoff7d,
    ).length,
    confirmed_volume_cents_30d: confirmed
      .filter((t) => confirmedAt(t) >= cutoff30d)
      .reduce((sum, t) => sum + t.amount_cents, 0),
    confirmed_volume_cents_prev_30d: confirmed
      .filter((t) => confirmedAt(t) >= cutoff60d && confirmedAt(t) < cutoff30d)
      .reduce((sum, t) => sum + t.amount_cents, 0),
    refund_count_30d: refunds.filter(
      (r) => Date.parse(r.created_at) >= cutoff30d,
    ).length,
    refund_volume_cents_30d: refunds
      .filter((r) => Date.parse(r.created_at) >= cutoff30d)
      .reduce((sum, r) => sum + r.refunded_amount_cents, 0),
  };
}

/**
 * Failed bearer-auth attempts (`auth_failures`) and rate-limit pressure
 * (`rate_limits` windows at their route's limit), for the overview page.
 * `key` is `${route}:${kitSlug}:${ip}` — the ip segment is whatever remains
 * after the first two colons, safe even for a colon-bearing IPv6 address.
 */
export async function securityStats(): Promise<SecurityStats> {
  const supabase = await createServiceClient();
  const cutoff24h = new Date(Date.now() - 24 * MS_PER_HOUR).toISOString();

  const [authRes, rlRes] = await Promise.all([
    supabase
      .from("auth_failures")
      .select("id", { count: "exact", head: true })
      .gte("created_at", cutoff24h),
    readAllRowsResult((from, to) =>
      supabase
        .from("rate_limits")
        .select("key, count")
        .gte("window_start", cutoff24h)
        .gte("count", PER_ROUTE_LIMIT)
        .order("key")
        .range(from, to),
    ),
  ]);
  if (authRes.error) throw new Error(`securityStats: ${authRes.error.message}`);
  if (rlRes.error) throw new Error(`securityStats: ${rlRes.error.message}`);

  // The query floor is the lowest limit; lookup windows have a higher one.
  const limited = (rlRes.data ?? []).filter(
    (row) =>
      !row.key.startsWith("checkout-lookup:") ||
      row.count >= CHECKOUT_LOOKUP_LIMIT,
  );
  const kitSlugs = new Set(
    limited.map((row) => row.key.split(":")[1]).filter(Boolean),
  );

  return {
    failed_auth_24h: authRes.count ?? 0,
    rate_limited_kits_24h: kitSlugs.size,
  };
}

/** The most recent transactions across every vendor, identity resolved to email. */
export async function recentActivity(limit = 15): Promise<ActivityRow[]> {
  const supabase = await createServiceClient();
  const { data, error } = await supabase
    .from("transactions")
    .select("id, vendor_id, kit_slug, amount_cents, status, created_at")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`recentActivity: ${error.message}`);

  const ids = [...new Set((data ?? []).map((tx) => tx.vendor_id))];
  const listed = new Set<string>();
  if (ids.length) {
    const configs = await supabase
      .from("vendor_payment_config")
      .select("vendor_id")
      .in("vendor_id", ids);
    if (configs.error) {
      throw new Error(`recentActivity: ${configs.error.message}`);
    }
    for (const c of configs.data ?? []) listed.add(c.vendor_id);
  }

  const emails = await emailByUserId(supabase);
  return (data ?? []).map((tx) => ({
    id: tx.id,
    vendor_id: tx.vendor_id,
    email: emails.get(tx.vendor_id) ?? null,
    kit_slug: tx.kit_slug,
    amount_cents: tx.amount_cents,
    status: tx.status,
    created_at: tx.created_at,
    vendor_href: listed.has(tx.vendor_id) ? vendorHref(tx.vendor_id) : null,
  }));
}

/**
 * The stall name. When stall names could not be read, the names paykit holds
 * stand in, so a failed read never says a vendor has none.
 */
function displayName(
  stalls: StallNames,
  vendor: {
    vendor_id: string;
    payee_name: string | null;
    label: string | null;
  },
  email: string | null | undefined,
): string {
  const stall = stalls.names.get(vendor.vendor_id);
  if (stall) return stall;
  if (!stalls.failed) return "No stall name";
  return vendor.payee_name ?? vendor.label ?? email ?? vendor.vendor_id;
}

/**
 * Every vendor with its health, most urgent first, then newest signup. The list
 * and the overview share this read, so their statuses cannot disagree.
 */
async function readVendorRows(supabase: ServiceClient) {
  const [vendors, transactions, refunds, stalls, plansRes, users] =
    await Promise.all([
      readAllRows((from, to) =>
        supabase
          .from("vendor_payment_config")
          .select("vendor_id, payee_name, label, created_at")
          .order("vendor_id")
          .range(from, to),
      ),
      readAllRows((from, to) =>
        supabase
          .from("transactions")
          .select("id, vendor_id, status, created_at, confirmed_at")
          .order("id")
          .range(from, to),
      ),
      readAllRows((from, to) =>
        supabase
          .from("refunds")
          .select("transaction_id, created_at")
          .order("id")
          .range(from, to),
      ),
      readStallNames(supabase),
      readAllVendorPlans(supabase),
      listAllUsers(supabase),
    ]);
  if (plansRes.error) throw new Error(`readVendorRows: ${plansRes.error}`);
  if (users.error) {
    throw new Error(`readVendorRows: ${users.error.message}`);
  }
  const emails = new Map(users.data?.users.map((u) => [u.id, u.email]));

  const txCounts = new Map<string, number>();
  for (const t of transactions) {
    txCounts.set(t.vendor_id, (txCounts.get(t.vendor_id) ?? 0) + 1);
  }

  const health = buildVendorHealth(
    vendors.map((v) => ({
      id: v.vendor_id,
      plan: plansRes.plans.get(v.vendor_id) ?? "free",
      configCreatedAt: v.created_at,
    })),
    transactions,
    refunds,
    Date.now(),
  );

  const rows = vendors
    .map((v) => {
      const signals = health.get(v.vendor_id)!;
      const row: AdminVendorListRow = {
        id: v.vendor_id,
        name: displayName(stalls, v, emails.get(v.vendor_id)),
        email: emails.get(v.vendor_id) ?? null,
        href: vendorHref(v.vendor_id),
        plan: plansRes.plans.get(v.vendor_id) ?? "free",
        payeeName: v.payee_name ?? v.label,
        transactionCount: txCounts.get(v.vendor_id) ?? 0,
        createdAt: v.created_at,
        ...signals,
      };
      return {
        row,
        stallName: stalls.names.get(v.vendor_id),
        searchable: [
          emails.get(v.vendor_id),
          stalls.names.get(v.vendor_id),
          v.payee_name,
          v.label,
          v.vendor_id,
        ],
      };
    })
    .sort(
      (a, b) =>
        statusRank(a.row.status) - statusRank(b.row.status) ||
        b.row.createdAt.localeCompare(a.row.createdAt),
    );

  return { rows, stallNamesFailed: stalls.failed };
}

/**
 * One page of vendors. Search spans two schemas, so matching and paging happen
 * here.
 */
export async function listVendors({
  q,
  status,
  page,
}: AdminVendorListState): Promise<{
  rows: AdminVendorListRow[];
  total: number;
  stallNamesFailed: boolean;
}> {
  const { rows, stallNamesFailed } = await readVendorRows(
    await createServiceClient(),
  );
  const needle = q.toLowerCase();
  const matching = rows
    .filter((v) =>
      v.searchable.some((field) => field?.toLowerCase().includes(needle)),
    )
    .map((v) => v.row)
    .filter((v) => !status || v.status === status);

  return { ...sliceAdminPage(matching, page), stallNamesFailed };
}

/** Vendors needing a look and the number in each status, for the overview. */
export async function vendorTriage(): Promise<VendorTriage> {
  const { rows, stallNamesFailed } = await readVendorRows(
    await createServiceClient(),
  );

  const counts: Record<VendorStatus, number> = {
    attention: 0,
    stuck: 0,
    quiet: 0,
    new: 0,
    healthy: 0,
  };
  for (const { row } of rows) counts[row.status] += 1;

  const flagged = rows.filter(
    ({ row }) => row.status === "attention" || row.status === "stuck",
  );
  const attention: AdminOverviewAttentionItem[] = flagged
    .slice(0, OVERVIEW_ATTENTION_LIMIT)
    .map(({ row, stallName }) => ({
      id: row.id,
      title: stallName ?? row.payeeName ?? row.email ?? row.id,
      detail: attentionFor(row)[0]?.title,
      href: row.href,
      status: row.status,
    }));

  const hidden = flagged.slice(OVERVIEW_ATTENTION_LIMIT);
  for (const status of ["attention", "stuck"] as const) {
    const more = hidden.filter(({ row }) => row.status === status).length;
    if (more === 0) continue;
    const total = counts[status];
    const titles = {
      attention:
        total === 1
          ? "See the 1 vendor that needs attention"
          : `See all ${total} vendors that need attention`,
      stuck:
        total === 1
          ? "See the 1 stuck vendor"
          : `See all ${total} stuck vendors`,
    };
    attention.push({
      id: `more-${status}`,
      title: titles[status],
      href: adminVendorListHref("/admin/vendors", {
        q: "",
        status,
        filters: {},
        page: 1,
      }),
    });
  }

  return { attention, counts, stallNamesFailed };
}

/**
 * One vendor's staff page, reading that vendor's rows only and no customer,
 * proof or account-number column. `undefined` means no such vendor.
 */
export async function loadVendor(
  id: string,
): Promise<VendorDetail | undefined> {
  if (!z.guid().safeParse(id).success) return undefined;
  const supabase = await createServiceClient();
  const config = await supabase
    .from("vendor_payment_config")
    .select("vendor_id, kind, payee_name, label, created_at")
    .eq("vendor_id", id)
    .maybeSingle();
  if (config.error) throw new Error(`loadVendor: ${config.error.message}`);
  const vendor = config.data;
  if (!vendor) return undefined;

  const [user, stalls, plan, transactions, refunds, activity] =
    await Promise.all([
      supabase.auth.admin.getUserById(vendor.vendor_id),
      readStallNames(supabase, [vendor.vendor_id]),
      readVendorPlan(supabase, vendor.vendor_id),
      readAllRows((from, to) =>
        supabase
          .from("transactions")
          .select(
            "id, vendor_id, kit_slug, amount_cents, status, created_at, confirmed_at",
          )
          .eq("vendor_id", vendor.vendor_id)
          .order("id")
          .range(from, to),
      ),
      readAllRows((from, to) =>
        supabase
          .from("refunds")
          .select("transaction_id, created_at, transactions!inner(vendor_id)")
          .eq("transactions.vendor_id", vendor.vendor_id)
          .order("id")
          .range(from, to),
      ),
      vendorActivity(supabase, vendor.vendor_id),
    ]);
  if (user.error) throw new Error(`loadVendor: ${user.error.message}`);
  if (plan === null) throw new Error("loadVendor: plan read failed");

  const health = buildVendorHealth(
    [{ id: vendor.vendor_id, plan, configCreatedAt: vendor.created_at }],
    transactions,
    refunds,
    Date.now(),
  ).get(vendor.vendor_id)!;

  return {
    name: displayName(stalls, vendor, user.data.user?.email),
    email: user.data.user?.email ?? null,
    status: health.status,
    plan,
    kind: vendor.kind,
    payeeName: vendor.payee_name ?? vendor.label,
    createdAt: vendor.created_at,
    confirmedCount: transactions.filter((t) => t.status === "confirmed").length,
    confirmedCount30d: health.confirmedCount30d,
    refundCount30d: health.refundCount30d,
    lastConfirmedAt: health.lastConfirmedAt,
    attention: attentionFor({
      status: health.status,
      createdAt: vendor.created_at,
      confirmedCount30d: health.confirmedCount30d,
      refundCount30d: health.refundCount30d,
    }),
    payments: [...transactions]
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice(0, VENDOR_PAYMENT_LIMIT)
      .map((t) => ({
        id: t.id,
        createdAt: t.created_at,
        amountCents: t.amount_cents,
        status: t.status,
        kitSlug: t.kit_slug,
      })),
    activity: activity.rows,
    stallNamesFailed: stalls.failed || activity.stallNamesFailed,
  };
}
