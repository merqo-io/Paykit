import { beforeEach, describe, expect, it, vi } from "vitest";
import { ADMIN_UNRECOGNISED_VENDOR } from "@merqo/ui/admin";

import { fakeClient, fakeDb, resetFakeDb } from "../../test/fake-admin-db";

const db = fakeDb();
vi.mock("@/lib/supabase/server", () => ({
  createServiceClient: vi.fn(async () => fakeClient(db)),
}));

import { listAudit } from "@/lib/admin-activity";
import {
  listVendors,
  loadVendor,
  OVERVIEW_ATTENTION_LIMIT,
  vendorTriage,
} from "@/lib/admin-data";

const V1 = "11111111-1111-4111-8111-111111111111";
const V2 = "22222222-2222-4222-8222-222222222222";
const V3 = "33333333-3333-4333-8333-333333333333";
const STAFF = "99999999-9999-4999-8999-999999999999";
const BOOKING = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

const daysAgo = (n: number) =>
  new Date(Date.now() - n * 86_400_000).toISOString();

const config = (vendor_id: string, created: number, extra = {}) => ({
  vendor_id,
  kind: "paynow",
  payee_name: null,
  label: null,
  created_at: daysAgo(created),
  ...extra,
});

const tx = (id: string, vendor_id: string, extra = {}) => ({
  id,
  vendor_id,
  kit_slug: "qkit",
  amount_cents: 500,
  status: "confirmed",
  created_at: daysAgo(1),
  confirmed_at: daysAgo(1),
  ...extra,
});

const audit = (id: string, extra = {}) => ({
  id,
  admin_id: V1,
  action: "record_refund",
  target_id: BOOKING,
  detail: null,
  created_at: "2026-07-02T00:00:00Z",
  ...extra,
});

const listState = { q: "", status: null, page: 1, filters: {} };
const logState = { action: null, from: null, to: null, page: 1 };

beforeEach(() => {
  vi.restoreAllMocks();
  resetFakeDb(db);
  db.users = [
    { id: V1, email: "kopi@example.com" },
    { id: V2, email: "bakery@example.com" },
    { id: STAFF, email: "staff@merqo.io" },
  ];
  db.tables = {
    vendor_payment_config: [
      config(V1, 30, { payee_name: "Tan Kopi" }),
      config(V2, 1, { kind: "pointer", label: "Pay with PayLah" }),
    ],
    vendor_profile: [{ vendor_id: V1, stall_name: "Kopitiam Cart" }],
    transactions: [
      tx("t1", V1, { created_at: daysAgo(2) }),
      tx("t2", V1),
      tx("t3", V2, { status: "pending", confirmed_at: null }),
    ],
    refunds: [],
  };
});

describe("listVendors", () => {
  it("shows stall name, payee, plan, count and status, most urgent first", async () => {
    db.tables.vendor_entitlements = [
      {
        vendor_id: V1,
        tier: "paid",
        valid_until: null,
        event_pass_starts_at: null,
        event_pass_ends_at: null,
      },
    ];
    const { rows, total } = await listVendors(listState);

    expect(total).toBe(2);
    expect(rows).toEqual([
      expect.objectContaining({
        id: V2,
        name: "No stall name",
        email: "bakery@example.com",
        href: `/admin/vendors/${V2}`,
        plan: "free",
        payeeName: "Pay with PayLah",
        transactionCount: 1,
        status: "new",
      }),
      expect.objectContaining({
        id: V1,
        name: "Kopitiam Cart",
        payeeName: "Tan Kopi",
        plan: "pro",
        transactionCount: 2,
        status: "healthy",
      }),
    ]);
  });

  it.each([
    ["email", "KOPI@EXAMPLE"],
    ["stall name", "kopitiam"],
    ["payee name", "tan k"],
    ["id", V1.slice(0, 8)],
  ])("searches by %s", async (_field, q) => {
    const { rows } = await listVendors({ ...listState, q });
    expect(rows.map((r) => r.id)).toEqual([V1]);
  });

  it("filters by status", async () => {
    const { rows, total } = await listVendors({ ...listState, status: "new" });
    expect(total).toBe(1);
    expect(rows[0].id).toBe(V2);
  });

  it("pages 25 at a time and keeps the full total", async () => {
    db.tables.vendor_payment_config = Array.from({ length: 30 }, (_, i) =>
      config(`vendor-${String(i).padStart(2, "0")}`, 30),
    );
    const second = await listVendors({ ...listState, page: 2 });
    expect(second.total).toBe(30);
    expect(second.rows).toHaveLength(5);
  });

  it.each([
    "vendor_payment_config",
    "transactions",
    "refunds",
    "vendor_entitlements",
  ])("throws when the %s read fails", async (table) => {
    db.errors[table] = { message: "boom" };
    await expect(listVendors(listState)).rejects.toThrow();
  });

  it("keeps the list when stall names fail, and logs the error", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    db.errors.vendor_profile = { message: "no merqo schema" };
    const { rows, stallNamesFailed } = await listVendors(listState);

    expect(stallNamesFailed).toBe(true);
    expect(rows.map((r) => r.name)).toEqual(["Pay with PayLah", "Tan Kopi"]);
    expect(log).toHaveBeenCalledWith(
      "stall names read failed",
      "no merqo schema",
    );
  });

  it("throws when the user list fails, so email search cannot read as empty", async () => {
    db.usersError = { message: "boom" };
    await expect(listVendors(listState)).rejects.toThrow("boom");
  });
});

