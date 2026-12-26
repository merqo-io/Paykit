// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";

const { loadMock, allowedMock, notFoundMock, redirectMock, auditMock } =
  vi.hoisted(() => ({
    loadMock: vi.fn(),
    allowedMock: vi.fn(),
    notFoundMock: vi.fn(),
    redirectMock: vi.fn(),
    auditMock: vi.fn(),
  }));

vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-forwarded-for": "203.0.113.5" }),
}));
vi.mock("next/navigation", () => ({
  notFound: notFoundMock,
  redirect: redirectMock,
}));
vi.mock("@/lib/supabase/server", () => ({
  createServiceClient: async () => {
    const query = {
      select: () => query,
      eq: () => query,
      in: () => query,
      order: () => query,
      limit: () => query,
      maybeSingle: auditMock,
    };
    return { from: () => query };
  },
}));
vi.mock("@/lib/hosted-pay", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/hosted-pay")>()),
  loadHostedPayment: loadMock,
  hostedPayAllowed: allowedMock,
}));
vi.mock("./pay-panel", () => ({
  PayPanel: (props: Record<string, unknown>) => (
    <div data-testid="pay-panel">{JSON.stringify(props)}</div>
  ),
}));

import PayPage, { metadata } from "./page";

const TX_ID = "22222222-2222-2222-8222-222222222222";
const TOKEN = "a".repeat(43);
const RETURN_URL = "https://qkit.merqo.io/order/b1/pay?t=abc";

const PAYMENT = {
  id: TX_ID,
  status: "pending",
  amountCents: 450,
  title: "Order from Kopitiam Cart",
  sellerName: "Kopitiam Cart",
  returnUrl: RETURN_URL,
  expiresAt: null,
  view: { type: "qr", payload: "PAYLOAD" },
};
const ROW = {
  id: TX_ID,
  vendor_id: "11111111-1111-1111-8111-111111111111",
  order_ref: "order-ref-secret",
  kit_slug: "qkit",
  pay_token_hash: "f".repeat(64),
};

class Stop extends Error {}

// Called with no argument it carries the right token; an explicit
// `undefined` is a link with no token at all.
function page(...given: [k?: string | string[]]) {
  const k = given.length > 0 ? given[0] : TOKEN;
  return PayPage({
    params: Promise.resolve({ id: TX_ID }),
    searchParams: Promise.resolve({ k }),
  });
}

beforeEach(() => {
  auditMock.mockReset().mockResolvedValue({ data: null, error: null });
  allowedMock.mockReset().mockResolvedValue("allowed");
  loadMock
    .mockReset()
    .mockResolvedValue({ ok: true, row: ROW, payment: PAYMENT });
  notFoundMock.mockReset().mockImplementation(() => {
    throw new Stop("not found");
  });
  redirectMock.mockReset().mockImplementation(() => {
    throw new Stop("redirect");
  });
});

