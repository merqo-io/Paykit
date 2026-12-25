// @vitest-environment jsdom
//
// DashboardPage is an async Server Component, same pattern as
// layout.dom.test.tsx: await it directly and render the returned element
// tree with RTL. Covers the empty-state prompt, the payment-method summary
// card, the transaction count, and the onboarding checklist's visibility.
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import DashboardPage from "./page";
import type { VendorPaymentConfig } from "@/lib/types";

const {
  getConfigMock,
  claimedTxSummaryMock,
  confirmedTotalsMock,
  maybeSingleMock,
  confirmedRowsMock,
  queryTransactionsMock,
  readVendorPlanMock,
  refundedMock,
  cancelledBookingsMock,
} = vi.hoisted(() => ({
  cancelledBookingsMock: vi.fn(),
  getConfigMock: vi.fn(),
  claimedTxSummaryMock: vi.fn(),
  confirmedTotalsMock: vi.fn(),
  maybeSingleMock: vi.fn(),
  confirmedRowsMock: vi.fn(),
  queryTransactionsMock: vi.fn(),
  readVendorPlanMock: vi.fn(),
  refundedMock: vi.fn(),
}));
vi.mock("./transactions/refunded-totals", () => ({
  readRefundedCents: refundedMock,
}));
const { readRecentPayoutChangeMock } = vi.hoisted(() => ({
  readRecentPayoutChangeMock: vi.fn(),
}));
vi.mock("@/lib/payout-history", () => ({
  readRecentPayoutChange: readRecentPayoutChangeMock,
}));
vi.mock("@/lib/vendor-entitlement", () => ({
  readVendorPlan: readVendorPlanMock,
}));

vi.mock("@/lib/vendor-session", () => ({
  getVendorSession: vi.fn(async () => ({
    supabase: {
      from: (table: string) => ({
        select: () => ({
          eq: () =>
            table === "vendor_prefs"
              ? { maybeSingle: maybeSingleMock }
              : { in: cancelledBookingsMock },
        }),
      }),
    },
    user: { id: "v1" },
  })),
}));
vi.mock("./onboarding-actions", () => ({
  dismissOnboarding: vi.fn(async () => {}),
}));
vi.mock("./config/actions", () => ({
  getConfig: getConfigMock,
}));
vi.mock("@/lib/transactions", () => ({
  claimedTxSummary: claimedTxSummaryMock,
  confirmedTotals: confirmedTotalsMock,
  hasConfirmedTransaction: confirmedRowsMock,
  queryTransactions: queryTransactionsMock,
}));

function totals(
  month = { count: 0, cents: 0 },
  today = { count: 0, cents: 0 },
) {
  return { month, today };
}

const RECENT_ROW = {
  id: "t1",
  kit_slug: "qkit",
  order_ref: "ORD-1",
  amount_cents: 1250,
  status: "confirmed",
  created_at: "2026-11-27T02:00:00Z",
};

