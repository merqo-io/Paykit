import { beforeEach, describe, expect, it, vi } from "vitest";
import { applyVendorDecision } from "./vendor-transition";

const { auditMock, callbackMock } = vi.hoisted(() => ({
  auditMock: vi.fn(),
  callbackMock: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/payment-audit", () => ({ recordPaymentAudit: auditMock }));
vi.mock("@/lib/payment-status-callback", () => ({
  schedulePaymentStatusCallback: callbackMock,
}));

const TX_ID = "11111111-1111-4111-8111-111111111111";

function row(status: string) {
  return {
    id: TX_ID,
    vendor_id: "v1",
    kit_slug: "qkit",
    order_ref: "A-1",
    status,
  };
}

// Records filters; `single` is the guarded update, `maybeSingle` a plain read (or the post-race re-read).
function client(
  result: { data: unknown; error?: unknown },
  recheck: { data: unknown; error?: unknown } = result,
) {
  const calls: { patch?: unknown; eqs: [string, unknown][] } = { eqs: [] };
  const chain: Record<string, unknown> = {};
  const self = () => chain;
  chain.select = self;
  chain.in = self;
  chain.update = (patch: unknown) => {
    calls.patch = patch;
    return chain;
  };
  chain.eq = (col: string, val: unknown) => {
    calls.eqs.push([col, val]);
    return chain;
  };
  chain.single = async () => ({ error: null, ...result });
  chain.maybeSingle = async () => ({ error: null, ...recheck });
  return { client: { from: () => chain } as never, calls };
}

beforeEach(() => {
  auditMock.mockReset();
  callbackMock.mockReset();
});

const holding = (status: string) => client({ data: row(status) });

function decide(
  decision: "confirm" | "decline",
  read: ReturnType<typeof client>,
  write = client({ data: null }),
  vendorId = "v1",
) {
  const db = { vendor: read.client, service: write.client };
  return applyVendorDecision(db, vendorId, TX_ID, decision);
}

function expectNoSideEffects() {
  expect(auditMock).not.toHaveBeenCalled();
  expect(callbackMock).not.toHaveBeenCalled();
}

describe("applyVendorDecision", () => {
  it.each(["claimed", "pending"])(
    "confirms a %s payment, audits it and fires the kit callback",
    async (status) => {
      const write = holding("confirmed");
      const out = await decide("confirm", holding(status), write);
      expect(out.status).toBe("ok");
      expect(write.calls.patch).toMatchObject({ status: "confirmed" });
      expect(write.calls.eqs).toContainEqual(["vendor_id", "v1"]);
      expect(auditMock).toHaveBeenCalledWith(
        write.client,
        expect.objectContaining({ action: "confirmed", kitSlug: "qkit" }),
      );
      expect(callbackMock).toHaveBeenCalledTimes(1);
      expect(callbackMock).toHaveBeenCalledWith(row("confirmed"));
    },
  );

  it("declines a claimed payment back to pending and fires the callback", async () => {
    const write = holding("pending");
    const out = await decide("decline", holding("claimed"), write);
    expect(out.status).toBe("ok");
    expect(write.calls.patch).toEqual({ status: "pending", claimed_at: null });
    expect(auditMock).toHaveBeenCalledWith(
      write.client,
      expect.objectContaining({ action: "unclaimed" }),
    );
    expect(callbackMock).toHaveBeenCalledWith(row("pending"));
  });

  it.each([
    ["confirmed", "decline", "not_allowed"],
    ["expired", "confirm", "not_allowed"],
    ["expired", "decline", "not_allowed"],
    ["failed", "confirm", "not_allowed"],
    ["failed", "decline", "not_allowed"],
    ["pending", "decline", "ok"],
    ["confirmed", "confirm", "ok"],
  ] as const)(
    "writes nothing for a %s payment on %s: %s",
    async (status, decision, outcome) => {
      const out = await decide(decision, holding(status));
      expect(out.status).toBe(outcome);
      expectNoSideEffects();
    },
  );

  it("reports not_found for another vendor's row and scopes the read to the vendor", async () => {
    const read = client({ data: null });
    const out = await decide("confirm", read, holding("confirmed"), "v2");
    expect(out.status).toBe("not_found");
    expect(read.calls.eqs).toContainEqual(["vendor_id", "v2"]);
    expect(callbackMock).not.toHaveBeenCalled();
  });

  it.each([
    [
      "a concurrent confirm wins",
      row("confirmed"),
      { status: "ok", row: row("confirmed") },
    ],
    [
      "a concurrent write moves the row elsewhere",
      row("pending"),
      { status: "not_allowed" },
    ],
    ["the row vanished", null, { status: "not_found" }],
  ])("writes nothing when %s", async (_name, reread, outcome) => {
    const write = client({ data: null }, { data: reread });
    const out = await decide("confirm", holding("claimed"), write);
    expect(out).toEqual(outcome);
    expectNoSideEffects();
  });

  it("reports unavailable when the ownership read fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const read = client({ data: null, error: { message: "down" } });
    expect((await decide("confirm", read)).status).toBe("unavailable");
  });

  it("reports unavailable when the update and the re-read both fail", async () => {
    const down = { data: null, error: { message: "down" } };
    const write = client(down, down);
    const out = await decide("confirm", holding("claimed"), write);
    expect(out.status).toBe("unavailable");
    expect(callbackMock).not.toHaveBeenCalled();
  });
});
