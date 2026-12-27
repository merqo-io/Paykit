// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

vi.mock("@/lib/admin", () => ({ requireAdmin: vi.fn(async () => ({})) }));
vi.mock("@/lib/admin-data", () => ({
  platformTotals: vi.fn(async () => ({
    vendors: 4,
    free_vendors: 2,
    pro_vendors: 2,
    transactions: 120,
    confirmed_transactions: 90,
    confirmed_volume_cents: 456700,
    confirmed_7d: 12,
    confirmed_prev_7d: 8,
    confirmed_volume_cents_30d: 250000,
    confirmed_volume_cents_prev_30d: 200000,
    refund_count_30d: 3,
    refund_volume_cents_30d: 9900,
  })),
  vendorTriage: vi.fn(async () => ({
    attention: [
      {
        id: "v9",
        title: "Kopi Cart",
        detail: "3 refunds in the last 30 days.",
        href: "/admin/vendors/v9",
        status: "attention",
      },
    ],
    counts: { attention: 1, stuck: 0, quiet: 6, new: 7, healthy: 8 },
    stallNamesFailed: false,
  })),
  securityStats: vi.fn(async () => ({
    failed_auth_24h: 5,
    rate_limited_kits_24h: 1,
  })),
  recentActivity: vi.fn(async () => [
    {
      id: "t1",
      vendor_id: "v1",
      vendor_href: "/admin/vendors/v1",
      email: "kopitiam@example.com",
      kit_slug: "qkit",
      amount_cents: 500,
      status: "confirmed",
      created_at: "2026-07-10T00:00:00Z",
    },
    {
      id: "t2",
      vendor_id: "v2",
      vendor_href: null,
      email: "bakery@example.com",
      kit_slug: "loopkit",
      amount_cents: 900,
      status: "pending",
      created_at: "2026-07-11T00:00:00Z",
    },
  ]),
}));

import AdminOverviewPage from "./(overview)/page";

