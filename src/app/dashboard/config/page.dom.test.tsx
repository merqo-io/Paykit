// @vitest-environment jsdom
//
// ConfigPage is an async Server Component, same pattern as
// layout.dom.test.tsx: await it directly and render the returned element
// tree with RTL. `PaymentConfigForm` has its own full DOM coverage
// (payment-config-form.dom.test.tsx), so it's stubbed here to keep this
// test focused on ConfigPage's own job: fetching the vendor + config and
// wiring them into props.
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import ConfigPage from "./page";
import type { VendorPaymentConfig } from "@/lib/types";

const { getVendorSessionMock, getConfigMock, PaymentConfigFormMock } =
  vi.hoisted(() => ({
    getVendorSessionMock: vi.fn(),
    getConfigMock: vi.fn(),
    PaymentConfigFormMock: vi.fn(() => (
      <div data-testid="payment-config-form" />
    )),
  }));

const { hasRecentSignInMock, readPayoutHistoryMock } = vi.hoisted(() => ({
  hasRecentSignInMock: vi.fn(),
  readPayoutHistoryMock: vi.fn(),
}));

vi.mock("@/lib/recent-sign-in", () => ({
  hasRecentSignIn: hasRecentSignInMock,
}));
vi.mock("@/lib/payout-history", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/payout-history")>()),
  readPayoutHistory: readPayoutHistoryMock,
}));
vi.mock("@/lib/vendor-session", () => ({
  getVendorSession: getVendorSessionMock,
}));
vi.mock("./actions", () => ({ getConfig: getConfigMock }));
vi.mock("./payment-config-form", () => ({
  PaymentConfigForm: PaymentConfigFormMock,
}));

beforeEach(() => {
  getVendorSessionMock.mockReset().mockResolvedValue({
    supabase: {},
    user: { id: "v1" },
  });
  getConfigMock.mockReset();
  PaymentConfigFormMock.mockClear();
  hasRecentSignInMock.mockReset().mockResolvedValue(true);
  readPayoutHistoryMock.mockReset().mockResolvedValue({ ok: true, value: [] });
});

describe("ConfigPage", () => {
  it("renders the setup heading and passes vendorId + null initial config through", async () => {
    getConfigMock.mockResolvedValue({ ok: true, config: null });

    const jsx = await ConfigPage({ searchParams: Promise.resolve({}) });
    render(jsx);

    expect(
      screen.getByRole("heading", { name: "Payment setup" }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("payment-config-form")).toBeInTheDocument();
    expect(PaymentConfigFormMock).toHaveBeenCalledWith(
      expect.objectContaining({ vendorId: "v1", initial: null }),
      undefined,
    );
  });

  it("passes an existing config through to the form unchanged", async () => {
    const config: VendorPaymentConfig = {
      vendor_id: "v1",
      kind: "paynow",
      uen: "53312345A",
      mobile: null,
      payee_name: "Kopitiam Cart",
      label: null,
      url: null,
      qr_image_url: null,
      verification_method: "manual",
      created_at: "2026-01-01T00:00:00Z",
      updated_at: "2026-01-01T00:00:00Z",
    };
    getConfigMock.mockResolvedValue({ ok: true, config });

    const jsx = await ConfigPage({ searchParams: Promise.resolve({}) });
    render(jsx);

    expect(PaymentConfigFormMock).toHaveBeenCalledWith(
      expect.objectContaining({ vendorId: "v1", initial: config }),
      undefined,
    );
  });

  it.each([
    [
      "a family address",
      "https://qkit.merqo.io/dashboard/booths/b1",
      "https://qkit.merqo.io/dashboard/booths/b1",
    ],
    ["an address outside the family", "https://evil.example/x", null],
    [
      "a repeated address",
      ["https://qkit.merqo.io/a", "https://qkit.merqo.io/b"],
      null,
    ],
    ["no address", undefined, null],
  ])("passes %s to the form as the way back", async (_, raw, expected) => {
    getConfigMock.mockResolvedValue({ ok: true, config: null });

    render(
      await ConfigPage({ searchParams: Promise.resolve({ return_to: raw }) }),
    );

    expect(PaymentConfigFormMock).toHaveBeenCalledWith(
      expect.objectContaining({ returnTo: expected }),
      undefined,
    );
  });

  it("shows an error and no form when the read fails, so nothing can be overwritten", async () => {
    getConfigMock.mockResolvedValue({ ok: false });

    render(await ConfigPage({ searchParams: Promise.resolve({}) }));

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Could not load your payment details.",
    );
    expect(screen.getByRole("link", { name: "Try again" })).toHaveAttribute(
      "href",
      "/dashboard/config",
    );
    expect(screen.queryByTestId("payment-config-form")).not.toBeInTheDocument();
  });
});

describe("ConfigPage payment detail changes", () => {
  const config = { vendor_id: "v1", kind: "paynow" } as VendorPaymentConfig;
  const notice = "To change your payment details, sign in again.";
  const show = async () =>
    render(await ConfigPage({ searchParams: Promise.resolve({}) }));

  it("says to sign in again when details exist and the sign-in is old", async () => {
    getConfigMock.mockResolvedValue({ ok: true, config });
    hasRecentSignInMock.mockResolvedValue(false);
    await show();
    expect(screen.getByText(notice)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Sign in again" })).toHaveAttribute(
      "href",
      "/login?next=%2Fdashboard%2Fconfig",
    );
  });

  it.each([
    ["the sign-in is recent", config, true],
    ["it is the first set-up", null, false],
  ])("says nothing when %s", async (_, initial, recent) => {
    getConfigMock.mockResolvedValue({ ok: true, config: initial });
    hasRecentSignInMock.mockResolvedValue(recent);
    await show();
    expect(screen.queryByText(notice)).not.toBeInTheDocument();
  });

  it("shows when the details last changed and the masked history", async () => {
    getConfigMock.mockResolvedValue({ ok: true, config });
    readPayoutHistoryMock.mockResolvedValue({
      ok: true,
      value: [
        {
          changed_at: "2026-12-20T04:00:00Z",
          old_kind: "paynow",
          old_hint: "345A",
          new_kind: "pointer",
          new_hint: "pay.example.com",
        },
        {
          changed_at: "2026-12-01T04:00:00Z",
          old_kind: "paynow",
          old_hint: "345A",
          new_kind: "paynow",
          new_hint: "345A",
        },
        {
          changed_at: "2026-11-01T04:00:00Z",
          old_kind: null,
          old_hint: null,
          new_kind: "paynow",
          new_hint: "345A",
        },
      ],
    });
    await show();
    expect(screen.getByText(/Last changed/)).toHaveTextContent(/20 Dec 2026/);
    expect(
      screen.getByText(
        "Changed from PayNow ending 345A to a payment link (pay.example.com)",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("Updated: PayNow ending 345A")).toBeInTheDocument();
    expect(screen.getByText("Set up: PayNow ending 345A")).toBeInTheDocument();
  });

  it("says the history could not load rather than showing no changes", async () => {
    getConfigMock.mockResolvedValue({ ok: true, config });
    readPayoutHistoryMock.mockResolvedValue({ ok: false });
    await show();
    expect(
      screen.getByText(/couldn't load the change history/),
    ).toBeInTheDocument();
  });
});
