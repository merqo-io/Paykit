import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

const { fromMock, listUsersMock } = vi.hoisted(() => ({
  fromMock: vi.fn(),
  listUsersMock: vi.fn(),
}));
vi.mock("@/lib/supabase/server", () => ({
  createServiceClient: vi.fn(async () => ({
    from: fromMock,
    auth: { admin: { listUsers: listUsersMock } },
  })),
}));

import { GET } from "@/app/api/merqo/vendor-metrics/route";

/** Local copy of merqo's `vendorMetricsPayloadSchema`. */
const contract = z.object({
  product: z.string(),
  generated_at: z.iso.datetime(),
  metrics: z
    .array(
      z.object({
        key: z.string(),
        label: z.string(),
        value: z.string(),
        hint: z.string().optional(),
      }),
    )
    .max(8),
});

type Row = Record<string, string | number | null>;
type Tables = {
  vendor_entitlements: Row[];
  transactions: Row[];
  refunds: Row[];
};
type FailingRead = keyof Tables | "count";

/** The API's row cap: a longer result comes back cut, without an error. */
const MAX_ROWS = 1000;

let tables: Tables;
let failing: FailingRead | null;

/** Applies the filters for real, so a dropped filter changes the totals. */
function query(table: keyof Tables) {
  const filters: ((row: Row) => boolean)[] = [];
  let head = false;
  let inner = false;
  /** As PostgREST does, an embed filter drops parents only on an inner join. */
  const where = (column: string, test: (value: Row[string]) => boolean) => {
    const [name, field] = column.split(".");
    filters.push((row) => {
      if (!field) return test(row[name]);
      if (!inner) return true;
      const parent = tables.transactions.find(
        (t) => t.id === row.transaction_id,
      );
      return parent !== undefined && test(parent[field]);
    });
    return builder;
  };
  const run = () => {
    const failed = failing === (head ? "count" : table);
    const rows = tables[table].filter((row) => filters.every((f) => f(row)));
    return {
      data: failed || head ? null : rows,
      count: failed ? null : rows.length,
      error: failed ? { message: "boom" } : null,
    };
  };
  const builder = {
    select(columns: string, options?: { head?: boolean }) {
      head = options?.head ?? false;
      inner = columns.includes("transactions!inner(");
      return builder;
    },
    eq: (column: string, value: string) => where(column, (v) => v === value),
    gte: (column: string, value: string) =>
      where(column, (v) => Date.parse(String(v)) >= Date.parse(value)),
    lt: (column: string, value: string) =>
      where(column, (v) => Date.parse(String(v)) < Date.parse(value)),
    order: () => builder,
    range(from: number, to: number) {
      const result = run();
      return Promise.resolve({
        ...result,
        data:
          result.data?.slice(from, Math.min(to + 1, from + MAX_ROWS)) ?? null,
      });
    },
    maybeSingle() {
      const result = run();
      return Promise.resolve({ ...result, data: result.data?.[0] ?? null });
    },
    then(resolve: (value: ReturnType<typeof run>) => void) {
      resolve(run());
    },
  };
  return builder;
}

function payment(
  id: string,
  cents: number,
  createdAt: string,
  extra: Row = {},
): Row {
  return {
    id,
    vendor_id: "u1",
    status: "confirmed",
    amount_cents: cents,
    created_at: createdAt,
    ...extra,
  };
}

function refund(transactionId: string, cents: number): Row {
  return {
    transaction_id: transactionId,
    refunded_amount_cents: cents,
    created_at: "2026-12-23T03:00:00.000Z",
  };
}

const PRO: Row = {
  vendor_id: "u1",
  tier: "paid",
  valid_until: null,
  event_pass_starts_at: null,
  event_pass_ends_at: null,
};

const TODAY = "2026-12-23T02:00:00.000Z";
const THREE_DAYS_AGO = "2026-12-20T02:00:00.000Z";

function get(email = "vendor@business.sg", auth: string | null = "Bearer s") {
  return GET(
    new Request(
      `http://localhost/api/merqo/vendor-metrics?email=${encodeURIComponent(email)}`,
      { headers: auth ? { Authorization: auth } : {} },
    ),
  );
}

async function values() {
  const res = await get();
  expect(res.status).toBe(200);
  return contract.parse(await res.json()).metrics.map((m) => m.value);
}