describe("PayPage", () => {
  it("asks search engines and referrers to stay out", () => {
    expect(metadata.robots).toEqual({ index: false, follow: false });
    expect(metadata.referrer).toBe("no-referrer");
  });

  it("renders the panel for a pending payment with plain data only", async () => {
    render(await page());
    const props = JSON.parse(screen.getByTestId("pay-panel").textContent!);
    expect(props).toEqual({
      id: TX_ID,
      token: TOKEN,
      title: "Order from Kopitiam Cart",
      sellerName: "Kopitiam Cart",
      amountCents: 450,
      expiresAt: null,
      view: { type: "qr", payload: "PAYLOAD" },
    });
  });

  it("shows the expired notice, not the panel, for a pending payment past its expiry", async () => {
    loadMock.mockResolvedValue({
      ok: true,
      row: ROW,
      payment: { ...PAYMENT, expiresAt: "2020-01-01T00:00:00Z" },
    });
    render(await page());
    expect(
      screen.getByRole("heading", { name: "This order has expired" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Do not pay for it/)).toBeInTheDocument();
    expect(screen.queryByTestId("pay-panel")).not.toBeInTheDocument();
  });

  it("passes a future expiry to the panel", async () => {
    const expiresAt = new Date(Date.now() + 600_000).toISOString();
    loadMock.mockResolvedValue({
      ok: true,
      row: ROW,
      payment: { ...PAYMENT, expiresAt },
    });
    render(await page());
    expect(screen.getByTestId("pay-panel").textContent).toContain(expiresAt);
  });

  it("leaves a claimed payment alone whatever its expiry", async () => {
    loadMock.mockResolvedValue({
      ok: true,
      row: ROW,
      payment: {
        ...PAYMENT,
        status: "claimed",
        returnUrl: null,
        expiresAt: "2020-01-01T00:00:00Z",
      },
    });
    render(await page());
    expect(screen.getByTestId("pay-panel").textContent).toContain(
      '"initialClaimed":true',
    );
  });

  it("sends nothing about the vendor, the order or the kit to the browser", async () => {
    const { container } = render(await page());
    expect(container.innerHTML).not.toContain(ROW.vendor_id);
    expect(container.innerHTML).not.toContain("order-ref-secret");
    expect(container.innerHTML).not.toContain(ROW.pay_token_hash);
    expect(container.innerHTML).not.toContain(ROW.kit_slug);
  });

  it.each([
    ["no token", undefined],
    ["a token given twice", [TOKEN, TOKEN]],
    ["a token that is too short", "short"],
  ])("is a 404 with %s, before anything is read", async (_name, k) => {
    await expect(page(k)).rejects.toThrow("not found");
    expect(allowedMock).not.toHaveBeenCalled();
    expect(loadMock).not.toHaveBeenCalled();
  });

  it("is a 404 when the token is not this payment's", async () => {
    loadMock.mockResolvedValue({ ok: false, reason: "not_found" });
    await expect(page()).rejects.toThrow("not found");
  });

  it("counts the view against the address and the token", async () => {
    await page();
    expect(allowedMock).toHaveBeenCalledWith(
      expect.anything(),
      "view",
      "203.0.113.5",
      TOKEN,
    );
  });

  it("shows a wait notice, and reads nothing, when rate limited", async () => {
    allowedMock.mockResolvedValue("limited");
    render(await page());
    expect(
      screen.getByRole("heading", { name: "Too many tries" }),
    ).toBeInTheDocument();
    expect(loadMock).not.toHaveBeenCalled();
    expect(screen.queryByTestId("pay-panel")).not.toBeInTheDocument();
  });

  it("shows the retry notice, not the wait notice, and reads nothing, when the limiter is unavailable", async () => {
    allowedMock.mockResolvedValue("unavailable");
    render(await page());
    expect(
      screen.getByRole("heading", { name: "Could not load payment" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Too many tries")).not.toBeInTheDocument();
    expect(loadMock).not.toHaveBeenCalled();
    expect(screen.queryByTestId("pay-panel")).not.toBeInTheDocument();
  });

  it("shows a retry notice and no payment when the read fails", async () => {
    loadMock.mockResolvedValue({ ok: false, reason: "unavailable" });
    render(await page());
    expect(
      screen.getByRole("heading", { name: "Could not load payment" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Refresh this page in a moment. If you have already paid, do not pay again.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("pay-panel")).not.toBeInTheDocument();
    expect(notFoundMock).not.toHaveBeenCalled();
  });

  it.each([["claimed"], ["confirmed"]])(
    "sends a %s payment straight to its return address",
    async (status) => {
      loadMock.mockResolvedValue({
        ok: true,
        row: ROW,
        payment: { ...PAYMENT, status },
      });
      await expect(page()).rejects.toThrow("redirect");
      expect(redirectMock).toHaveBeenCalledWith(RETURN_URL);
    },
  );

  it("keeps the live panel for a claimed payment with nowhere to return to", async () => {
    loadMock.mockResolvedValue({
      ok: true,
      row: ROW,
      payment: { ...PAYMENT, status: "claimed", returnUrl: null },
    });
    render(await page());
    expect(screen.getByTestId("pay-panel").textContent).toContain(
      '"initialClaimed":true',
    );
    expect(redirectMock).not.toHaveBeenCalled();
  });

  it.each([
    ["Kopitiam Cart", "Kopitiam Cart"],
    [null, "the seller"],
  ])(
    "gives the final notice for a confirmed payment, seller %s",
    async (sellerName, who) => {
      loadMock.mockResolvedValue({
        ok: true,
        row: ROW,
        payment: {
          ...PAYMENT,
          status: "confirmed",
          returnUrl: null,
          sellerName,
        },
      });
      render(await page());
      expect(
        screen.getByRole("heading", { name: "Payment received" }),
      ).toBeInTheDocument();
      expect(screen.getByText(new RegExp(`Ask ${who}`))).toBeInTheDocument();
      expect(screen.queryByTestId("pay-panel")).not.toBeInTheDocument();
    },
  );

  it("tells a rate-limited buyer what to do", async () => {
    allowedMock.mockResolvedValue("limited");
    render(await page());
    expect(screen.getByText("Wait a minute, then refresh it.")).toBeVisible();
  });

  it("points a buyer whose payment will not load at a new QR", async () => {
    loadMock.mockResolvedValue({ ok: false, reason: "unavailable" });
    render(await page());
    expect(
      screen.getByText(/Ask the seller for a new link or QR/),
    ).toBeVisible();
  });
});

describe("PayPage after a seller's decline", () => {
  const audit = (action: string, detail: unknown = null) =>
    auditMock.mockResolvedValue({ data: { action, detail }, error: null });
  const decline = () => audit("unclaimed", { by: "vendor_dashboard" });
  const expired = () =>
    loadMock.mockResolvedValue({
      ok: true,
      row: ROW,
      payment: { ...PAYMENT, expiresAt: "2020-01-01T00:00:00Z" },
    });
  const panelText = () => screen.getByTestId("pay-panel").textContent;

  it("tells the panel about the decline after a reload, with a return address too", async () => {
    decline();
    render(await page());
    expect(panelText()).toContain('"initialDeclined":true');
  });

  it.each([
    ["the customer's own Undo", "unclaimed", null],
    ["a claim made again since", "claimed", { via: "pay_page" }],
  ])("shows no decline for %s", async (_name, action, detail) => {
    audit(action, detail);
    render(await page());
    expect(panelText()).not.toContain("initialDeclined");
  });

  it("shows the declined copy, not the expired notice, once the order has expired", async () => {
    decline();
    expired();
    render(await page());
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent(
      "Kopitiam Cart could not confirm your payment.",
    );
    expect(alert).toHaveTextContent("Already paid? Do not pay again.");
    expect(screen.queryByText(/Do not pay for it/)).not.toBeInTheDocument();
    expect(screen.queryByTestId("pay-panel")).not.toBeInTheDocument();
  });

  it("asks for a retry, not the expired notice, when the audit read of an expired order fails", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    auditMock.mockResolvedValue({ data: null, error: { message: "boom" } });
    expired();
    render(await page());
    expect(
      screen.getByRole("heading", { name: "Could not load payment" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/do not pay again/)).toBeInTheDocument();
    expect(screen.queryByText(/Do not pay for it/)).not.toBeInTheDocument();
    expect(screen.queryByTestId("pay-panel")).not.toBeInTheDocument();
    log.mockRestore();
  });

  it("logs a failed audit read and renders an unexpired order as not declined", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    auditMock.mockResolvedValue({ data: null, error: { message: "boom" } });
    render(await page());
    expect(panelText()).not.toContain("initialDeclined");
    expect(log).toHaveBeenCalledWith("hosted pay: decline read failed", "boom");
    log.mockRestore();
  });

  it("does not read the audit trail for a claimed payment or a bad token", async () => {
    loadMock.mockResolvedValue({
      ok: true,
      row: ROW,
      payment: { ...PAYMENT, status: "claimed", returnUrl: null },
    });
    render(await page());
    loadMock.mockResolvedValue({ ok: false, reason: "not_found" });
    await expect(page()).rejects.toThrow("not found");
    expect(auditMock).not.toHaveBeenCalled();
  });
});

describe("PayPage for a booking payment", () => {
  const BOOKING_ROW = {
    ...ROW,
    kit_slug: "paykit",
    order_ref: "booking:33333333-3333-4333-8333-333333333333:balance",
    status: "pending",
  };
  const show = async () => {
    loadMock.mockResolvedValue({
      ok: true,
      row: BOOKING_ROW,
      payment: { ...PAYMENT, title: "Booking balance", returnUrl: null },
    });
    render(await page());
  };

  it("shows no QR once the booking is cancelled", async () => {
    auditMock.mockResolvedValue({
      data: { status: "cancelled" },
      error: null,
    });
    await show();
    expect(
      screen.getByRole("heading", { name: "This booking was cancelled" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Do not pay. If you already paid, contact the seller."),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("pay-panel")).toBeNull();
  });

  it("fails closed when the booking cannot be read", async () => {
    vi.spyOn(console, "error").mockImplementationOnce(() => {});
    auditMock.mockResolvedValue({ data: null, error: { message: "down" } });
    await show();
    expect(
      screen.getByRole("heading", { name: "Could not load payment" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Ask the seller for a new link or QR/),
    ).toBeInTheDocument();
    expect(screen.queryByText(/stall/)).toBeNull();
    expect(screen.queryByTestId("pay-panel")).toBeNull();
  });
});
