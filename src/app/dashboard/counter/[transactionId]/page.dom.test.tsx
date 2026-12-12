// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

const { sessionMock, ownMock } = vi.hoisted(() => ({
  sessionMock: vi.fn(),
  ownMock: vi.fn(),
}));
vi.mock("@/lib/vendor-session", () => ({ getVendorSession: sessionMock }));
vi.mock("@/lib/vendor-transaction", () => ({
  requireOwnTransaction: ownMock,
}));
vi.mock("../actions", () => ({ counterStatusAction: vi.fn() }));
vi.mock("../../confirm/actions", () => ({ resolvePaymentAction: vi.fn() }));

import CounterPage from "./page";

const TX_ID = "11111111-1111-4111-8111-111111111111";

async function show(status: string, search: Record<string, string> = {}) {
  ownMock.mockResolvedValue({
    id: TX_ID,
    status,
    qr_payload: "000201",
    amount_cents: 1250,
    order_ref: "A-1",
  });
  render(
    await CounterPage({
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
});

describe("CounterPage", () => {
  it("renders the vendor's own pending transaction with Mark paid", async () => {
    await show("pending");
    expect(ownMock).toHaveBeenCalledWith({}, "v1", TX_ID);
    expect(screen.getByText("Order A-1")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Mark paid" })).toBeTruthy();
  });

  it("carries a valid return_to into the done state", async () => {
    await show("confirmed", {
      return_to: "https://qkit.merqo.io/dashboard/orders",
    });
    expect(
      screen.getByRole("link", { name: "Back" }).getAttribute("href"),
    ).toBe("https://qkit.merqo.io/dashboard/orders");
  });

  it("links a claim to its confirm page, keeping a valid return_to", async () => {
    const back = "https://qkit.merqo.io/dashboard/orders";
    await show("claimed", { return_to: back });
    expect(
      screen
        .getByRole("link", { name: "Check screenshot" })
        .getAttribute("href"),
    ).toBe(
      `/dashboard/confirm/${TX_ID}?${new URLSearchParams({ return_to: back }).toString()}`,
    );
  });
});
