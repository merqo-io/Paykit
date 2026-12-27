import {
  ADMIN_PAGE_SIZE,
  adminActivityRange,
  adminAuditEntry,
  type AdminActivityState,
} from "@merqo/ui/admin";
import { formatMoney, type AuditLogEntry } from "@merqo/ui";
import { z } from "zod";

import { readStallNames, vendorHref } from "@/lib/admin-stalls";
import { createServiceClient } from "@/lib/supabase/server";
import type { Json } from "@/lib/types";

type ServiceClient = Awaited<ReturnType<typeof createServiceClient>>;

const VENDOR_ACTIVITY_LIMIT = 10;
const AUDIT_COLUMNS = "id, admin_id, action, target_id, detail, created_at";
/** Actions whose `target_id` is a vendor. Booking and refund rows carry their own ids. */
const VENDOR_TARGET_ACTIONS = ["set_vendor_plan", "merqo_vendor_provision"];
const BOOKING_ACTIONS = [
  "create_booking",
  "create_balance_checkout",
  "cancel_booking",
  "reschedule_booking",
];

type AuditRow = {
  id: string;
  admin_id: string;
  action: string;
  target_id: string | null;
  detail: Json;
  created_at: string;
};

function detailObject(detail: Json): Record<string, Json | undefined> {
  return detail !== null && typeof detail === "object" && !Array.isArray(detail)
    ? detail
    : {};
}

const MONEY_DETAIL: Record<string, string> = {
  amount_cents: "Amount",
  total_amount_cents: "Total",
  deposit_amount_cents: "Deposit",
  balance_amount_cents: "Balance",
  refunded_amount_cents: "Refunded",
  refund_amount_cents: "Refund",
  monthly_cents: "Monthly price",
};
const DATE_DETAIL: Record<string, string> = {
  event_date: "Event date",
  previous_event_date: "Old event date",
  new_event_date: "New event date",
  previous_balance_due_date: "Old balance due date",
  new_balance_due_date: "New balance due date",
};
const FLAG_DETAIL: Record<string, string> = {
  refund_recorded: "Refund recorded",
  already_existed: "Already set up",
  needs_setup: "Needs setup",
};
const DATE_VALUE = /^\d{4}-\d{2}-\d{2}$/;

function detailPart(key: string, value: Json | undefined): string | null {
  if (Object.hasOwn(MONEY_DETAIL, key) && typeof value === "number") {
    return `${MONEY_DETAIL[key]} ${formatMoney(value)}`;
  }
  if (
    Object.hasOwn(DATE_DETAIL, key) &&
    typeof value === "string" &&
    DATE_VALUE.test(value)
  ) {
    return `${DATE_DETAIL[key]} ${value}`;
  }
  if (Object.hasOwn(FLAG_DETAIL, key) && typeof value === "boolean") {
    return `${FLAG_DETAIL[key]}: ${value ? "yes" : "no"}`;
  }
  if (key === "plan" && (value === "free" || value === "pro")) {
    return `Plan: ${value}`;
  }
  return null;
}

/**
 * A readable line built only from known amounts, dates and flags. Anything else
 * in `detail` may be text a vendor typed about a customer, so it is never shown.
 */
function auditSummary(row: AuditRow): string | null {
  const parts: (string | null)[] = [];
  if (row.target_id && !VENDOR_TARGET_ACTIONS.includes(row.action)) {
    let kind = "Reference";
    if (BOOKING_ACTIONS.includes(row.action)) kind = "Booking";
    if (row.action === "record_refund") kind = "Transaction";
    parts.push(`${kind} ${row.target_id}`);
  }
  for (const [key, value] of Object.entries(detailObject(row.detail))) {
    parts.push(detailPart(key, value));
  }
  return parts.filter(Boolean).join(", ") || null;
}

/**
 * `admin_audit` rows as the shared table shows them. Only a vendor with a
 * payment config has a page, so only those get a link, and none links to
 * `currentVendorId`, the page already open.
 */
async function toAuditEntries(
  supabase: ServiceClient,
  rows: AuditRow[],
  currentVendorId?: string,
): Promise<{ rows: AuditLogEntry[]; stallNamesFailed: boolean }> {
  if (rows.length === 0) return { rows: [], stallNamesFailed: false };
  const targetOf = (r: AuditRow) =>
    VENDOR_TARGET_ACTIONS.includes(r.action) ? r.target_id : null;
  const targets = [
    ...new Set(rows.map(targetOf).filter((id): id is string => id !== null)),
  ];

  const listed = new Map<
    string,
    { payee: string | null; label: string | null }
  >();
  let stalls = { names: new Map<string, string>(), failed: false };
  if (targets.length) {
    const [configs, names] = await Promise.all([
      supabase
        .from("vendor_payment_config")
        .select("vendor_id, payee_name, label")
        .in("vendor_id", targets),
      readStallNames(supabase, targets),
    ]);
    if (configs.error) {
      throw new Error(`auditEntries: ${configs.error.message}`);
    }
    for (const c of configs.data ?? []) {
      listed.set(c.vendor_id, { payee: c.payee_name, label: c.label });
    }
    stalls = names;
  }

  const emails = new Map<string, string>();
  await Promise.all(
    [...new Set([...rows.map((r) => r.admin_id), ...targets])].map(
      async (id) => {
        // A deleted account has no user left to name; its id still shows.
        const { data, error } = await supabase.auth.admin.getUserById(id);
        if (error && error.code !== "user_not_found") {
          console.error("audit user lookup failed", error.message);
        }
        if (data.user?.email) emails.set(id, data.user.email);
      },
    ),
  );

  const nameOf = (id: string) => {
    const own = listed.get(id);
    // The button label stands in only when stall names could not be read.
    const label = stalls.failed ? own?.label : null;
    return stalls.names.get(id) ?? own?.payee ?? label ?? emails.get(id) ?? id;
  };

  const entries = rows.map((r) => {
    const vendorId = targetOf(r);
    const target = vendorId === null ? null : nameOf(vendorId);
    const entry = adminAuditEntry({
      ...r,
      // Withheld: the shared mapper shows `detail.reason`, which is free text.
      detail: null,
      actor:
        detailObject(r.detail).actor === "merqo_system"
          ? "Merqo (system)"
          : (emails.get(r.admin_id) ?? r.admin_id),
      target,
      summary: auditSummary(r),
    });
    if (vendorId === null || vendorId === currentVendorId) return entry;
    if (!listed.has(vendorId)) return entry;
    return { ...entry, targetHref: vendorHref(vendorId) };
  });
  return { rows: entries, stallNamesFailed: stalls.failed };
}

