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

describe("applyVendorDecision", () => {
  it("confirms a claimed payment, audits it and fires the kit callback", async () => {
    const write = client({ data: row("confirmed") });
    const out = await applyVendorDecision(
      {
        vendor: client({ data: row("claimed") }).client,
        service: write.client,
      },
      "v1",
      TX_ID,
      "confirm",
    );
    expect(out.status).toBe("ok");
    expect(write.calls.patch).toMatchObject({ status: "confirmed" });
    expect(write.calls.eqs).toContainEqual(["vendor_id", "v1"]);
    expect(auditMock).toHaveBeenCalledWith(
      write.client,
      expect.objectContaining({ action: "confirmed", kitSlug: "qkit" }),
    );
    expect(callbackMock).toHaveBeenCalledWith(row("confirmed"));
  });

  it("confirms a pending counter payment", async () => {
    const out = await applyVendorDecision(
      {
        vendor: client({ data: row("pending") }).client,
        service: client({ data: row("confirmed") }).client,
      },
      "v1",
      TX_ID,
      "confirm",
    );
    expect(out.status).toBe("ok");
    expect(callbackMock).toHaveBeenCalledTimes(1);
  });

  it("declines a claimed payment back to pending and fires the callback", async () => {
    const write = client({ data: row("pending") });
    const out = await applyVendorDecision(
      {
        vendor: client({ data: row("claimed") }).client,
        service: write.client,
      },
      "v1",
      TX_ID,
      "decline",
    );
    expect(out.status).toBe("ok");
    expect(write.calls.patch).toEqual({ status: "pending", claimed_at: null });
    expect(auditMock).toHaveBeenCalledWith(
      write.client,
      expect.objectContaining({ action: "unclaimed" }),
    );
    expect(callbackMock).toHaveBeenCalledWith(row("pending"));
  });

  it("refuses to decline a confirmed payment", async () => {
    const out = await applyVendorDecision(
      {
        vendor: client({ data: row("confirmed") }).client,
        service: client({ data: null }).client,
      },
      "v1",
      TX_ID,
      "decline",
    );
    expect(out.status).toBe("not_allowed");
    expect(callbackMock).not.toHaveBeenCalled();
  });

  it.each(["expired", "failed"])(
    "refuses to confirm or decline a %s payment",
    async (status) => {
      for (const decision of ["confirm", "decline"] as const) {
        const out = await applyVendorDecision(
          {
            vendor: client({ data: row(status) }).client,
            service: client({ data: null }).client,
          },
          "v1",
          TX_ID,
          decision,
        );
        expect(out.status).toBe("not_allowed");
      }
      expect(auditMock).not.toHaveBeenCalled();
      expect(callbackMock).not.toHaveBeenCalled();
    },
  );

  it("treats a decline of an already pending payment as done without side effects", async () => {
    const out = await applyVendorDecision(
      {
        vendor: client({ data: row("pending") }).client,
        service: client({ data: null }).client,
      },
      "v1",
      TX_ID,
      "decline",
    );
    expect(out.status).toBe("ok");
    expect(auditMock).not.toHaveBeenCalled();
    expect(callbackMock).not.toHaveBeenCalled();
  });

  it("does nothing and sends no callback when already confirmed", async () => {
    const out = await applyVendorDecision(
      {
        vendor: client({ data: row("confirmed") }).client,
        service: client({ data: null }).client,
      },
      "v1",
      TX_ID,
      "confirm",
    );
    expect(out.status).toBe("ok");
    expect(callbackMock).not.toHaveBeenCalled();
  });

  it("reports not_found for another vendor's row and scopes the read to the vendor", async () => {
    const read = client({ data: null });
    const out = await applyVendorDecision(
      {
        vendor: read.client,
        service: client({ data: row("confirmed") }).client,
      },
      "v2",
      TX_ID,
      "confirm",
    );
    expect(out.status).toBe("not_found");
    expect(read.calls.eqs).toContainEqual(["vendor_id", "v2"]);
    expect(callbackMock).not.toHaveBeenCalled();
  });

  it("returns ok with the winner's row and no side effects when a concurrent confirm wins", async () => {
    const out = await applyVendorDecision(
      {
        vendor: client({ data: row("claimed") }).client,
        service: client({ data: null }, { data: row("confirmed") }).client,
      },
      "v1",
      TX_ID,
      "confirm",
    );
    expect(out).toEqual({ status: "ok", row: row("confirmed") });
    expect(auditMock).not.toHaveBeenCalled();
    expect(callbackMock).not.toHaveBeenCalled();
  });

  it("reports not_allowed when a concurrent write moves the row elsewhere", async () => {
    const out = await applyVendorDecision(
      {
        vendor: client({ data: row("claimed") }).client,
        service: client({ data: null }, { data: row("pending") }).client,
      },
      "v1",
      TX_ID,
      "confirm",
    );
    expect(out.status).toBe("not_allowed");
    expect(auditMock).not.toHaveBeenCalled();
    expect(callbackMock).not.toHaveBeenCalled();
  });

  it("reports not_found when the row vanished during the race", async () => {
    const out = await applyVendorDecision(
      {
        vendor: client({ data: row("claimed") }).client,
        service: client({ data: null }, { data: null }).client,
      },
      "v1",
      TX_ID,
      "confirm",
    );
    expect(out.status).toBe("not_found");
  });

  it("reports unavailable when the ownership read fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const out = await applyVendorDecision(
      {
        vendor: client({ data: null, error: { message: "down" } }).client,
        service: client({ data: null }).client,
      },
      "v1",
      TX_ID,
      "confirm",
    );
    expect(out.status).toBe("unavailable");
  });

  it("reports unavailable when the update and the re-read both fail", async () => {
    const out = await applyVendorDecision(
      {
        vendor: client({ data: row("claimed") }).client,
        service: client(
          { data: null, error: { message: "down" } },
          { data: null, error: { message: "down" } },
        ).client,
      },
      "v1",
      TX_ID,
      "confirm",
    );
    expect(out.status).toBe("unavailable");
    expect(callbackMock).not.toHaveBeenCalled();
  });
});
