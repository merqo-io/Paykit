// @vitest-environment jsdom
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import type { Booking, Transaction } from "@/lib/types";

const {
  getVendorSessionMock,
  listAllTransactionsMock,
  listAllBookingsMock,
  RevenueChartMock,
  readVendorPlanMock,
  listConfirmedBetweenMock,
  listRefundedCentsMock,
} = vi.hoisted(() => ({
  listRefundedCentsMock: vi.fn(),
  readVendorPlanMock: vi.fn(),
  listConfirmedBetweenMock: vi.fn(),
  getVendorSessionMock: vi.fn(),
  listAllTransactionsMock: vi.fn(),
  listAllBookingsMock: vi.fn(),
  RevenueChartMock: vi.fn(() => <div data-testid="revenue-chart" />),
}));

vi.mock("@/lib/vendor-session", () => ({
  getVendorSession: getVendorSessionMock,
}));
vi.mock("@/lib/transactions", () => ({
  listAllTransactions: listAllTransactionsMock,
  listConfirmedBetween: listConfirmedBetweenMock,
}));
vi.mock("@/lib/refunds", () => ({
  listRefundedCents: listRefundedCentsMock,
}));
vi.mock("@/lib/vendor-entitlement", () => ({
  readVendorPlan: readVendorPlanMock,
}));
vi.mock("@/lib/bookings", () => ({ listAllBookings: listAllBookingsMock }));
// ResponsiveContainer needs real layout, which jsdom does not provide.
vi.mock("../stats/revenue-chart", () => ({ RevenueChart: RevenueChartMock }));

import ReportsPage from "./page";

const TX: Transaction = {
  id: "tx1",
  vendor_id: "v1",
  kit_slug: "paykit",
  order_ref: "booking:b1:deposit",
  amount_cents: 100000,
  status: "confirmed",
  qr_payload: "0002...",
  claimed_at: "2026-06-01T00:00:00Z",
  confirmed_at: "2026-06-01T00:01:00Z",
  created_at: "2026-06-01T00:00:00Z",
};

const BOOKING: Booking = {
  id: "b1",
  vendor_id: "v1",
  customer_name: "Jane Tan",
  customer_phone: null,
  event_date: "2026-12-25",
  total_amount_cents: 100000,
  deposit_amount_cents: 30000,
  balance_amount_cents: 70000,
  balance_due_date: "2026-12-18",
  status: "deposit_paid",
  deposit_transaction_id: "tx1",
  balance_transaction_id: null,
  created_at: "2026-06-01T00:00:00Z",
  updated_at: "2026-06-01T00:00:00Z",
  customer_details_removed_at: null,
};

async function renderPage(params: Record<string, string> = {}) {
  render(await ReportsPage({ searchParams: Promise.resolve(params) }));
}

beforeEach(() => {
  getVendorSessionMock
    .mockReset()
    .mockResolvedValue({ supabase: {}, user: { id: "v1" } });
  listAllTransactionsMock.mockReset().mockResolvedValue([TX]);
  listAllBookingsMock.mockReset().mockResolvedValue([BOOKING]);
  RevenueChartMock.mockClear();
  readVendorPlanMock.mockReset().mockResolvedValue("pro");
  listConfirmedBetweenMock.mockReset().mockResolvedValue([]);
  listRefundedCentsMock.mockReset().mockResolvedValue(new Map());
});