describe("AdminOverviewPage", () => {
  it("renders platform totals and recent activity", async () => {
    render(await AdminOverviewPage());
    expect(
      screen.getByRole("heading", { level: 1, name: "Overview" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Received")).toBeInTheDocument();
    expect(screen.getByText("Awaiting payment")).toBeInTheDocument();
    expect(screen.getByText("4")).toBeInTheDocument();
    expect(screen.getByText("120")).toBeInTheDocument();
    expect(screen.getByText("kopitiam@example.com")).toBeInTheDocument();
    expect(screen.getByText("bakery@example.com")).toBeInTheDocument();
    expect(screen.getByText("qkit")).toBeInTheDocument();
  });

  it("puts each metric's value under its own label", async () => {
    render(await AdminOverviewPage());
    for (const [label, value] of [
      ["Vendors", "4"],
      ["Transactions", "120"],
      ["Confirmed, 7 days", "12"],
      ["Confirmed volume, 30 days", "S$2,500.00"],
      ["Refunds, 30 days", "3"],
    ]) {
      expect(screen.getByText(label).nextElementSibling).toHaveTextContent(
        new RegExp(`^${value.replace("$", "\\$")}$`),
      );
    }
  });

  it("names each metric's period and says the change in words", async () => {
    render(await AdminOverviewPage());
    expect(screen.getByText("All time")).toBeInTheDocument();
    expect(screen.getByText("Confirmed, 7 days")).toBeInTheDocument();
    expect(screen.getByText("Up 50% on the 7 days before")).toBeInTheDocument();
    expect(screen.getByText("Confirmed volume, 30 days")).toBeInTheDocument();
    expect(
      screen.getByText("Up 25% on the 30 days before"),
    ).toBeInTheDocument();
    expect(screen.getByText("Refunds, 30 days")).toBeInTheDocument();
    expect(screen.getByText("S$99.00 refunded")).toBeInTheDocument();
  });

  it("shows the plan split under Vendors and links to the list", async () => {
    render(await AdminOverviewPage());
    expect(screen.getByText("2 Free, 2 Pro")).toBeInTheDocument();
    expect(screen.queryByText("Free plan")).not.toBeInTheDocument();
    expect(screen.getByText("2 Free, 2 Pro").closest("a")).toHaveAttribute(
      "href",
      "/admin/vendors",
    );
  });

  it("lists who needs attention, why, with a link to the vendor", async () => {
    render(await AdminOverviewPage());
    expect(screen.getByRole("link", { name: "Kopi Cart" })).toHaveAttribute(
      "href",
      "/admin/vendors/v9",
    );
    expect(
      screen.getByText("3 refunds in the last 30 days."),
    ).toBeInTheDocument();
  });

  it("links each status count to the filtered vendor list", async () => {
    render(await AdminOverviewPage());
    for (const [name, status] of [
      ["Needs attention 1", "attention"],
      ["Stuck 0", "stuck"],
      ["Quiet 6", "quiet"],
      ["New 7", "new"],
      ["Healthy 8", "healthy"],
    ]) {
      expect(screen.getByRole("link", { name })).toHaveAttribute(
        "href",
        `/admin/vendors?status=${status}`,
      );
    }
  });

  it("shows the security counts for the last 24 hours", async () => {
    render(await AdminOverviewPage());
    expect(
      screen.getByRole("heading", { name: "Security, last 24 hours" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Failed sign-ins").parentElement).toHaveTextContent(
      "5",
    );
    expect(
      screen.getByText("Rate-limited kits").parentElement,
    ).toHaveTextContent("1");
  });

  it("says nothing needs attention when no vendor does", async () => {
    const { vendorTriage } = await import("@/lib/admin-data");
    vi.mocked(vendorTriage).mockResolvedValueOnce({
      attention: [],
      counts: { attention: 0, stuck: 0, quiet: 0, new: 0, healthy: 0 },
      stallNamesFailed: false,
    });
    render(await AdminOverviewPage());
    expect(screen.getByText("Nothing needs attention.")).toBeInTheDocument();
  });

  it("shows failed reads as errors, never as zero or as good news", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const data = await import("@/lib/admin-data");
    for (const load of [
      data.platformTotals,
      data.recentActivity,
      data.securityStats,
      data.vendorTriage,
    ]) {
      vi.mocked(load).mockRejectedValueOnce(new Error("down"));
    }
    render(await AdminOverviewPage());
    expect(
      screen.queryByText("Nothing needs attention."),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("No activity yet")).not.toBeInTheDocument();
    expect(
      screen.getByText("Could not load recent activity"),
    ).toBeInTheDocument();
    expect(screen.getAllByText("Unavailable")).toHaveLength(7);
    expect(screen.queryByText("0")).not.toBeInTheDocument();
    expect(screen.queryByText("All time")).not.toBeInTheDocument();
  });

  it("no longer renders a Pricing section", async () => {
    render(await AdminOverviewPage());
    expect(screen.queryByText(/pricing/i)).not.toBeInTheDocument();
  });

  it("falls back to Not set when a row has no email", async () => {
    const { recentActivity } = await import("@/lib/admin-data");
    vi.mocked(recentActivity).mockResolvedValueOnce([
      {
        id: "t3",
        vendor_id: "v3",
        vendor_href: null,
        email: null,
        kit_slug: "qkit",
        amount_cents: 100,
        status: "claimed",
        created_at: "2026-07-12T00:00:00Z",
      },
    ] as Awaited<ReturnType<typeof recentActivity>>);
    render(await AdminOverviewPage());
    expect(screen.getByText("Not set")).toBeInTheDocument();
    expect(screen.getByText("Marked paid")).toBeInTheDocument();
  });

  it("shows an empty state when there is no activity yet", async () => {
    const { recentActivity } = await import("@/lib/admin-data");
    vi.mocked(recentActivity).mockResolvedValueOnce([]);
    render(await AdminOverviewPage());
    expect(
      screen.getByRole("heading", { name: "No activity yet" }),
    ).toBeInTheDocument();
  });

  it("links each activity row to the vendor it concerns", async () => {
    render(await AdminOverviewPage());
    expect(
      screen.getByText("kopitiam@example.com").closest("a"),
    ).toHaveAttribute("href", "/admin/vendors/v1");
    expect(screen.getByText("bakery@example.com").closest("a")).toBeNull();
  });
});