const PAYNOW_CONFIG: VendorPaymentConfig = {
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

const POINTER_CONFIG: VendorPaymentConfig = {
  ...PAYNOW_CONFIG,
  kind: "pointer",
  uen: null,
  payee_name: null,
  label: "Pay with PayLah",
  url: "https://example.com/pay",
};

beforeEach(() => {
  vi.clearAllMocks();
  readVendorPlanMock.mockResolvedValue("pro");
  maybeSingleMock.mockResolvedValue({
    data: { tour_seen_at: "2026-01-01T00:00:00Z" },
  });
  confirmedRowsMock.mockResolvedValue(false);
  readRecentPayoutChangeMock.mockResolvedValue({ ok: true, value: null });
  getConfigMock.mockResolvedValue({ ok: true, config: PAYNOW_CONFIG });
  claimedTxSummaryMock.mockResolvedValue({ count: 0, cents: 0 });
  confirmedTotalsMock.mockResolvedValue(totals());
  refundedMock.mockReset().mockResolvedValue({});
  queryTransactionsMock.mockResolvedValue({
    rows: [],
    total: 0,
    failed: false,
  });
});

describe("DashboardPage", () => {
  it("shows only the setup prompt, with one action, when the vendor has no payment config yet", async () => {
    getConfigMock.mockResolvedValue({ ok: true, config: null });

    render(await DashboardPage());

    expect(
      screen.getByRole("link", { name: "Set up payments" }),
    ).toHaveAttribute("href", "/dashboard/config");
    expect(screen.queryByText("Confirmed this month")).not.toBeInTheDocument();
  });

  it("hides the setup prompt once a config exists", async () => {
    confirmedTotalsMock.mockResolvedValue(totals({ count: 10, cents: 0 }));

    render(await DashboardPage());

    expect(
      screen.queryByRole("link", { name: "Set up payments" }),
    ).not.toBeInTheDocument();
    expect(screen.getByText("10 confirmed payments")).toBeInTheDocument();
  });

  it("starts the month at midnight Singapore time, by confirmation time", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-02T03:00:00Z"));
    try {
      render(await DashboardPage());
    } finally {
      vi.useRealTimers();
    }

    expect(confirmedTotalsMock).toHaveBeenCalledWith(
      "v1",
      expect.objectContaining({ monthStartIso: "2026-10-31T16:00:00.000Z" }),
    );
  });

  it("titles the page Home, matching its nav label", async () => {
    getConfigMock.mockResolvedValue({ ok: true, config: null });
    const { unmount } = render(await DashboardPage());
    expect(
      screen.getByRole("heading", { level: 1, name: "Home" }),
    ).toBeInTheDocument();
    unmount();

    render(await DashboardPage());
    expect(
      screen.getByRole("heading", { level: 1, name: "Home" }),
    ).toBeInTheDocument();
  });

  it("has no eyebrow above the title", async () => {
    render(await DashboardPage());

    expect(screen.queryByText("Overview")).not.toBeInTheDocument();
  });

  it("shows this month's confirmed amount next to the count", async () => {
    confirmedTotalsMock.mockResolvedValue(totals({ count: 1, cents: 123450 }));

    render(await DashboardPage());

    expect(screen.getByText("S$1,234.50")).toBeInTheDocument();
    expect(screen.getByText("1 confirmed payment")).toBeInTheDocument();
  });

  it("shows a masked PayNow summary with an edit link into config", async () => {
    const jsx = await DashboardPage();
    render(jsx);

    expect(screen.getByText("Payment method")).toBeInTheDocument();
    expect(screen.getByText("PayNow QR · 53••••5A")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Edit payment setup" }),
    ).toHaveAttribute("href", "/dashboard/config");
  });

  it("shows the pointer label (unmasked) for a BYO payment link/QR config", async () => {
    getConfigMock.mockResolvedValue({ ok: true, config: POINTER_CONFIG });

    const jsx = await DashboardPage();
    render(jsx);

    expect(
      screen.getByText("Payment link or QR image · Pay with PayLah"),
    ).toBeInTheDocument();
  });

  it("shows the amount waiting to be confirmed with a link to those payments", async () => {
    claimedTxSummaryMock.mockResolvedValue({ count: 2, cents: 1650 });

    render(await DashboardPage());

    expect(screen.getByText("S$16.50")).toBeInTheDocument();
    expect(
      screen.getByText("2 payments marked paid by customers"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Review these payments" }),
    ).toHaveAttribute("href", "/dashboard/transactions?status=claimed");
  });

  it("uses the singular for one waiting payment", async () => {
    claimedTxSummaryMock.mockResolvedValue({ count: 1, cents: 450 });

    render(await DashboardPage());

    expect(
      screen.getByText("1 payment marked paid by customers"),
    ).toBeInTheDocument();
  });

  it("says nothing is waiting when there is nothing to confirm", async () => {
    render(await DashboardPage());

    expect(
      screen.getByText("Nothing to confirm right now."),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View payments" })).toHaveAttribute(
      "href",
      "/dashboard/transactions",
    );
  });

  it("shows the Get set up card above the content for a new vendor", async () => {
    maybeSingleMock.mockResolvedValue({ data: null });

    render(await DashboardPage());

    expect(screen.getByText("Get set up")).toBeInTheDocument();
    expect(screen.getByText("1 of 3 done")).toBeInTheDocument();
    expect(screen.getByText("Payment method")).toBeInTheDocument();
  });

  it("counts the stored preview stamp and a confirmed payment", async () => {
    maybeSingleMock.mockResolvedValue({
      data: {
        tour_seen_at: null,
        onboarding_dismissed_at: null,
        qr_previewed_at: "2026-01-01T00:00:00Z",
      },
    });
    confirmedRowsMock.mockResolvedValue(true);

    render(await DashboardPage());

    expect(screen.getByText("You're set up")).toBeInTheDocument();
  });

  it("hides the card once dismissed", async () => {
    maybeSingleMock.mockResolvedValue({
      data: {
        tour_seen_at: null,
        onboarding_dismissed_at: "2026-01-01T00:00:00Z",
        qr_previewed_at: null,
      },
    });

    render(await DashboardPage());

    expect(screen.queryByText("Get set up")).not.toBeInTheDocument();
  });

  it("hides the card for an existing vendor whose payment setup is done", async () => {
    render(await DashboardPage());

    expect(screen.queryByText("Get set up")).not.toBeInTheDocument();
  });

  it("shows an existing vendor the card when payment setup is missing", async () => {
    getConfigMock.mockResolvedValue({ ok: true, config: null });

    render(await DashboardPage());

    expect(screen.getByText("Get set up")).toBeInTheDocument();
  });

  it("starts today at midnight Singapore time for the Confirmed today card", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-02T20:00:00Z"));
    try {
      render(await DashboardPage());
    } finally {
      vi.useRealTimers();
    }

    expect(confirmedTotalsMock).toHaveBeenCalledWith(
      "v1",
      expect.objectContaining({ todayStartIso: "2026-11-02T16:00:00.000Z" }),
    );
    expect(screen.getByText("Confirmed today")).toBeInTheDocument();
  });

  it("lists recent payments linking to the ledger, with a View all link", async () => {
    queryTransactionsMock.mockResolvedValue({
      rows: [
        {
          id: "t1",
          kit_slug: "qkit",
          order_ref: "ORD-1",
          amount_cents: 1250,
          status: "confirmed",
          created_at: "2026-11-27T02:00:00Z",
        },
      ],
      total: 1,
      failed: false,
    });

    render(await DashboardPage());

    expect(queryTransactionsMock).toHaveBeenCalledWith("v1", {
      page: 1,
      pageSize: 5,
    });
    expect(
      screen.getAllByRole("heading", { name: "Recent payments" }),
    ).toHaveLength(1);
    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(
      screen.getAllByRole("columnheader").map((h) => h.textContent),
    ).toEqual(["Amount", "Kit", "Status", "Date"]);
    expect(screen.getByRole("link", { name: /12\.50/ })).toHaveAttribute(
      "href",
      "/dashboard/transactions?q=ORD-1",
    );
    expect(
      screen.getByRole("link", { name: "View all payments" }),
    ).toHaveAttribute("href", "/dashboard/transactions");
  });

  it("links Free-plan rows to the plain ledger, since search is paid-only", async () => {
    readVendorPlanMock.mockResolvedValue("free");
    queryTransactionsMock.mockResolvedValue({
      rows: [
        {
          id: "t1",
          kit_slug: "qkit",
          order_ref: "ORD-1",
          amount_cents: 1250,
          status: "confirmed",
          created_at: "2026-11-27T02:00:00Z",
        },
      ],
      total: 1,
      failed: false,
    });

    render(await DashboardPage());

    expect(screen.getByRole("link", { name: /12[.]50/ })).toHaveAttribute(
      "href",
      "/dashboard/transactions",
    );
  });

  it("shows a quiet empty line when there are no payments yet", async () => {
    render(await DashboardPage());

    expect(screen.getByText("No payments yet.")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "View all payments" }),
    ).not.toBeInTheDocument();
  });
});

