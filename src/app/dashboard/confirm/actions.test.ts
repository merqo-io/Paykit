import { beforeEach, describe, expect, it, vi } from "vitest";

const { sessionMock, applyMock, redirectMock } = vi.hoisted(() => ({
  sessionMock: vi.fn(),
  applyMock: vi.fn(),
  redirectMock: vi.fn(),
}));
vi.mock("@/lib/vendor-session", () => ({ getVendorSession: sessionMock }));
vi.mock("@/lib/supabase/server", () => ({
  createServiceClient: vi.fn().mockResolvedValue({ service: true }),
}));
vi.mock("@/lib/vendor-transition", () => ({ applyVendorDecision: applyMock }));
vi.mock("next/navigation", () => ({ redirect: redirectMock }));

import { resolvePaymentAction } from "./actions";

const TX_ID = "11111111-1111-4111-8111-111111111111";

beforeEach(() => {
  sessionMock
    .mockReset()
    .mockResolvedValue({ supabase: {}, user: { id: "v1" } });
  applyMock.mockReset().mockResolvedValue({ status: "ok", row: {} });
  redirectMock.mockReset();
});

describe("resolvePaymentAction", () => {
  it("accepts and shows a done state without return_to", async () => {
    const out = await resolvePaymentAction(TX_ID, "confirm");
    expect(out).toEqual({ status: "done", outcome: "confirmed" });
    expect(applyMock).toHaveBeenCalledWith(
      { vendor: {}, service: { service: true } },
      "v1",
      TX_ID,
      "confirm",
    );
    expect(redirectMock).not.toHaveBeenCalled();
  });

  it("declines", async () => {
    const out = await resolvePaymentAction(TX_ID, "decline");
    expect(out).toEqual({ status: "done", outcome: "declined" });
  });

  it("redirects to a valid qkit return_to", async () => {
    await resolvePaymentAction(
      TX_ID,
      "confirm",
      "https://qkit.merqo.io/dashboard/orders",
    );
    expect(redirectMock).toHaveBeenCalledWith(
      "https://qkit.merqo.io/dashboard/orders",
    );
  });

  it.each([
    "https://evil.example/x",
    "https://merqo.io.evil.example/x",
    "javascript:alert(1)",
    "//evil.example",
  ])("ignores return_to %s", async (bad) => {
    const out = await resolvePaymentAction(TX_ID, "confirm", bad);
    expect(redirectMock).not.toHaveBeenCalled();
    expect(out.status).toBe("done");
  });

  it("returns an error for another vendor's transaction", async () => {
    applyMock.mockResolvedValue({ status: "not_found" });
    const out = await resolvePaymentAction(TX_ID, "confirm");
    expect(out).toEqual({ status: "error", message: "Payment not found." });
  });

  it("rejects a malformed id without touching the database", async () => {
    const out = await resolvePaymentAction("nope", "confirm");
    expect(out.status).toBe("error");
    expect(applyMock).not.toHaveBeenCalled();
  });

  it.each([
    ["not_allowed", "This payment changed. Reload to see its status."],
    ["unavailable", "Could not save. Try again."],
  ])("maps %s to a plain error", async (status, message) => {
    applyMock.mockResolvedValue({ status });
    expect(await resolvePaymentAction(TX_ID, "confirm")).toEqual({
      status: "error",
      message,
    });
    expect(redirectMock).not.toHaveBeenCalled();
  });
});