describe("ReportsPage", () => {
  it("renders one Reports heading with deep-linkable tabs", async () => {
    await renderPage();
    expect(
      screen.getByRole("heading", { level: 1, name: "Reports" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Overview" })).toHaveAttribute(
      "href",
      "/dashboard/reports",
    );
    expect(screen.getByRole("link", { name: "Earnings" })).toHaveAttribute(
      "href",
      "/dashboard/reports?tab=earnings",
    );
  });

  it("shows the revenue chart on the overview tab for a paid plan", async () => {
    await renderPage();
    expect(screen.getByTestId("revenue-chart")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Overview" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByRole("link", { name: "Earnings" })).not.toHaveAttribute(
      "aria-current",
    );
    expect(listConfirmedBetweenMock).not.toHaveBeenCalled();
  });

  it("shows a dashed empty state on the overview tab with no revenue", async () => {
    listAllTransactionsMock.mockResolvedValue([]);
    await renderPage();
    expect(
      screen.getByRole("heading", { name: "No revenue yet" }),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("revenue-chart")).not.toBeInTheDocument();
  });

  it("renders the requested year's earnings on the earnings tab", async () => {
    await renderPage({ tab: "earnings", year: "2026" });
    expect(screen.getByRole("link", { name: "Earnings" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByText("2026")).toBeInTheDocument();
    expect(screen.getByText("Jane Tan")).toBeInTheDocument();
    expect(screen.getByText("2026-12-25")).toBeInTheDocument();
    expect(screen.getAllByText("S$1,000.00").length).toBeGreaterThan(0);
  });

  it("labels the year arrows and links them to the neighbouring years", async () => {
    await renderPage({ tab: "earnings", year: "2026" });
    expect(screen.getByRole("link", { name: "Previous year" })).toHaveAttribute(
      "href",
      "/dashboard/reports?tab=earnings&year=2025",
    );
    expect(screen.getByRole("link", { name: "Next year" })).toHaveAttribute(
      "href",
      "/dashboard/reports?tab=earnings&year=2027",
    );
    const arrow = screen.getByRole("link", { name: "Previous year" });
    expect(arrow).toHaveClass(
      "focus-visible:ring-2",
      "focus-visible:ring-ring",
    );
    expect(arrow.className).not.toMatch(/ring-\[3px\]|ring-ring\/50/);
  });

  it("defaults the earnings year to the current year", async () => {
    await renderPage({ tab: "earnings" });
    expect(
      screen.getByText(String(new Date().getUTCFullYear())),
    ).toBeInTheDocument();
  });

  it("shows a dashed empty state for a year with no earnings", async () => {
    listAllBookingsMock.mockResolvedValue([]);
    await renderPage({ tab: "earnings", year: "2020" });
    expect(
      screen.getByRole("heading", { name: "No earnings in 2020" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Customer")).not.toBeInTheDocument();
  });

  it("falls back to Overview for an unknown tab", async () => {
    await renderPage({ tab: "nope" });
    expect(screen.getByTestId("revenue-chart")).toBeInTheDocument();
  });

  it("shows net earnings with the revenue and refunds behind them", async () => {
    listRefundedCentsMock.mockResolvedValue(new Map([["tx1", 25000]]));
    await renderPage({ tab: "earnings", year: "2026" });
    expect(screen.getByText("Before refunds")).toBeInTheDocument();
    expect(screen.getByText("Refunded")).toBeInTheDocument();
    expect(screen.getByText("S$1,000.00")).toBeInTheDocument();
    expect(screen.getByText("S$250.00")).toBeInTheDocument();
    // Headline, December and the booking line.
    expect(screen.getAllByText("S$750.00").length).toBeGreaterThanOrEqual(3);
  });

  it("shows no refund figures for a year without refunds", async () => {
    await renderPage({ tab: "earnings", year: "2026" });
    expect(screen.queryByText("Before refunds")).not.toBeInTheDocument();
    expect(screen.queryByText("Refunded")).not.toBeInTheDocument();
  });

  it("keeps a fully refunded booking listed at zero", async () => {
    listRefundedCentsMock.mockResolvedValue(new Map([["tx1", 100000]]));
    await renderPage({ tab: "earnings", year: "2026" });
    expect(screen.getByText("Jane Tan")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: /No earnings/ })).toBeNull();
  });

  it("charts revenue net of refunds", async () => {
    listRefundedCentsMock.mockResolvedValue(new Map([["tx1", 25000]]));
    await renderPage();
    expect(RevenueChartMock).toHaveBeenCalledWith(
      { data: [{ date: "2026-06-01", cents: 75000, count: 1 }] },
      undefined,
    );
  });

  it.each([
    ["pro", { tab: "overview" }],
    ["pro", { tab: "earnings" }],
    ["free", { tab: "overview" }],
  ])(
    "fails instead of showing gross when refunds cannot be read (%s, %o)",
    async (plan, params) => {
      readVendorPlanMock.mockResolvedValue(plan);
      listRefundedCentsMock.mockRejectedValue(new Error("offline"));
      await expect(renderPage(params)).rejects.toThrow("offline");
    },
  );

  describe("on the Free plan", () => {
    beforeEach(() => {
      readVendorPlanMock.mockResolvedValue("free");
      listConfirmedBetweenMock.mockResolvedValue([
        { ...TX, created_at: new Date().toISOString(), amount_cents: 2500 },
      ]);
    });

    it("shows only today and yesterday totals with a lock for the rest", async () => {
      await renderPage();
      expect(screen.getByText("Today")).toBeInTheDocument();
      expect(screen.getByText("Yesterday")).toBeInTheDocument();
      expect(screen.getByText("S$25.00")).toBeInTheDocument();
      expect(screen.getByText("1 payment")).toBeInTheDocument();
      expect(screen.getByText("0 payments")).toBeInTheDocument();
      expect(
        screen.getByRole("link", {
          name: "See weekly and monthly revenue and your best days. Included with Pro.",
        }),
      ).toHaveAttribute("href", "/dashboard/plan");
      expect(screen.queryByTestId("revenue-chart")).not.toBeInTheDocument();
    });

    it("shows today's total net of refunds", async () => {
      listRefundedCentsMock.mockResolvedValue(new Map([["tx1", 500]]));
      await renderPage();
      expect(screen.getByText("S$20.00")).toBeInTheDocument();
      expect(screen.getByText("1 payment")).toBeInTheDocument();
    });

    it("loads only the today-yesterday window, never the full history", async () => {
      await renderPage();
      const [vendor, start, end] = listConfirmedBetweenMock.mock.calls[0];
      expect(vendor).toBe("v1");
      expect(Date.parse(end) - Date.parse(start)).toBe(2 * 86_400_000);
      expect(listAllTransactionsMock).not.toHaveBeenCalled();
    });

    it("locks the earnings tab and ships no export dataset or CSV button", async () => {
      await renderPage({ tab: "earnings", year: "2026" });
      expect(
        screen.getByRole("link", {
          name: "Best days and hours, plus CSV export for your accountant. Included with Pro.",
        }),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: "Download CSV" }),
      ).not.toBeInTheDocument();
      expect(screen.queryByText("Jane Tan")).not.toBeInTheDocument();
      expect(listAllTransactionsMock).not.toHaveBeenCalled();
      expect(listAllBookingsMock).not.toHaveBeenCalled();
    });

    it("treats an unreadable plan as Free", async () => {
      readVendorPlanMock.mockResolvedValue(null);
      await renderPage();
      expect(listAllTransactionsMock).not.toHaveBeenCalled();
      expect(screen.getByText("Today")).toBeInTheDocument();
    });
  });

  it("offers the CSV download on the earnings tab for a paid plan", async () => {
    await renderPage({ tab: "earnings", year: "2026" });
    expect(
      screen.getByRole("button", { name: "Download CSV" }),
    ).toBeInTheDocument();
  });
});
