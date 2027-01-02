import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  hostedPayAllowed,
  isWellFormedHostedRef,
  loadHostedPayment,
  wasDeclinedByVendor,
} from "@/lib/hosted-pay";
import { derivePayToken, payTokenKey } from "@/lib/pay-token";

import { buildPayNowPayload, payNowExpiryDate } from "./payments/paynow";

const TX_ID = "22222222-2222-2222-8222-222222222222";
const OTHER_ID = "33333333-3333-3333-8333-333333333333";
const VENDOR_ID = "11111111-1111-1111-8111-111111111111";

const { token, hash } = derivePayToken("tx-1");

const ROW = {
  id: TX_ID,
  vendor_id: VENDOR_ID,
  kit_slug: "qkit",
  order_ref: "order-ref-secret",
  amount_cents: 450,
  status: "pending",
  qr_payload: "00020101PAYLOAD",
  checkout_kind: "qr",
  checkout_label: null,
  pay_token_hash: hash,
  return_url: "https://qkit.merqo.io/order/b1/pay?t=abc",
  pay_title: "Order from Kopitiam Cart",
  claimed_at: null,
  confirmed_at: null,
  created_at: "2026-10-13T00:00:00Z",
};

const maybeSingle = vi.fn();
const eq = vi.fn((_column: string, _value: string) => ({ maybeSingle }));
const sellerRows: Record<string, { data: unknown; error: null }> = {};
const from = vi.fn((table: string) => ({
  select: () => ({
    eq:
      table === "transactions"
        ? eq
        : () => ({
            maybeSingle: async () =>
              sellerRows[table] ?? { data: null, error: null },
          }),
  }),
}));

type Client = Parameters<typeof loadHostedPayment>[0];
const supabase = { from } as unknown as Client;

