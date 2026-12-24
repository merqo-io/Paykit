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
  bookings: Row[];
  inquiries: Row[];
  vendor_payment_config: Row[];
};
type FailingRead = keyof Tables | "count";

/** The API's row cap: a longer result comes back cut, without an error. */
const MAX_ROWS = 1000;

let tables: Tables;
let failing: FailingRead | null;
/** `table:columns` of one non-head read to fail, leaving the others on that table. */
let failingSelect: string | null;

function compareBy(keys: string[], a: Row, b: Row) {
  const key = keys.find((k) => a[k] !== b[k]);
  if (!key) return 0;
  return String(a[key]) < String(b[key]) ? -1 : 1;
}

/** Applies the filters for real, so a dropped filter changes the totals. */
function query(table: keyof Tables) {
  const filters: ((row: Row) => boolean)[] = [];
  const sortKeys: string[] = [];
  let selected = "";
  let max = Infinity;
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
  const run = (from = 0, to = Infinity) => {
    const failed =
      failing === (head ? "count" : table) ||
      (!head && failingSelect === `${table}:${selected}`);
    const rows = tables[table]
      .filter((row) => filters.every((f) => f(row)))
      .sort((a, b) => compareBy(sortKeys, a, b));
    const embedded = inner
      ? rows.map((row) => ({
          ...row,
          transactions: tables.transactions.find(
            (t) => t.id === row.transaction_id,
          ),
        }))
      : rows;
    return {
      data:
        failed || head
          ? null
          : embedded.slice(from, Math.min(to + 1, from + MAX_ROWS, max)),
      count: failed ? null : rows.length,
      error: failed ? { message: "boom" } : null,
    };
  };
  const builder = {
    select(columns: string, options?: { head?: boolean }) {
      selected = columns;
      head = options?.head ?? false;
      inner = columns.includes("transactions!inner(");
      return builder;
    },
    eq: (column: string, value: string) => where(column, (v) => v === value),
    gte: (column: string, value: string) =>
      where(column, (v) => Date.parse(String(v)) >= Date.parse(value)),
    lt: (column: string, value: string) =>
      where(column, (v) => Date.parse(String(v)) < Date.parse(value)),
    lte: (column: string, value: string) =>
      where(column, (v) => String(v) <= value),
    in: (column: string, list: string[]) =>
      where(column, (v) => list.includes(String(v))),
    order(column: string) {
      sortKeys.push(column);
      return builder;
    },
    limit(count: number) {
      max = count;
      return builder;
    },
    range: (from: number, to: number) => Promise.resolve(run(from, to)),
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
    tables = {
      vendor_entitlements: [PRO],
      transactions: [],
      refunds: [],
      bookings: [],
      inquiries: [],
      vendor_payment_config: [],
    };
    failing = null;
    failingSelect = null;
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

  function booking(id: string, extra: Row = {}): Row {
    return {
      id,
      vendor_id: "u1",
      status: "deposit_paid",
      event_date: "2027-02-01",
      balance_due_date: "2027-01-25",
      balance_amount_cents: 5000,
      ...extra,
    };
  }

  function inquiry(extra: Row = {}): Row {
    return {
      vendor_id: "u1",
      status: "new",
      event_date: "2027-03-05",
      ...extra,
    };
  }

  async function overview() {
    const res = await get();
    expect(res.status).toBe(200);
    return (await res.json()).overview;
  }

  const EMPTY_DAY = { cents: 0, count: 0 };
  const EMPTY_OVERVIEW = {
    sales: { today: EMPTY_DAY, yesterday: EMPTY_DAY, week: EMPTY_DAY },
    refunds: { today: 0, yesterday: 0, week: 0 },
    has_sales: false,
    todo: {
      waiting: { count: 0, cents: 0 },
      new_inquiries: { count: 0, event_date: null },
      balances_due: { count: 0, cents: 0, next: null },
    },
    coming_up: [],
    setup: { payments_ready: false },
  };

  describe("overview", () => {
    it("is all empty for a vendor with no activity", async () => {
      expect(await overview()).toEqual(EMPTY_OVERVIEW);
    });

    it("never reads another vendor's rows", async () => {
      const other = { vendor_id: "u2" };
      tables.transactions = [
        payment("x", 9000, TODAY, other),
        payment("y", 9000, TODAY, { ...other, status: "claimed" }),
      ];
      tables.refunds = [refund("x", 5000)];
      tables.inquiries = [inquiry(other)];
      tables.bookings = [
        booking("b", { ...other, balance_due_date: "2026-12-23" }),
      ];
      tables.vendor_payment_config = [{ ...other, kind: "paynow" }];
      expect(await overview()).toEqual(EMPTY_OVERVIEW);
    });

    it("leaves qkit sales out but keeps refunds on them", async () => {
      tables.transactions = [
        payment("own", 1000, TODAY, { kit_slug: "paykit" }),
        payment("q", 7000, TODAY, { kit_slug: "qkit" }),
      ];
      tables.refunds = [refund("own", 100), refund("q", 300)];
      const figures = await overview();
      expect(figures.sales.today).toEqual({ cents: 1000, count: 1 });
      expect(figures.sales.week).toEqual({ cents: 1000, count: 1 });
      expect(figures.refunds).toEqual({ today: 400, yesterday: 0, week: 400 });
    });

    it("counts confirmed payments as sales and claimed ones as waiting", async () => {
      tables.transactions = [
        payment("a", 1000, TODAY),
        payment("c", 900, TODAY, { status: "claimed" }),
        payment("d", 700, TODAY, { status: "pending" }),
      ];
      const figures = await overview();
      expect(figures.sales.today).toEqual({ cents: 1000, count: 1 });
      expect(figures.sales.week).toEqual({ cents: 1000, count: 1 });
      expect(figures.todo.waiting).toEqual({ count: 1, cents: 900 });
      expect(figures.has_sales).toBe(true);
    });

    it("has no sales with only claimed and pending payments", async () => {
      tables.transactions = [
        payment("c", 900, TODAY, { status: "claimed" }),
        payment("d", 700, TODAY, { status: "pending" }),
      ];
      expect((await overview()).has_sales).toBe(false);
    });

    it("sums sales and refunds past the row cap", async () => {
      tables.transactions = Array.from({ length: 1001 }, (_, i) =>
        payment(`t${i}`, 100, TODAY),
      );
      tables.refunds = tables.transactions.map((t) => refund(String(t.id), 10));
      const figures = await overview();
      expect(figures.sales.today).toEqual({ cents: 100100, count: 1001 });
      expect(figures.refunds.today).toBe(10010);
    });

    it("sums due balances past the row cap", async () => {
      tables.bookings = Array.from({ length: 1001 }, (_, i) =>
        booking(`b${i}`, { balance_due_date: "2026-12-23" }),
      );
      expect((await overview()).todo.balances_due).toMatchObject({
        count: 1001,
        cents: 5005000,
      });
    });

    it("has sales once any confirmed payment exists, however old", async () => {
      tables.transactions = [
        payment("q", 100, "2025-01-01T00:00:00.000Z", { kit_slug: "qkit" }),
      ];
      const figures = await overview();
      expect(figures.has_sales).toBe(true);
      expect(figures.sales.week).toEqual(EMPTY_DAY);
    });

    it("counts a refund in its payment's period, not when recorded", async () => {
      tables.transactions = [
        payment("y", 1000, "2026-12-22T02:00:00.000Z"),
        payment("old", 1000, "2026-12-01T02:00:00.000Z"),
      ];
      tables.refunds = [refund("y", 250), refund("old", 900)];
      const figures = await overview();
      expect(figures.refunds).toEqual({ today: 0, yesterday: 250, week: 250 });
      expect(figures.sales.yesterday).toEqual({ cents: 1000, count: 1 });
    });

    it("splits today, yesterday and the week on Singapore midnight", async () => {
      tables.transactions = [
        payment("out", 1, "2026-12-16T15:59:59.999Z"),
        payment("week", 10, "2026-12-16T16:00:00.000Z"),
        payment("before-yesterday", 100, "2026-12-21T15:59:59.999Z"),
        payment("yesterday", 1000, "2026-12-21T16:00:00.000Z"),
        payment("late-yesterday", 10000, "2026-12-22T15:59:59.999Z"),
        payment("today", 100000, "2026-12-22T16:00:00.000Z"),
        payment("end", 200000, "2026-12-23T15:59:59.999Z"),
        payment("tomorrow", 1000000, "2026-12-23T16:00:00.000Z"),
      ];
      expect((await overview()).sales).toEqual({
        today: { cents: 300000, count: 2 },
        yesterday: { cents: 11000, count: 2 },
        week: { cents: 311110, count: 6 },
      });
    });

    it("gives Free today and yesterday but no week", async () => {
      tables.vendor_entitlements = [];
      tables.transactions = [
        payment("a", 1000, TODAY),
        payment("y", 500, "2026-12-22T02:00:00.000Z"),
      ];
      tables.refunds = [refund("y", 50)];
      const figures = await overview();
      expect(figures.sales).toEqual({
        today: { cents: 1000, count: 1 },
        yesterday: { cents: 500, count: 1 },
        week: null,
      });
      expect(figures.refunds).toEqual({ today: 0, yesterday: 50, week: null });
    });

    it("sums every claimed payment past the row cap", async () => {
      tables.transactions = Array.from({ length: 1001 }, (_, i) =>
        payment(`t${i}`, 100, "2026-01-01T00:00:00.000Z", {
          status: "claimed",
          kit_slug: i === 0 ? "qkit" : "paykit",
        }),
      );
      expect((await overview()).todo.waiting).toEqual({
        count: 1001,
        cents: 100100,
      });
    });

    it("gives the event date of a single new inquiry only", async () => {
      tables.inquiries = [
        inquiry(),
        inquiry({ status: "contacted" }),
        inquiry({ status: "converted" }),
        inquiry({ status: "declined" }),
      ];
      expect((await overview()).todo.new_inquiries).toEqual({
        count: 1,
        event_date: "2027-03-05",
      });

      tables.inquiries.push(inquiry({ event_date: "2027-04-01" }));
      expect((await overview()).todo.new_inquiries).toEqual({
        count: 2,
        event_date: null,
      });
    });

    it("lists balances overdue or due within 7 days, earliest first", async () => {
      const today = { balance_due_date: "2026-12-23" };
      tables.bookings = [
        booking("seventh", { balance_due_date: "2026-12-30" }),
        booking("eighth", { balance_due_date: "2026-12-31" }),
        booking("late-b", { balance_due_date: "2026-12-01" }),
        booking("late-a", {
          balance_due_date: "2026-12-01",
          event_date: "2026-12-02",
          balance_amount_cents: 700,
        }),
        booking("paid", { ...today, status: "fully_paid" }),
        booking("pending", { ...today, status: "pending_deposit" }),
        booking("cancelled", { ...today, status: "cancelled" }),
      ];
      expect((await overview()).todo.balances_due).toEqual({
        count: 3,
        cents: 10700,
        next: {
          booking_id: "late-a",
          due_date: "2026-12-01",
          event_date: "2026-12-02",
          cents: 700,
        },
      });
    });

    it("shows the next three paid-for events from today", async () => {
      const today = { event_date: "2026-12-23" };
      tables.bookings = [
        booking("past", { event_date: "2026-12-22" }),
        booking("fourth", { event_date: "2027-01-09" }),
        booking("tie-b", { event_date: "2026-12-25" }),
        booking("tie-a", { event_date: "2026-12-25", status: "fully_paid" }),
        booking("today", today),
        booking("pending", { ...today, status: "pending_deposit" }),
        booking("cancelled", { ...today, status: "cancelled" }),
      ];
      expect((await overview()).coming_up).toEqual([
        { booking_id: "today", event_date: "2026-12-23", balance_cents: 5000 },
        { booking_id: "tie-a", event_date: "2026-12-25", balance_cents: 0 },
        { booking_id: "tie-b", event_date: "2026-12-25", balance_cents: 5000 },
      ]);
    });

    it("moves to the next day at Singapore midnight", async () => {
      vi.setSystemTime(new Date("2026-12-23T16:00:00.000Z"));
      tables.bookings = [
        booking("yesterday", {
          event_date: "2026-12-23",
          balance_due_date: "2027-01-01",
        }),
        booking("due", {
          event_date: "2026-12-24",
          balance_due_date: "2026-12-31",
        }),
      ];
      const figures = await overview();
      expect(figures.coming_up).toHaveLength(1);
      expect(figures.coming_up[0].booking_id).toBe("due");
      expect(figures.todo.balances_due.count).toBe(1);
    });

    it("is payable once a payment config is saved", async () => {
      tables.vendor_payment_config = [{ vendor_id: "u1", kind: "pointer" }];
      expect((await overview()).setup).toEqual({ payments_ready: true });
    });

    it.each([
      "transactions:amount_cents, kit_slug, created_at",
      "refunds:refunded_amount_cents, transactions!inner(created_at)",
      "transactions:id",
      "transactions:amount_cents",
      "inquiries:event_date",
      "bookings:id, balance_amount_cents, balance_due_date, event_date",
      "bookings:id, event_date, status, balance_amount_cents",
      "vendor_payment_config:kind",
    ])("is left out, with metrics intact, when %s fails", async (read) => {
      tables.transactions = [payment("a", 1000, TODAY)];
      failingSelect = read;
      const res = await get();
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body).not.toHaveProperty("overview");
      expect(contract.parse(body).metrics.map((m) => m.value)).toEqual([
        "S$10.00",
        "1",
        "0",
      ]);
      expect(console.error).toHaveBeenCalledWith(
        "paykit vendor-metrics: overview read failed",
        expect.any(String),
      );
    });

    describe("deadline", () => {
      const METRICS = ["S$10.00", "1", "0"];

      beforeEach(() => {
        vi.useRealTimers();
        vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
        vi.setSystemTime(new Date("2026-12-23T04:00:00.000Z"));
        tables.transactions = [payment("a", 1000, TODAY)];
      });

      /** Holds the payment config read open until the returned reject is called. */
      function stallOverview() {
        const stalled = Promise.withResolvers<never>();
        fromMock.mockImplementation((table: keyof Tables) =>
          table === "vendor_payment_config"
            ? {
                select: () => ({
                  eq: () => ({ maybeSingle: () => stalled.promise }),
                }),
              }
            : query(table),
        );
        return stalled.reject;
      }

      async function expectMetricsOnly(res: Response) {
        expect(res.status).toBe(200);
        const body = await res.json();
        expect(body).not.toHaveProperty("overview");
        expect(contract.parse(body).metrics.map((m) => m.value)).toEqual(
          METRICS,
        );
      }

      it("sends the metrics without an overview after 1500 ms", async () => {
        const reject = stallOverview();
        const settled = vi.fn();
        const pending = get();
        void pending.then(settled);
        await vi.advanceTimersByTimeAsync(1499);
        expect(settled).not.toHaveBeenCalled();
        await vi.advanceTimersByTimeAsync(1);
        expect(settled).toHaveBeenCalled();
        await expectMetricsOnly(await pending);

        reject(new Error("late"));
        await vi.advanceTimersByTimeAsync(0);
        expect(console.error).toHaveBeenCalledWith(
          "paykit vendor-metrics: overview read failed",
          "late",
        );
      });

      it("counts the deadline from the start of the request", async () => {
        stallOverview();
        listUsersMock.mockImplementation(
          () =>
            new Promise((resolve) =>
              setTimeout(resolve, 1000, {
                data: { users: [{ id: "u1", email: "vendor@business.sg" }] },
                error: null,
              }),
            ),
        );
        const settled = vi.fn();
        const pending = get();
        void pending.then(settled);
        await vi.advanceTimersByTimeAsync(1500);
        expect(settled).toHaveBeenCalled();
        await expectMetricsOnly(await pending);
      });

      it("clears the timer once the overview arrives", async () => {
        const res = await get();
        expect(await res.json()).toHaveProperty("overview");
        expect(vi.getTimerCount()).toBe(0);
      });
    });

    it("is left out when a read throws", async () => {
      fromMock.mockImplementation((table: keyof Tables) => {
        if (table === "vendor_payment_config") throw new Error("network");
        return query(table);
      });
      expect(await overview()).toBeUndefined();
    });
  });
});