describe("DashboardPage payment detail change notice", () => {
  const link = { name: "Check payment details" };

  it("links a recent change to the payment details page", async () => {
    readRecentPayoutChangeMock.mockResolvedValue({
      ok: true,
      value: { changed_at: "2026-12-20T04:00:00Z" },
    });
    render(await DashboardPage());
    expect(screen.getByText(/were changed on/)).toHaveTextContent(
      /20 Dec 2026/,
    );
    expect(screen.getByRole("link", link)).toHaveAttribute(
      "href",
      "/dashboard/config",
    );
  });

  it("shows nothing when there is no recent change", async () => {
    render(await DashboardPage());
    expect(screen.queryByRole("link", link)).not.toBeInTheDocument();
    expect(screen.queryByText(/recent changes/)).not.toBeInTheDocument();
  });

  it("says the changes could not load when the read fails", async () => {
    readRecentPayoutChangeMock.mockResolvedValue({ ok: false });
    render(await DashboardPage());
    expect(
      screen.getByText(/couldn't load recent changes/),
    ).toBeInTheDocument();
  });
});

describe("Home when a read fails", () => {
  it("says the confirmed tiles could not load instead of showing zero", async () => {
    confirmedTotalsMock.mockResolvedValue(null);

    render(await DashboardPage());

    expect(screen.getAllByText(/^Could not load/)).toHaveLength(2);
    expect(screen.queryByText("0 confirmed payments")).not.toBeInTheDocument();
    expect(
      screen.getByText("Nothing to confirm right now."),
    ).toBeInTheDocument();
  });

  it("does not claim nothing is waiting when the waiting read fails", async () => {
    claimedTxSummaryMock.mockResolvedValue(null);

    render(await DashboardPage());

    expect(screen.getAllByText(/^Could not load/)).toHaveLength(1);
    expect(
      screen.queryByText("Nothing to confirm right now."),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View payments" })).toHaveAttribute(
      "href",
      "/dashboard/transactions",
    );
  });
});

describe("Home recent payments refunds", () => {
  it.each([
    [1250, "Refunded S$12.50"],
    [200, "Partly refunded S$2.00"],
  ])("marks %i refunded cents as %s", async (cents, label) => {
    queryTransactionsMock.mockResolvedValue({
      rows: [RECENT_ROW],
      total: 1,
      failed: false,
    });
    refundedMock.mockResolvedValue({ t1: cents });

    render(await DashboardPage());

    expect(screen.getByText(label)).toBeInTheDocument();
    expect(refundedMock).toHaveBeenCalledWith(expect.anything(), ["t1"]);
  });
});

describe("Home checklist for a payment link vendor", () => {
  it("leaves the QR preview step out of the count", async () => {
    getConfigMock.mockResolvedValue({ ok: true, config: POINTER_CONFIG });
    maybeSingleMock.mockResolvedValue({ data: null });

    render(await DashboardPage());

    expect(screen.getByText("1 of 2 done")).toBeInTheDocument();
    expect(screen.queryByText("Preview your QR")).not.toBeInTheDocument();
  });
});

describe("Home when setup or list reads fail", () => {
  const setupHeading = "Add your PayNow details to start taking payments";

  it("says recent payments could not load rather than that there are none", async () => {
    queryTransactionsMock.mockResolvedValue({
      rows: [],
      total: 0,
      failed: true,
    });

    render(await DashboardPage());

    expect(
      screen.getByText("Could not load. Refresh to try again."),
    ).toBeInTheDocument();
    expect(screen.queryByText("No payments yet.")).not.toBeInTheDocument();
  });

  it("does not ask for setup when the config read fails, and keeps the totals and payments", async () => {
    getConfigMock.mockResolvedValue({ ok: false });
    maybeSingleMock.mockResolvedValue({ data: null });
    queryTransactionsMock.mockResolvedValue({
      rows: [RECENT_ROW],
      total: 1,
      failed: false,
    });

    render(await DashboardPage());

    expect(screen.queryByText(setupHeading)).not.toBeInTheDocument();
    expect(screen.getByText("Confirmed today")).toBeInTheDocument();
    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(
      screen.getByText("Could not load. Refresh to try again."),
    ).toBeInTheDocument();
    expect(screen.queryByText("Get set up")).not.toBeInTheDocument();
  });

  it("says refunds could not load under Recent payments", async () => {
    queryTransactionsMock.mockResolvedValue({
      rows: [RECENT_ROW],
      total: 1,
      failed: false,
    });
    refundedMock.mockResolvedValue(null);

    render(await DashboardPage());

    expect(
      screen.getByText("Refunds could not load. Refresh to try again."),
    ).toBeInTheDocument();
  });

  it("hides the checklist when the preferences read fails", async () => {
    maybeSingleMock.mockResolvedValue({
      data: null,
      error: { message: "boom" },
    });

    render(await DashboardPage());

    expect(screen.queryByText("Get set up")).not.toBeInTheDocument();
  });

  it("hides the checklist when the confirmed-payment read fails", async () => {
    maybeSingleMock.mockResolvedValue({ data: null });
    confirmedRowsMock.mockResolvedValue(null);

    render(await DashboardPage());

    expect(screen.queryByText("Get set up")).not.toBeInTheDocument();
  });
});

describe("Home recent payments of a cancelled booking", () => {
  const BOOKING_ID = "11111111-1111-4111-8111-111111111111";
  const show = async (status: string) => {
    queryTransactionsMock.mockResolvedValue({
      rows: [
        {
          ...RECENT_ROW,
          status,
          kit_slug: "paykit",
          order_ref: `booking:${BOOKING_ID}:balance`,
        },
      ],
      total: 1,
      failed: false,
    });
    render(await DashboardPage());
  };

  it.each([
    ["pending", "Booking cancelled"],
    ["claimed", "Marked paid"],
  ])("labels a %s payment %s", async (status, label) => {
    cancelledBookingsMock.mockResolvedValue({
      data: [{ id: BOOKING_ID }],
      error: null,
    });
    await show(status);
    expect(screen.getByText(label)).toBeInTheDocument();
  });

  it("keeps Awaiting payment when the booking lookup fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    cancelledBookingsMock.mockResolvedValue({
      data: null,
      error: { message: "down" },
    });
    await show("pending");
    expect(screen.getByText("Awaiting payment")).toBeInTheDocument();
  });
});