beforeEach(() => {
  from.mockClear();
  eq.mockClear();
  for (const key of Object.keys(sellerRows)) delete sellerRows[key];
  sellerRows["vendor_payment_config"] = {
    data: { payee_name: "Kopitiam Cart Pte Ltd" },
    error: null,
  };
  maybeSingle.mockReset().mockResolvedValue({ data: ROW, error: null });
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("loadHostedPayment", () => {
  it("returns the payment for the holder of its token", async () => {
    const read = await loadHostedPayment(supabase, TX_ID, token);
    expect(read).toEqual({
      ok: true,
      row: ROW,
      payment: {
        id: TX_ID,
        status: "pending",
        amountCents: 450,
        title: "Order from Kopitiam Cart",
        sellerName: "Kopitiam Cart Pte Ltd",
        returnUrl: "https://qkit.merqo.io/order/b1/pay?t=abc",
        expiresAt: null,
        view: { type: "qr", payload: "00020101PAYLOAD" },
      },
    });
    expect(eq).toHaveBeenCalledWith("id", TX_ID);
  });

  it("falls back to the inquiry form's business name, then to no name", async () => {
    sellerRows["vendor_payment_config"] = {
      data: { payee_name: null },
      error: null,
    };
    sellerRows["inquiry_forms"] = {
      data: { business_name: "Kopi Cart" },
      error: null,
    };
    const named = await loadHostedPayment(supabase, TX_ID, token);
    expect(named).toMatchObject({ payment: { sellerName: "Kopi Cart" } });

    delete sellerRows["inquiry_forms"];
    const none = await loadHostedPayment(supabase, TX_ID, token);
    expect(none).toMatchObject({ payment: { sellerName: null } });
  });

  it("puts nothing about the vendor, the order or the kit in the payment", async () => {
    const read = await loadHostedPayment(supabase, TX_ID, token);
    if (!read.ok) throw new Error("expected a payment");
    const sent = JSON.stringify(read.payment);
    expect(sent).not.toContain(VENDOR_ID);
    expect(sent).not.toContain("order-ref-secret");
    expect(sent).not.toContain('qkit"');
    expect(sent).not.toContain(hash);
    expect(Object.keys(read.payment).sort()).toEqual(
      [
        "amountCents",
        "expiresAt",
        "id",
        "returnUrl",
        "sellerName",
        "status",
        "title",
        "view",
      ].sort(),
    );
  });

  it.each([
    [
      "a link",
      {
        checkout_kind: "link",
        qr_payload: "https://pay.example/x",
        checkout_label: "Pay with PayLah",
      },
      { type: "link", url: "https://pay.example/x", label: "Pay with PayLah" },
    ],
    [
      "an image",
      { checkout_kind: "image", qr_payload: "https://img.example/qr.png" },
      { type: "image", url: "https://img.example/qr.png" },
    ],
  ])("maps %s view from the stored snapshot", async (_n, patch, view) => {
    maybeSingle.mockResolvedValue({ data: { ...ROW, ...patch }, error: null });
    const read = await loadHostedPayment(supabase, TX_ID, token);
    expect(read).toMatchObject({ ok: true, payment: { view } });
  });

  it("reads a missing title and return address as null", async () => {
    maybeSingle.mockResolvedValue({
      data: { ...ROW, pay_title: null, return_url: undefined },
      error: null,
    });
    const read = await loadHostedPayment(supabase, TX_ID, token);
    expect(read).toMatchObject({
      ok: true,
      payment: { title: null, returnUrl: null },
    });
  });

  it.each([
    ["an id that is not a uuid", "not-a-uuid", token],
    ["an empty id", "", token],
    ["an empty token", TX_ID, ""],
    ["a short token", TX_ID, token.slice(0, 42)],
    ["a long token", TX_ID, `${token}A`],
    [
      "a token with a character outside the alphabet",
      TX_ID,
      `${token.slice(0, 42)}=`,
    ],
  ])("answers not_found for %s without reading anything", async (_n, id, k) => {
    expect(await loadHostedPayment(supabase, id, k)).toEqual({
      ok: false,
      reason: "not_found",
    });
    expect(from).not.toHaveBeenCalled();
  });

  it("answers not_found for an id that does not exist", async () => {
    maybeSingle.mockResolvedValue({ data: null, error: null });
    expect(await loadHostedPayment(supabase, OTHER_ID, token)).toEqual({
      ok: false,
      reason: "not_found",
    });
  });

  it("answers not_found for a transaction that has no pay page", async () => {
    maybeSingle.mockResolvedValue({
      data: { ...ROW, pay_token_hash: null },
      error: null,
    });
    expect(await loadHostedPayment(supabase, TX_ID, token)).toEqual({
      ok: false,
      reason: "not_found",
    });
  });

  it("answers not_found for another transaction's token", async () => {
    const other = derivePayToken("tx-other").token;
    expect(await loadHostedPayment(supabase, TX_ID, other)).toEqual({
      ok: false,
      reason: "not_found",
    });
  });

  it("answers not_found for a token that is wrong in its last character", async () => {
    const last = token.endsWith("A") ? "B" : "A";
    const near = token.slice(0, -1) + last;
    expect(await loadHostedPayment(supabase, TX_ID, near)).toEqual({
      ok: false,
      reason: "not_found",
    });
  });

  it("does not accept the stored hash in place of the token", async () => {
    expect(await loadHostedPayment(supabase, TX_ID, hash)).toEqual({
      ok: false,
      reason: "not_found",
    });
  });

  it("answers unavailable, with no payment, when the read fails", async () => {
    maybeSingle.mockResolvedValue({
      data: null,
      error: { message: "connection reset" },
    });
    expect(await loadHostedPayment(supabase, TX_ID, token)).toEqual({
      ok: false,
      reason: "unavailable",
    });
  });
});

describe("hostedPayAllowed", () => {
  const rpc = vi.fn();
  const limiter = { rpc } as unknown as Client;
  const IP = "203.0.113.5";

  beforeEach(() => {
    rpc.mockReset().mockResolvedValue({ data: true, error: null });
  });

  it("counts the address first and then the token, by a prefix of its hash", async () => {
    expect(await hostedPayAllowed(limiter, "claim", IP, token)).toBe("allowed");
    expect(rpc).toHaveBeenNthCalledWith(1, "check_rate_limit", {
      p_key: `pay-claim:ip:${IP}`,
      p_limit: 60,
      p_window_seconds: 60,
    });
    expect(rpc).toHaveBeenNthCalledWith(2, "check_rate_limit", {
      p_key: `pay-claim:tok:${payTokenKey(token)}`,
      p_limit: 10,
      p_window_seconds: 60,
    });
  });

  it("never puts the token itself in a limiter key", async () => {
    await hostedPayAllowed(limiter, "view", IP, token);
    await hostedPayAllowed(limiter, "status", IP, token);
    expect(JSON.stringify(rpc.mock.calls)).not.toContain(token);
  });

  it("refuses on the address without counting the token", async () => {
    rpc.mockResolvedValue({ data: false, error: null });
    expect(await hostedPayAllowed(limiter, "status", IP, token)).toBe(
      "limited",
    );
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it("fails closed, as unavailable rather than limited, when the limiter errors", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    rpc.mockResolvedValue({ data: null, error: { message: "down" } });
    expect(await hostedPayAllowed(limiter, "claim", IP, token)).toBe(
      "unavailable",
    );
  });

  it("fails closed when the limiter throws", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    rpc.mockRejectedValue(new Error("network"));
    expect(await hostedPayAllowed(limiter, "status", IP, token)).toBe(
      "unavailable",
    );
  });

  it("is unavailable when only the token count fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    rpc
      .mockResolvedValueOnce({ data: true, error: null })
      .mockRejectedValueOnce(new Error("network"));
    expect(await hostedPayAllowed(limiter, "view", IP, token)).toBe(
      "unavailable",
    );
  });

  it("refuses when the token has been used too often", async () => {
    rpc
      .mockResolvedValueOnce({ data: true, error: null })
      .mockResolvedValueOnce({ data: false, error: null });
    expect(await hostedPayAllowed(limiter, "view", IP, token)).toBe("limited");
  });

  it("counts only the address for a malformed token", async () => {
    expect(await hostedPayAllowed(limiter, "view", IP, "x".repeat(5000))).toBe(
      "allowed",
    );
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it("keeps the three actions in separate counters", async () => {
    await hostedPayAllowed(limiter, "view", IP, token);
    await hostedPayAllowed(limiter, "status", IP, token);
    await hostedPayAllowed(limiter, "claim", IP, token);
    const keys = rpc.mock.calls.map((call) => call[1].p_key);
    expect(new Set(keys).size).toBe(6);
  });
});

describe("isWellFormedHostedRef", () => {
  const ID = "22222222-2222-4222-8222-222222222222";

  it("accepts a uuid and a well-formed token", () => {
    expect(isWellFormedHostedRef(ID, token)).toBe(true);
  });

  it.each([
    ["an id that is not a uuid", "not-a-uuid", token],
    ["an empty token", ID, ""],
    ["a short token", ID, token.slice(1)],
    ["a padded token", ID, `${token.slice(1)}=`],
  ])("rejects %s", (_name, id, t) => {
    expect(isWellFormedHostedRef(id, t)).toBe(false);
  });
});

describe("wasDeclinedByVendor", () => {
  // A plain kit unclaim, the customer's own Undo, is covered by the pay page.
  it.each(["vendor_dashboard", "vendor_kit"])(
    "reads a %s decline",
    async (by) => {
      const calls: unknown[][] = [];
      const query: Record<string, unknown> = {};
      for (const name of ["from", "select", "eq", "in", "order", "limit"])
        query[name] = (...args: unknown[]) => {
          calls.push([name, ...args]);
          return query;
        };
      query.maybeSingle = async () => ({
        data: { action: "unclaimed", detail: { by } },
        error: null,
      });

      await expect(wasDeclinedByVendor(query as never, TX_ID)).resolves.toBe(
        true,
      );
      expect(calls).toEqual([
        ["from", "payment_audit"],
        ["select", "action, detail"],
        ["eq", "transaction_id", TX_ID],
        ["in", "action", ["claimed", "unclaimed", "confirmed"]],
        ["order", "created_at", { ascending: false }],
        ["limit", 1],
      ]);
    },
  );

  it("answers null, not false, when the read fails", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const query: Record<string, unknown> = {};
    for (const name of ["from", "select", "eq", "in", "order", "limit"])
      query[name] = () => query;
    query.maybeSingle = async () => ({
      data: null,
      error: { message: "boom" },
    });

    await expect(
      wasDeclinedByVendor(query as never, TX_ID),
    ).resolves.toBeNull();
    log.mockRestore();
  });
});

describe("loadHostedPayment QR expiry", () => {
  const args = {
    uen: "201912345A",
    payeeName: "Kopi Cart",
    amountCents: 30000,
    reference: "ref",
  };
  const stored = buildPayNowPayload({ ...args, expiry: "20200101" });

  async function shownFor(kit_slug: string, order_ref: string) {
    maybeSingle.mockResolvedValue({
      data: {
        ...ROW,
        kit_slug,
        order_ref,
        amount_cents: 30000,
        qr_payload: stored,
        checkout_kind: "qr",
      },
      error: null,
    });
    const read = await loadHostedPayment(supabase, TX_ID, token);
    if (!read.ok) throw new Error("not read");
    expect(read.row.qr_payload).toBe(stored);
    return read.payment.view;
  }

  it("shows a booking payment with a current expiry", async () => {
    await expect(
      shownFor(
        "paykit",
        "booking:33333333-3333-4333-8333-333333333333:balance",
      ),
    ).resolves.toEqual({
      type: "qr",
      payload: buildPayNowPayload({
        ...args,
        expiry: payNowExpiryDate(new Date()),
      }),
    });
  });

  it("shows a QKit payment as stored", async () => {
    await expect(shownFor("qkit", "order-1")).resolves.toEqual({
      type: "qr",
      payload: stored,
    });
  });
});
