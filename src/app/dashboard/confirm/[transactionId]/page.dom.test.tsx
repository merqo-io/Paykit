// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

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
import { resolvePaymentAction } from "../actions";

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
    proofMock.mockResolvedValue({ status: "not_found" });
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

  it.each([
    ["A-1", "Back to payments", "/dashboard/transactions?status=claimed"],
    [
      `booking:${TX_ID}:deposit`,
      "Back to booking",
      `/dashboard/bookings/${TX_ID}`,
    ],
    [
      `booking:${TX_ID}:balance`,
      "Back to booking",
      `/dashboard/bookings/${TX_ID}`,
    ],
    [
      "booking:nope:deposit",
      "Back to payments",
      "/dashboard/transactions?status=claimed",
    ],
  ])(
    "links back inside PayKit for %s without a usable return_to",
    async (order_ref, name, href) => {
      ownMock.mockResolvedValue({ ...tx("confirmed"), order_ref });
      render(
        await ConfirmPage({
          params: Promise.resolve({ transactionId: TX_ID }),
          searchParams: Promise.resolve({
            return_to: "https://evil.example",
          }),
        }),
      );
      expect(screen.getByRole("link", { name }).getAttribute("href")).toBe(
        href,
      );
    },
  );

  it("shows any other status read-only", async () => {
    await show("expired");
    expect(screen.queryByRole("button", { name: "Accept payment" })).toBeNull();
  });
});

describe("ConfirmPage second look before accepting", () => {
  const clean = { amount_match: true, duplicate_of: null };
  const evidence = (signals: object) => ({
    status: "ok",
    evidence: { proof_url: "https://storage.example/proof.png", signals },
  });
  const accept = () =>
    fireEvent.click(screen.getByRole("button", { name: "Accept payment" }));

  beforeEach(() => {
    vi.mocked(resolvePaymentAction)
      .mockReset()
      .mockResolvedValue({ status: "done", outcome: "confirmed" });
  });

  it.each([true, null])(
    "accepts a claim with a clean screenshot in one tap (match: %s)",
    async (amount_match) => {
      proofMock.mockResolvedValue(evidence({ ...clean, amount_match }));
      await show("claimed");
      accept();
      await waitFor(() => expect(resolvePaymentAction).toHaveBeenCalled());
      expect(screen.queryByRole("alert")).toBeNull();
    },
  );

  it.each([
    ["pending", null, /has not marked this as paid/],
    ["claimed", null, /no payment screenshot/],
    ["claimed", { ...clean, amount_match: false }, /amount was not found/],
    [
      "claimed",
      { ...clean, duplicate_of: { order_ref: "B-2" } },
      /same as another payment/,
    ],
  ] as const)(
    "asks again for a %s payment (%#)",
    async (status, signals, reason) => {
      proofMock.mockResolvedValue(
        signals ? evidence(signals) : { status: "not_found" },
      );
      await show(status);
      accept();
      const alert = screen.getByRole("alert");
      expect(alert.textContent).toMatch(reason);
      expect(alert.textContent).toMatch(/can.t be undone/);
      expect(resolvePaymentAction).not.toHaveBeenCalled();
      fireEvent.click(
        screen.getByRole("button", { name: "Yes, accept payment" }),
      );
      await waitFor(() =>
        expect(resolvePaymentAction).toHaveBeenCalledWith(
          TX_ID,
          "confirm",
          undefined,
        ),
      );
      expect(
        await screen.findByRole("link", { name: "Back to payments" }),
      ).toBeTruthy();
    },
  );

  it("goes back without accepting", async () => {
    await show("pending");
    accept();
    fireEvent.click(screen.getByRole("button", { name: "Go back" }));
    expect(screen.getByRole("button", { name: "Accept payment" })).toBeTruthy();
    expect(resolvePaymentAction).not.toHaveBeenCalled();
  });

  it.each([
    [
      "the duplicate check could not run",
      { ...evidence(clean), duplicateUnchecked: true },
      /couldn.t check whether this screenshot was used before/,
    ],
    [
      "the screenshot could not be loaded",
      { status: "unavailable" },
      /screenshot could not be loaded/,
    ],
  ])("asks again when %s", async (_case, proof, reason) => {
    proofMock.mockResolvedValue(proof);
    await show("claimed");
    expect(
      screen.queryByText(/no payment screenshot|No screenshot/),
    ).toBeNull();
    accept();
    expect(screen.getByRole("alert").textContent).toMatch(reason);
    expect(resolvePaymentAction).not.toHaveBeenCalled();
  });
});

describe("ConfirmPage for a cancelled booking", () => {
  it("labels the unpaid payment as cancelled", async () => {
    sessionMock.mockResolvedValue({
      supabase: {
        from: () => ({
          select: () => ({
            eq: () => ({
              in: async () => ({
                data: [{ id: "33333333-3333-4333-8333-333333333333" }],
                error: null,
              }),
            }),
          }),
        }),
      },
      user: { id: "v1" },
    });
    ownMock.mockResolvedValue({
      ...tx("pending"),
      kit_slug: "paykit",
      order_ref: "booking:33333333-3333-4333-8333-333333333333:deposit",
    });
    render(
      await ConfirmPage({
        params: Promise.resolve({ transactionId: TX_ID }),
        searchParams: Promise.resolve({}),
      }),
    );
    expect(screen.getByText("Booking cancelled")).toBeTruthy();
    expect(screen.queryByText("Awaiting payment")).toBeNull();
  });
});