describe("GET /api/merqo/vendor-metrics (paykit)", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-23T04:00:00.000Z"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubEnv("MERQO_METRICS_SECRET", "s");
    listUsersMock.mockReset().mockResolvedValue({
      data: { users: [{ id: "u1", email: "Vendor@Business.sg" }] },
      error: null,
    });
    tables = { vendor_entitlements: [PRO], transactions: [], refunds: [] };
    failing = null;
    fromMock.mockReset().mockImplementation(query);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("returns the contract shape for a Pro vendor", async () => {
    tables.transactions = [
      payment("a", 1250, TODAY),
      payment("b", 2000, THREE_DAYS_AGO),
      payment("c", 900, TODAY, { status: "claimed" }),
      payment("d", 700, TODAY, { status: "pending" }),
    ];
    const res = await get();
    expect(res.status).toBe(200);
    const body = contract.parse(await res.json());
    expect(body.product).toBe("paykit");
    expect(body.generated_at).toBe("2026-12-23T04:00:00.000Z");
    expect(body.metrics.map((m) => [m.key, m.value])).toEqual([
      ["collected_7d", "S$32.50"],
      ["confirmed_payments_7d", "2"],
      ["waiting_to_confirm", "1"],
    ]);
  });

  it("returns zeros for a vendor with no activity", async () => {
    expect(await values()).toEqual(["S$0.00", "0", "0"]);
  });

  it("never counts another vendor's rows", async () => {
    const other = { vendor_id: "u2" };
    tables.transactions = [
      payment("a", 100, TODAY),
      payment("x", 9000, TODAY, other),
      payment("y", 9000, TODAY, { ...other, status: "claimed" }),
    ];
    tables.refunds = [refund("x", 5000)];
    expect(await values()).toEqual(["S$1.00", "1", "0"]);
  });

  it("bounds the window on Singapore day edges", async () => {
    tables.transactions = [
      payment("before", 1, "2026-12-16T15:59:59.999Z"),
      payment("first", 100, "2026-12-16T16:00:00.000Z"),
      payment("last", 200, "2026-12-23T15:59:59.999Z"),
      payment("after", 4, "2026-12-23T16:00:00.000Z"),
    ];
    expect(await values()).toEqual(["S$3.00", "2", "0"]);
  });

  it("counts every payment waiting to be confirmed, however old", async () => {
    tables.transactions = [
      payment("old", 100, "2026-01-01T00:00:00.000Z", { status: "claimed" }),
    ];
    expect(await values()).toEqual(["S$0.00", "0", "1"]);
  });

  it("takes a refund recorded today off the earlier payment's period", async () => {
    tables.transactions = [
      payment("in", 1000, THREE_DAYS_AGO),
      payment("out", 1000, "2026-12-10T02:00:00.000Z"),
      payment("today", 500, TODAY),
    ];
    tables.refunds = [refund("in", 300), refund("out", 1000)];
    expect(await values()).toEqual(["S$12.00", "2", "0"]);

    tables.vendor_entitlements = [];
    expect(await values()).toEqual(["S$5.00", "1", "0"]);
  });

  it("takes partial and full refunds off without dropping the payments", async () => {
    tables.transactions = [
      payment("part", 1000, TODAY),
      payment("full", 800, TODAY),
    ];
    tables.refunds = [refund("part", 250), refund("full", 800)];
    expect(await values()).toEqual(["S$7.50", "2", "0"]);
  });

  it("truncates neither payments nor refunds past the row cap", async () => {
    tables.transactions = Array.from({ length: 1001 }, (_, i) =>
      payment(`t${i}`, 100, TODAY),
    );
    tables.refunds = tables.transactions.map((_, i) => refund(`t${i}`, 1));
    expect(await values()).toEqual(["S$990.99", "1001", "0"]);
  });

  it("gives a Free vendor today's figures only", async () => {
    tables.vendor_entitlements = [];
    tables.transactions = [
      payment("a", 1000, TODAY),
      payment("b", 2000, THREE_DAYS_AGO),
    ];
    const res = await get();
    const body = contract.parse(await res.json());
    expect(body.metrics.map((m) => [m.key, m.label, m.value])).toEqual([
      ["collected_today", "Collected today", "S$10.00"],
      ["confirmed_payments_today", "Confirmed payments made today", "1"],
      ["waiting_to_confirm", "Waiting for you to confirm", "0"],
    ]);
  });

  it.each([null, "Bearer wrong"])("401 on authorization %s", async (auth) => {
    expect((await get("vendor@business.sg", auth)).status).toBe(401);
    expect(fromMock).not.toHaveBeenCalled();
  });

  it("401 when MERQO_METRICS_SECRET is unset", async () => {
    vi.stubEnv("MERQO_METRICS_SECRET", undefined);
    expect((await get()).status).toBe(401);
  });

  it.each(["", "not-an-email"])("400 on email '%s'", async (email) => {
    expect((await get(email)).status).toBe(400);
  });

  it("404 for an unknown email", async () => {
    expect((await get("nobody@business.sg")).status).toBe(404);
  });

  it("503 when the user lookup fails", async () => {
    listUsersMock.mockResolvedValue({
      data: null,
      error: { message: "boom" },
    });
    expect((await get()).status).toBe(503);
  });

  it.each<FailingRead>([
    "vendor_entitlements",
    "transactions",
    "count",
    "refunds",
  ])("503 when the %s read fails", async (read) => {
    tables.transactions = [payment("a", 1000, TODAY)];
    failing = read;
    const res = await get();
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: "Upstream unavailable" });
  });
});
