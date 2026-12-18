// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

const { sessionMock, ownMock, proofMock } = vi.hoisted(() => ({
  sessionMock: vi.fn(),
  ownMock: vi.fn(),
  proofMock: vi.fn(),
}));
vi.mock("@/lib/vendor-session", () => ({ getVendorSession: sessionMock }));
vi.mock("@/lib/vendor-transaction", () => ({
  requireOwnTransaction: ownMock,
}));
vi.mock("@/lib/ledger-proof", () => ({ loadVendorProof: proofMock }));
vi.mock("@/lib/supabase/server", () => ({
  createServiceClient: vi.fn().mockResolvedValue({}),
}));
vi.mock("../actions", () => ({ resolvePaymentAction: vi.fn() }));

import ConfirmPage from "./page";

const TX_ID = "11111111-1111-4111-8111-111111111111";
const BACK = "https://qkit.merqo.io/dashboard/orders";

const tx = (status: string) => ({
  id: TX_ID,
  status,
  amount_cents: 1250,
  order_ref: "A-1",
});

async function show(status: string, search: Record<string, string> = {}) {
  ownMock.mockResolvedValue(tx(status));
  render(
    await ConfirmPage({
      params: Promise.resolve({ transactionId: TX_ID }),
      searchParams: Promise.resolve(search),
    }),
  );
}

beforeEach(() => {
  sessionMock
    .mockReset()
    .mockResolvedValue({ supabase: {}, user: { id: "v1" } });
  ownMock.mockReset();
  proofMock.mockReset().mockResolvedValue({
    status: "ok",
    evidence: {
      proof_url: "https://storage.example/proof.png",
      signals: {
        amount_match: null,
        duplicate_of: { order_ref: "B-2" },
      },
    },
  });
});

describe("ConfirmPage", () => {
  it("scopes the read to the signed-in vendor", async () => {
    await show("pending");
    expect(ownMock).toHaveBeenCalledWith({}, "v1", TX_ID);
  });

  it("offers Accept only for a pending counter payment", async () => {
    await show("pending");
    expect(screen.getByText("Order A-1")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Accept payment" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Decline" })).toBeNull();
    expect(proofMock).not.toHaveBeenCalled();
  });

  it("offers Accept and Decline with the screenshot and duplicate warning when claimed", async () => {
    await show("claimed");
    expect(screen.getByRole("button", { name: "Accept payment" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Decline" })).toBeTruthy();
    expect(
      screen.getByAltText("Customer payment screenshot").getAttribute("src"),
    ).toBe("https://storage.example/proof.png");
    expect(
      screen.getByText(/Same screenshot as another payment: B-2/),
    ).toBeTruthy();
  });

  it("tells the vendor when a claim has no screenshot, in the warning tone", async () => {
    proofMock.mockResolvedValue({ status: "ok", evidence: null });
    await show("claimed");
    expect(screen.getByText(/No screenshot/).className).toContain(
      "text-warning",
    );
  });

  it.each([
    [true, "Amount found in screenshot", "text-success"],
    [false, "Amount not found", "text-warning"],
  ])("colours the amount check (%s)", async (amount_match, text, tone) => {
    proofMock.mockResolvedValue({
      status: "ok",
      evidence: {
        proof_url: "https://storage.example/proof.png",
        signals: { amount_match, duplicate_of: null },
      },
    });
    await show("claimed");
    expect(screen.getByText(text).className).toContain(tone);
  });

  it("shows the done state with a Back link, and no buttons, when already confirmed", async () => {
    await show("confirmed", { return_to: BACK });
    expect(screen.getByText("Payment accepted.")).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Back" }).getAttribute("href"),
    ).toBe(BACK);
    expect(screen.queryByRole("button", { name: "Accept payment" })).toBeNull();
  });

  it("omits Back when return_to is not allowed", async () => {
    await show("confirmed", { return_to: "https://evil.example" });
    expect(screen.queryByRole("link", { name: "Back" })).toBeNull();
  });

  it("shows any other status read-only", async () => {
    await show("expired");
    expect(screen.queryByRole("button", { name: "Accept payment" })).toBeNull();
  });
});
