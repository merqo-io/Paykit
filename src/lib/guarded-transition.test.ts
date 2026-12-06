import { beforeEach, describe, expect, it, vi } from "vitest";
import { applyGuardedTransition } from "./guarded-transition";

const { auditMock, callbackMock } = vi.hoisted(() => ({
  auditMock: vi.fn(),
  callbackMock: vi.fn(),
}));
vi.mock("@/lib/payment-audit", () => ({ recordPaymentAudit: auditMock }));
vi.mock("@/lib/payment-status-callback", () => ({
  schedulePaymentStatusCallback: callbackMock,
}));

type Result = { data: unknown; error?: unknown };

function db(update: Result, recheck: Result) {
  const eqs: [string, unknown][] = [];
  const chain: Record<string, unknown> = {};
  const self = () => chain;
  chain.select = self;
  chain.in = self;
  chain.update = self;
  chain.eq = (column: string, value: unknown) => {
    eqs.push([column, value]);
    return chain;
  };
  chain.single = async () => ({ error: null, ...update });
  chain.maybeSingle = async () => ({ error: null, ...recheck });
  return { client: { from: () => chain } as never, eqs };
}

const opts = {
  id: "t1",
  scope: { column: "vendor_id", value: "v1" },
  from: ["claimed"],
  patch: { status: "confirmed" },
  audit: "confirmed",
} as const;

const tx = (status: string) => ({ id: "t1", kit_slug: "qkit", status });

beforeEach(() => {
  auditMock.mockReset();
  callbackMock.mockReset();
});

describe("applyGuardedTransition", () => {
  it("applies the move with one audit row and one callback", async () => {
    const { client, eqs } = db({ data: tx("confirmed") }, { data: null });
    const out = await applyGuardedTransition(client, {
      ...opts,
      detail: { by: "vendor_dashboard" },
    });
    expect(out).toEqual({ outcome: "applied", row: tx("confirmed") });
    expect(eqs).toContainEqual(["vendor_id", "v1"]);
    expect(auditMock).toHaveBeenCalledTimes(1);
    expect(auditMock).toHaveBeenCalledWith(client, {
      transactionId: "t1",
      kitSlug: "qkit",
      action: "confirmed",
      detail: { by: "vendor_dashboard" },
    });
    expect(callbackMock).toHaveBeenCalledTimes(1);
    expect(callbackMock).toHaveBeenCalledWith(tx("confirmed"));
  });

  it("omits detail from the audit row when none is given", async () => {
    const { client } = db({ data: tx("confirmed") }, { data: null });
    await applyGuardedTransition(client, opts);
    expect(auditMock.mock.calls[0]?.[1]).not.toHaveProperty("detail");
  });

  it("reports a lost race with the current row and no side effects", async () => {
    const { client } = db({ data: null }, { data: tx("confirmed") });
    const out = await applyGuardedTransition(client, opts);
    expect(out).toEqual({ outcome: "lost", row: tx("confirmed") });
    expect(auditMock).not.toHaveBeenCalled();
    expect(callbackMock).not.toHaveBeenCalled();
  });

  it("reports a vanished or foreign row as lost with no row", async () => {
    const { client } = db({ data: null }, { data: null });
    const out = await applyGuardedTransition(client, opts);
    expect(out).toEqual({ outcome: "lost", row: null });
    expect(auditMock).not.toHaveBeenCalled();
  });

  it("is unavailable when the update and the re-read both fail", async () => {
    const down = { data: null, error: { message: "down" } };
    const { client } = db(down, down);
    const out = await applyGuardedTransition(client, opts);
    expect(out).toEqual({ outcome: "unavailable" });
    expect(auditMock).not.toHaveBeenCalled();
    expect(callbackMock).not.toHaveBeenCalled();
  });
});
