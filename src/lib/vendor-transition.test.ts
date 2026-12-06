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

// Records filters and resolves a read or an update chain to a fixed result.
function client(result: { data: unknown }) {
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
  chain.maybeSingle = async () => ({ error: null, ...result });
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

  it("refuses to decline a payment that is not claimed", async () => {
    const out = await applyVendorDecision(
      {
        vendor: client({ data: row("pending") }).client,
        service: client({ data: null }).client,
      },
      "v1",
      TX_ID,
      "decline",
    );
    expect(out.status).toBe("not_allowed");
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

  it("reports not_allowed when a concurrent write wins the update", async () => {
    const out = await applyVendorDecision(
      {
        vendor: client({ data: row("claimed") }).client,
        service: client({ data: null }).client,
      },
      "v1",
      TX_ID,
      "confirm",
    );
    expect(out.status).toBe("not_allowed");
    expect(callbackMock).not.toHaveBeenCalled();
  });
});