/**
 * Audit rows about one vendor: done to them, or by them (vendor actions are
 * logged with the vendor as `admin_id`). The activity log and the vendor page
 * share this. `vendorId` goes into the filter string: pass only a checked UUID.
 */
function vendorAuditRows(
  supabase: ServiceClient,
  vendorId: string,
  options?: { count: "exact"; head?: boolean },
) {
  return supabase
    .from("admin_audit")
    .select(AUDIT_COLUMNS, options)
    .or(`target_id.eq.${vendorId},admin_id.eq.${vendorId}`);
}

/** What the Activity page calls the vendor it is filtered to. */
async function filteredVendor(
  supabase: ServiceClient,
  vendorId: string,
): Promise<{ vendorName?: string; stallNamesFailed: boolean }> {
  const stalls = await readStallNames(supabase, [vendorId]);
  let name: string | null | undefined = stalls.names.get(vendorId);
  if (stalls.failed) {
    const config = await supabase
      .from("vendor_payment_config")
      .select("payee_name, label")
      .eq("vendor_id", vendorId)
      .maybeSingle();
    if (config.error) throw new Error(`listAudit: ${config.error.message}`);
    name = config.data?.payee_name ?? config.data?.label;
  }
  return {
    ...(name ? { vendorName: name } : {}),
    stallNamesFailed: stalls.failed,
  };
}

/**
 * One newest-first page of the audit log, filtered and counted in SQL: every
 * vendor's, or `state.vendor`'s. A vendor value that is not a UUID gives no
 * rows, never the whole log.
 */
export async function listAudit(state: AdminActivityState): Promise<{
  rows: AuditLogEntry[];
  total: number;
  vendorName?: string;
  stallNamesFailed?: boolean;
}> {
  const vendor = state.vendor ?? undefined;
  if (vendor !== undefined && !z.guid().safeParse(vendor).success) {
    return { rows: [], total: 0 };
  }

  const supabase = await createServiceClient();
  const named =
    vendor === undefined
      ? { stallNamesFailed: false }
      : await filteredVendor(supabase, vendor);
  const { fromInclusive, toExclusive } = adminActivityRange(state);
  // The page and the past-the-end count must apply the same filters.
  const matching = (options: { count: "exact"; head?: boolean }) => {
    let query =
      vendor === undefined
        ? supabase.from("admin_audit").select(AUDIT_COLUMNS, options)
        : vendorAuditRows(supabase, vendor, options);
    if (state.action) query = query.eq("action", state.action);
    if (fromInclusive) query = query.gte("created_at", fromInclusive);
    if (toExclusive) query = query.lt("created_at", toExclusive);
    return query;
  };
  const start = (state.page - 1) * ADMIN_PAGE_SIZE;
  const { data, count, error } = await matching({ count: "exact" })
    .order("created_at", { ascending: false })
    // Settles equal timestamps, so no row repeats or goes missing across pages.
    .order("id", { ascending: false })
    .range(start, start + ADMIN_PAGE_SIZE - 1);
  // PostgREST rejects an offset past the last row without a count.
  if (error?.code === "PGRST103") {
    const past = await matching({ count: "exact", head: true });
    if (past.error) throw new Error(`listAudit: ${past.error.message}`);
    return { rows: [], total: past.count ?? 0, ...named };
  }
  if (error) throw new Error(`listAudit: ${error.message}`);
  const entries = await toAuditEntries(supabase, data ?? []);
  return {
    ...named,
    rows: entries.rows,
    total: count ?? 0,
    stallNamesFailed: named.stallNamesFailed || entries.stallNamesFailed,
  };
}

/** The latest audit rows about one vendor, for their own staff page. */
export async function vendorActivity(
  supabase: ServiceClient,
  id: string,
): Promise<{ rows: AuditLogEntry[]; stallNamesFailed: boolean }> {
  const { data, error } = await vendorAuditRows(supabase, id)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(VENDOR_ACTIVITY_LIMIT);
  if (error) throw new Error(`vendorActivity: ${error.message}`);
  return toAuditEntries(supabase, data ?? [], id);
}
