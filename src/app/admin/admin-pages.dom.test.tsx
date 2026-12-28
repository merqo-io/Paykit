// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

import { fakeClient, fakeDb, resetFakeDb } from "../../../test/fake-admin-db";

const db = fakeDb();
vi.mock("@/lib/supabase/server", () => ({
  createServiceClient: vi.fn(async () => fakeClient(db)),
}));
vi.mock("@/lib/admin", () => ({ requireAdmin: vi.fn(async () => ({})) }));
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  notFound: () => {
    throw Object.assign(new Error("NOT_FOUND"), {
      digest: "NEXT_HTTP_ERROR_FALLBACK;404",
    });
  },
}));

import AdminActivityPage from "./activity/page";
import AdminVendorsPage from "./vendors/(list)/page";
import AdminVendorPage from "./vendors/[id]/page";

const V1 = "11111111-1111-4111-8111-111111111111";
const V2 = "22222222-2222-4222-8222-222222222222";
const BOOKING = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

const daysAgo = (n: number) =>
  new Date(Date.now() - n * 86_400_000).toISOString();

type Params = Record<string, string>;
const vendors = async (params: Params = {}) =>
  render(await AdminVendorsPage({ searchParams: Promise.resolve(params) }));
const vendor = async (id: string) =>
  render(await AdminVendorPage({ params: Promise.resolve({ id }) }));
const activity = async (params: Params = {}) =>
  render(await AdminActivityPage({ searchParams: Promise.resolve(params) }));

const hrefs = () =>
  screen.queryAllByRole("link").map((a) => a.getAttribute("href"));

beforeEach(() => {
  vi.restoreAllMocks();
  resetFakeDb(db);
  db.users = [
    { id: V1, email: "kopi@example.com" },
    { id: V2, email: "bakery@example.com" },
  ];
  db.tables = {
    vendor_payment_config: [
      {
        vendor_id: V1,
        kind: "paynow",
        payee_name: "Tan Kopi",
        label: null,
        uen: "53312345A",
        mobile: "+6591234567",
        created_at: daysAgo(30),
      },
      {
        vendor_id: V2,
        kind: "pointer",
        payee_name: null,
        label: "Pay with PayLah",
        created_at: daysAgo(1),
      },
    ],
    vendor_profile: [{ vendor_id: V1, stall_name: "Kopitiam Cart" }],
    transactions: [
      {
        id: "t1",
        vendor_id: V1,
        kit_slug: "qkit",
        amount_cents: 1250,
        status: "confirmed",
        created_at: daysAgo(1),
        confirmed_at: daysAgo(1),
        customer_name: "Ali Customer",
        proof_url: "https://example.com/proof.png",
      },
    ],
    refunds: [],
    admin_audit: [
      {
        id: "a1",
        admin_id: V1,
        action: "cancel_booking",
        target_id: BOOKING,
        detail: { reason: "Ali Customer 98765432", refund_recorded: false },
        created_at: "2026-08-20T00:00:00Z",
      },
    ],
  };
});

describe("vendor list", () => {
  it("lists vendors with status, plan, payee and a link to each vendor page", async () => {
    await vendors();
    expect(
      screen.getByRole("heading", { level: 1, name: "Vendors" }),
    ).toBeInTheDocument();
    expect(screen.getByText("kopi@example.com")).toBeInTheDocument();
    expect(screen.getByText("Tan Kopi")).toBeInTheDocument();
    expect(screen.getByText("Pay with PayLah")).toBeInTheDocument();
    expect(screen.getByText("Healthy", { selector: "span" })).toBeVisible();
    expect(hrefs()).toContain(`/admin/vendors/${V1}`);
  });

  it("shows why a vendor may need a look", async () => {
    await vendors();
    for (const name of [
      "Confirmed, 30 days",
      "Refunds, 30 days",
      "Last confirmed payment",
    ]) {
      expect(screen.getByRole("columnheader", { name })).toBeInTheDocument();
    }
    expect(screen.getByText("None yet")).toBeInTheDocument();
  });

  it("searches, and keeps the term in the box", async () => {
    await vendors({ q: "KOPI" });
    expect(screen.getByRole("searchbox")).toHaveValue("KOPI");
    expect(screen.queryByText("bakery@example.com")).not.toBeInTheDocument();
  });

  it("offers a status filter and applies it", async () => {
    await vendors({ status: "new" });
    expect(screen.queryByText("kopi@example.com")).not.toBeInTheDocument();
    expect(screen.getByText("bakery@example.com")).toBeInTheDocument();
    expect(hrefs()).toContain("/admin/vendors?status=quiet");
  });

  it("keeps the search in page links", async () => {
    db.tables.vendor_payment_config = Array.from({ length: 30 }, (_, i) => ({
      vendor_id: `shop-${i}`,
      kind: "paynow",
      payee_name: null,
      label: null,
      created_at: daysAgo(30),
    }));
    await vendors({ q: "shop" });
    expect(hrefs()).toContain("/admin/vendors?q=shop&page=2");
  });

  it("offers the last page when the page is past the end", async () => {
    await vendors({ page: "9" });
    expect(
      screen.getByRole("link", { name: "Go to the last page" }),
    ).toBeInTheDocument();
  });

  it("shows a failed read as an error, not as no vendors", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    db.errors.transactions = { message: "db down" };
    await vendors({ q: "a" });
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Could not load vendors.",
    );
    expect(console.error).toHaveBeenCalled();
  });
});