describe("listVendors health columns", () => {
  it("carries the 30 day confirmed and refund counts and the last payment", async () => {
    db.tables.refunds = [
      { id: "r1", transaction_id: "t1", created_at: daysAgo(1) },
    ];
    const { rows } = await listVendors(listState);
    const kopi = rows.find((row) => row.id === V1)!;

    expect(kopi.confirmedCount30d).toBe(2);
    expect(kopi.refundCount30d).toBe(1);
    expect(kopi.lastConfirmedAt).toBe(db.tables.transactions[1].confirmed_at);
    expect(rows.find((row) => row.id === V2)!.lastConfirmedAt).toBeNull();
  });
});

describe("vendorTriage", () => {
  const id = (n: number) =>
    `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

  it("counts every status and lists nothing when no vendor is flagged", async () => {
    const triage = await vendorTriage();

    expect(triage.attention).toEqual([]);
    expect(triage.counts).toEqual({
      attention: 0,
      stuck: 0,
      quiet: 0,
      new: 1,
      healthy: 1,
    });
  });

  it("lists attention before stuck, with the reason and the vendor page", async () => {
    db.tables.vendor_payment_config.push(config(V3, 10));
    db.tables.refunds = [1, 2, 3].map((n) => ({
      id: `r${n}`,
      transaction_id: "t1",
      created_at: daysAgo(1),
    }));

    const { attention } = await vendorTriage();

    expect(attention).toEqual([
      expect.objectContaining({
        title: "Kopitiam Cart",
        detail: "3 refunds in the last 30 days. 3 or more needs a look.",
        href: `/admin/vendors/${V1}`,
        status: "attention",
      }),
      expect.objectContaining({
        title: V3,
        detail: "No confirmed payment yet, 10 days after setting up payments.",
        href: `/admin/vendors/${V3}`,
        status: "stuck",
      }),
    ]);
  });

  it("shows the first few and links to the filtered list for the rest", async () => {
    db.tables.vendor_payment_config = Array.from(
      { length: OVERVIEW_ATTENTION_LIMIT + 2 },
      (_, n) => config(id(n), 10),
    );

    const { attention, counts } = await vendorTriage();

    expect(attention).toHaveLength(OVERVIEW_ATTENTION_LIMIT + 1);
    expect(attention.at(-1)).toEqual({
      id: "more-stuck",
      title: `See all ${counts.stuck} stuck vendors`,
      href: "/admin/vendors?status=stuck",
    });
  });

  it("names a single overflow vendor in the singular", async () => {
    db.tables.vendor_payment_config = Array.from(
      { length: OVERVIEW_ATTENTION_LIMIT + 1 },
      (_, n) => config(id(n), 10),
    );
    const flagged = Array.from({ length: OVERVIEW_ATTENTION_LIMIT }, (_, n) =>
      id(n),
    );
    db.tables.transactions = flagged.map((vendorId, n) =>
      tx(`a${n}`, vendorId),
    );
    db.tables.refunds = flagged.flatMap((_, n) =>
      [1, 2, 3].map((r) => ({
        id: `r${n}-${r}`,
        transaction_id: `a${n}`,
        created_at: daysAgo(1),
      })),
    );

    const { attention } = await vendorTriage();

    expect(attention.at(-1)).toEqual({
      id: "more-stuck",
      title: "See the 1 stuck vendor",
      href: "/admin/vendors?status=stuck",
    });
  });

  it("throws on a failed read, so it cannot read as nothing to do", async () => {
    db.errors.transactions = { message: "boom" };
    await expect(vendorTriage()).rejects.toThrow();
  });
});

describe("listAudit", () => {
  beforeEach(() => {
    db.tables.admin_audit = [
      audit("a1", { admin_id: V1 }),
      audit("a2", {
        admin_id: STAFF,
        action: "set_vendor_plan",
        target_id: V1,
        detail: { plan: "pro", reason: "private note" },
        created_at: "2026-07-03T00:00:00Z",
      }),
      audit("a3", {
        admin_id: V2,
        action: "merqo_vendor_provision",
        target_id: V2,
        detail: { actor: "merqo_system", needs_setup: false, plan: "free" },
        created_at: "2026-07-04T00:00:00Z",
      }),
      audit("a4", {
        admin_id: V2,
        action: "cancel_booking",
        detail: {
          reason: "customer Ali 91234567 cancelled",
          customer_name: "Ali",
          refund_amount_cents: 250,
          refund_recorded: true,
        },
        created_at: "2026-07-01T00:00:00Z",
      }),
    ];
  });

  it("maps rows newest first with actors and readable summaries", async () => {
    const { rows, total } = await listAudit(logState);

    expect(total).toBe(4);
    expect(rows.map((r) => r.id)).toEqual(["a3", "a2", "a1", "a4"]);
    expect(rows[0]).toMatchObject({
      actor: "Merqo (system)",
      target: "bakery@example.com",
      targetHref: `/admin/vendors/${V2}`,
      detail: "Needs setup: no, Plan: free",
    });
    expect(rows[1]).toMatchObject({
      actor: "staff@merqo.io",
      target: "Kopitiam Cart",
      targetHref: `/admin/vendors/${V1}`,
      detail: "Plan: pro",
    });
  });

  it("puts booking and transaction ids in the summary, never in a vendor link", async () => {
    const { rows } = await listAudit(logState);
    const refund = rows.find((r) => r.id === "a1")!;
    const cancel = rows.find((r) => r.id === "a4")!;
    expect(refund.detail).toBe(`Transaction ${BOOKING}`);
    expect(cancel.detail).toBe(
      `Booking ${BOOKING}, Refund S$2.50, Refund recorded: yes`,
    );
    for (const row of [refund, cancel]) {
      expect(row.target).toBeNull();
      expect(row.targetHref).toBeUndefined();
    }
  });

  it("never carries free text from detail", async () => {
    const { rows } = await listAudit(logState);
    expect(JSON.stringify(rows)).not.toMatch(/Ali|91234567|private note/);
  });

  it("does not link a target that is not a listed vendor", async () => {
    db.tables.admin_audit = [
      audit("a5", { action: "set_vendor_plan", target_id: V3 }),
    ];
    const { rows } = await listAudit(logState);
    expect(rows[0].target).toBe(V3);
    expect(rows[0].targetHref).toBeUndefined();
  });

  it("falls back to the admin id when no user resolves", async () => {
    db.tables.admin_audit = [audit("a6", { admin_id: V3 })];
    expect((await listAudit(logState)).rows[0].actor).toBe(V3);
  });

  it("shows a vendor's rows as actor or target, and names the vendor", async () => {
    const res = await listAudit({ ...logState, vendor: V1 });
    expect(res.vendorName).toBe("Kopitiam Cart");
    expect(res.rows.map((r) => r.id)).toEqual(["a2", "a1"]);
  });

  it("includes rows where the vendor is only the actor", async () => {
    const res = await listAudit({ ...logState, vendor: V2 });
    expect(res.rows.map((r) => r.id)).toEqual(["a3", "a4"]);
  });

  it.each([ADMIN_UNRECOGNISED_VENDOR, "abc", `${V1},id.not.is.null`, `${V1})`])(
    "gives an empty log, not the whole one, for vendor %s",
    async (vendor) => {
      await expect(listAudit({ ...logState, vendor })).resolves.toEqual({
        rows: [],
        total: 0,
      });
      expect(db.selects).toEqual([]);
    },
  );

  it("filters by action and by whole Singapore days", async () => {
    const byAction = await listAudit({ ...logState, action: "cancel_booking" });
    expect(byAction.rows.map((r) => r.id)).toEqual(["a4"]);

    db.tables.admin_audit = [
      audit("before", { created_at: "2026-06-30T15:59:59Z" }),
      audit("start", { created_at: "2026-06-30T16:00:00Z" }),
      audit("end", { created_at: "2026-07-01T15:59:59Z" }),
      audit("after", { created_at: "2026-07-01T16:00:00Z" }),
    ];
    const byDay = await listAudit({
      ...logState,
      from: "2026-07-01",
      to: "2026-07-01",
    });
    expect(byDay.rows.map((r) => r.id)).toEqual(["end", "start"]);
  });

  it("counts the matching rows when the page is past the end", async () => {
    await expect(
      listAudit({ ...logState, page: 9, vendor: V2 }),
    ).resolves.toMatchObject({ rows: [], total: 2 });
  });

  it("keeps the log when stall names fail, naming vendors by payee", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    db.errors.vendor_profile = { message: "boom" };
    const res = await listAudit({ ...logState, vendor: V1 });

    expect(res).toMatchObject({
      stallNamesFailed: true,
      vendorName: "Tan Kopi",
      total: 2,
    });
    expect(res.rows[0].target).toBe("Tan Kopi");
  });

  it.each([
    [{ message: "auth down", code: "unexpected_failure" }, 1],
    [{ message: "gone", code: "user_not_found" }, 0],
  ])("logs a failed user lookup unless the user is gone", async (error, n) => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    db.tables.admin_audit = [audit("a7", { admin_id: V3 })];
    db.usersError = error;

    expect((await listAudit(logState)).rows).toHaveLength(1);
    expect(log).toHaveBeenCalledTimes(n);
  });

  it("throws when the read fails", async () => {
    db.errors.admin_audit = { message: "boom" };
    await expect(listAudit(logState)).rejects.toThrow("listAudit: boom");
  });
});

describe("loadVendor", () => {
  it.each(["abc", "", `${V1},x`])(
    "has no vendor for the malformed id %j and reads nothing",
    async (id) => {
      await expect(loadVendor(id)).resolves.toBeUndefined();
      expect(db.selects).toEqual([]);
    },
  );

  it("has no vendor for an unknown id", async () => {
    await expect(loadVendor(V3)).resolves.toBeUndefined();
  });

  it("reads one vendor's numbers, latest payments and activity", async () => {
    db.tables.transactions = [
      ...Array.from({ length: 12 }, (_, i) =>
        tx(`p${i}`, V1, { created_at: daysAgo(i + 1) }),
      ),
      tx("other", V2),
    ];
    db.tables.refunds = [
      { id: "r1", transaction_id: "p0", created_at: daysAgo(1) },
      { id: "r2", transaction_id: "other", created_at: daysAgo(1) },
    ];
    db.tables.admin_audit = [audit("a1")];

    const vendor = (await loadVendor(V1))!;

    expect(vendor).toMatchObject({
      name: "Kopitiam Cart",
      email: "kopi@example.com",
      payeeName: "Tan Kopi",
      kind: "paynow",
      plan: "free",
      status: "healthy",
      confirmedCount: 12,
      confirmedCount30d: 12,
      refundCount30d: 1,
      attention: [],
    });
    expect(vendor.payments.map((p) => p.id)).toEqual(
      Array.from({ length: 10 }, (_, i) => `p${i}`),
    );
    expect(vendor.activity.map((a) => a.id)).toEqual(["a1"]);
  });

  it("selects no customer, proof or account-number column and writes nothing", async () => {
    await loadVendor(V1);
    await listVendors(listState);
    const columns = db.selects.map((s) => s.columns).join(",");
    expect(columns).not.toMatch(
      /\*|customer|proof|phone|contact|mobile|uen|qr_|url|reference/,
    );
    expect(db.writes).toEqual([]);
  });

  it("keeps the vendor when stall names fail", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    db.errors.vendor_profile = { message: "boom" };
    await expect(loadVendor(V1)).resolves.toMatchObject({
      name: "Tan Kopi",
      stallNamesFailed: true,
    });
  });

  it("explains refunds from the numbers the rule uses", async () => {
    db.tables.refunds = [1, 2, 3].map((i) => ({
      id: `r${i}`,
      transaction_id: "t1",
      created_at: daysAgo(1),
    }));
    const vendor = (await loadVendor(V1))!;
    expect(vendor.status).toBe("attention");
    expect(vendor.attention[0].title).toBe(
      "3 refunds in the last 30 days. 3 or more needs a look.",
    );
  });

  it("explains a high refund rate", async () => {
    db.tables.transactions = [1, 2, 3, 4, 5].map((i) => tx(`t${i}`, V1));
    db.tables.refunds = [1, 2].map((i) => ({
      id: `r${i}`,
      transaction_id: "t1",
      created_at: daysAgo(1),
    }));
    expect((await loadVendor(V1))!.attention[0].title).toBe(
      "Refunds in the last 30 days: 2, against 5 confirmed payments. That is more than 20%.",
    );
  });

  it("explains a stuck vendor", async () => {
    db.tables.transactions = [];
    const vendor = (await loadVendor(V1))!;
    expect(vendor.status).toBe("stuck");
    expect(vendor.attention[0].title).toBe(
      "No confirmed payment yet, 30 days after setting up payments.",
    );
  });

  it("explains a new Pro vendor with no payment", async () => {
    db.tables.vendor_entitlements = [
      {
        vendor_id: V2,
        tier: "paid",
        valid_until: null,
        event_pass_starts_at: null,
        event_pass_ends_at: null,
      },
    ];
    expect((await loadVendor(V2))!.attention[0].title).toBe(
      "On the Pro plan but has no confirmed payment yet.",
    );
  });

  it.each([
    "vendor_payment_config",
    "transactions",
    "refunds",
    "vendor_entitlements",
    "admin_audit",
  ])("throws when the %s read fails", async (table) => {
    db.errors[table] = { message: "boom" };
    await expect(loadVendor(V1)).rejects.toThrow();
  });
});