describe("vendor page", () => {
  it("shows the facts, payments and activity", async () => {
    await vendor(V1);
    expect(
      screen.getByRole("heading", { level: 1, name: "Kopitiam Cart" }),
    ).toBeInTheDocument();
    expect(screen.getAllByText("kopi@example.com")[0]).toBeVisible();
    expect(screen.getByText("PayNow, Tan Kopi")).toBeInTheDocument();
    expect(screen.getByText("1 in total, 1 in the last 30 days")).toBeVisible();
    expect(screen.getByText("S$12.50")).toBeInTheDocument();
    expect(screen.getByText("Received")).toBeInTheDocument();
    expect(screen.getByText("Cancelled booking")).toBeInTheDocument();
    expect(hrefs()).toContain(`/admin/activity?vendor=${V1}`);
  });

  it("shows no customer, proof or account-number data", async () => {
    const { container } = await vendor(V1);
    expect(container.innerHTML).not.toMatch(
      /Ali Customer|98765432|91234567|53312345A|proof/i,
    );
  });

  it("offers no staff action", async () => {
    await vendor(V1);
    expect(screen.queryAllByRole("button")).toEqual([]);
  });

  it.each(["33333333-3333-4333-8333-333333333333", "not-a-uuid"])(
    "is a 404 for the vendor %s",
    async (id) => {
      await expect(vendor(id)).rejects.toThrow("NOT_FOUND");
    },
  );

  it("shows a failed read as an error, not as a missing vendor", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    db.errors.admin_audit = { message: "db down" };
    await vendor(V1);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Could not load this vendor.",
    );
  });
});

describe("activity", () => {
  it("shows readable actions, and no vendor link for a booking row", async () => {
    await activity();
    expect(screen.getAllByText("Cancelled booking").length).toBeGreaterThan(0);
    expect(screen.getByText("kopi@example.com")).toBeInTheDocument();
    expect(
      screen.getByText(`Booking ${BOOKING}, Refund recorded: no`),
    ).toBeInTheDocument();
    expect(hrefs().filter((h) => h?.startsWith("/admin/vendors"))).toEqual([]);
    expect(screen.queryByText(/Ali Customer/)).not.toBeInTheDocument();
  });

  it("narrows to one vendor and offers the way back", async () => {
    await activity({ vendor: V2 });
    expect(screen.queryByText("kopi@example.com")).not.toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Show all vendors" }),
    ).toHaveAttribute("href", "/admin/activity");
  });

  it("gives an empty log for a malformed vendor", async () => {
    await activity({ vendor: "x,id.not.is.null" });
    expect(screen.queryByText("kopi@example.com")).not.toBeInTheDocument();
  });

  it("offers every old action as a filter", async () => {
    await activity();
    const options = screen.getAllByRole("option").map((o) => o.textContent);
    expect(options).toEqual(
      expect.arrayContaining([
        "Set vendor plan",
        "Provisioned vendor",
        "Set pricing",
        "Recorded refund",
        "Created booking",
        "Created balance payment",
        "Cancelled booking",
        "Rescheduled booking",
      ]),
    );
  });

  it("shows a failed read as an error, not as an empty log", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    db.errors.admin_audit = { message: "db down" };
    await activity();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Could not load activity.",
    );
  });
});

describe("when stall names cannot be read", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    db.errors.vendor_profile = { message: "no merqo schema" };
  });

  const notice = /Stall names could not be loaded\./;

  it.each([
    ["vendor list", () => vendors()],
    ["vendor page", () => vendor(V1)],
    ["activity", () => activity({ vendor: V1 })],
  ])("keeps the %s, with a notice", async (_page, show) => {
    await show();
    expect(screen.getByText(notice)).toBeInTheDocument();
    expect(screen.getAllByText(/Tan Kopi/).length).toBeGreaterThan(0);
    expect(screen.queryByText("No stall name")).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
