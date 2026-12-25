// @vitest-environment jsdom
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Booking, Transaction } from "@/lib/types";

const {
  getVendorSessionMock,
  getBookingMock,
  getTransactionMock,
  notFoundMock,
  readVendorPlanMock,
  getInquiryForBookingMock,
  payPathsMock,
} = vi.hoisted(() => ({
  payPathsMock: vi.fn(),
  getInquiryForBookingMock: vi.fn(),
  readVendorPlanMock: vi.fn(),
  getVendorSessionMock: vi.fn(),
  getBookingMock: vi.fn(),
  getTransactionMock: vi.fn(),
  notFoundMock: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
}));

vi.mock("@/lib/vendor-session", () => ({
  getVendorSession: getVendorSessionMock,
}));
vi.mock("@/lib/bookings", () => ({ getBooking: getBookingMock }));
vi.mock("@/lib/transactions", () => ({ getTransaction: getTransactionMock }));
vi.mock("next/navigation", () => ({ notFound: notFoundMock }));
vi.mock("@/lib/inquiry-inbox", () => ({
  getInquiryForBooking: getInquiryForBookingMock,
}));

vi.mock("@/lib/vendor-entitlement", () => ({
  readVendorPlan: readVendorPlanMock,
}));

vi.mock("@/lib/booking-pay-link", () => ({
  readBookingPayPaths: payPathsMock,
}));

import BookingDetailPage from "./page";
import { qrSvg } from "@merqo/ui";
import { buildPayNowPayload, payNowExpiryDate } from "@/lib/payments/paynow";

const BOOKING: Booking = {
  id: "b1",
  vendor_id: "v1",
  customer_name: "Jane Tan",
  customer_phone: "+6591234567",
  event_date: "2026-12-01",
  total_amount_cents: 100000,
  deposit_amount_cents: 30000,
  balance_amount_cents: 70000,
  balance_due_date: "2026-11-24",
  status: "deposit_paid",
  deposit_transaction_id: "tx-deposit",
  balance_transaction_id: null,
  created_at: "2026-08-20T00:00:00Z",
  updated_at: "2026-08-20T00:00:00Z",
  customer_details_removed_at: null,
};

const DEPOSIT_TX: Transaction = {
  id: "tx-deposit",
  vendor_id: "v1",
  kit_slug: "paykit",
  order_ref: "booking:b1:deposit",
  amount_cents: 30000,
  status: "confirmed",
  qr_payload: "0002...",
  checkout_kind: "qr",
  checkout_label: null,
  claimed_at: "2026-08-20T00:01:00Z",
  confirmed_at: "2026-08-20T00:02:00Z",
  created_at: "2026-08-20T00:00:00Z",
};
// The payment display shows only while a payment is still to be paid.
const UNPAID_TX: Transaction = {
  ...DEPOSIT_TX,
  status: "pending",
  claimed_at: null,
  confirmed_at: null,
};

beforeEach(() => {
  getVendorSessionMock.mockReset().mockResolvedValue({
    supabase: {
      rpc: async () => ({ data: [], error: null }),
      from: () => ({
        select: () => ({ in: async () => ({ data: [], error: null }) }),
      }),
    },
    user: { id: "v1" },
  });
  getBookingMock.mockReset();
  getTransactionMock.mockReset().mockResolvedValue(null);
  notFoundMock.mockClear();
  getInquiryForBookingMock.mockReset().mockResolvedValue(null);
  readVendorPlanMock.mockReset().mockResolvedValue("pro");
  payPathsMock.mockReset().mockResolvedValue({});
});

describe("BookingDetailPage", () => {
  it("shows the client's terms acceptance when it came from an inquiry", async () => {
    getBookingMock.mockResolvedValue(BOOKING);
    getInquiryForBookingMock.mockResolvedValue({
      terms_url: "https://example.com/terms.pdf",
      terms_version: "v2",
      terms_accepted_at: "2026-10-24T06:05:00Z",
    });
    render(await BookingDetailPage({ params: Promise.resolve({ id: "b1" }) }));
    expect(getInquiryForBookingMock).toHaveBeenCalledWith("v1", "b1");
    expect(screen.getByText("Booking terms")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "version v2" })).toHaveAttribute(
      "href",
      "https://example.com/terms.pdf",
    );
    expect(screen.getByText(/24 Oct 2026, 2:05/)).toBeInTheDocument();
  });

  it("shows no terms line for a booking made directly", async () => {
    getBookingMock.mockResolvedValue(BOOKING);
    render(await BookingDetailPage({ params: Promise.resolve({ id: "b1" }) }));
    expect(screen.queryByText("Booking terms")).toBeNull();
  });

  it("404s when the booking doesn't exist (or isn't this vendor's)", async () => {
    getBookingMock.mockResolvedValue(null);
    await expect(
      BookingDetailPage({ params: Promise.resolve({ id: "missing" }) }),
    ).rejects.toThrow("NEXT_NOT_FOUND");
    expect(notFoundMock).toHaveBeenCalled();
  });

  it("renders the booking's details and its deposit transaction", async () => {
    getBookingMock.mockResolvedValue(BOOKING);
    getTransactionMock.mockImplementation(
      async (_vendorId: string, id: string) =>
        id === "tx-deposit" ? UNPAID_TX : null,
    );
    const jsx = await BookingDetailPage({
      params: Promise.resolve({ id: "b1" }),
    });
    const { container } = render(jsx);

    expect(
      screen.getByRole("heading", { name: "Jane Tan" }),
    ).toBeInTheDocument();
    // The deposit's qr_payload is rendered server-side by @merqo/ui's qrSvg
    // and embedded as markup; the balance transaction has none yet, so
    // exactly one QR should be present.
    expect(container.querySelectorAll("svg[shape-rendering]")).toHaveLength(1);
    expect(screen.getByText("Deposit paid")).toBeInTheDocument();
    expect(screen.getByText("Awaiting payment")).toBeInTheDocument();
    expect(screen.getByText("Not yet created.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /print/i })).toBeInTheDocument();
    expect(screen.getByText("b1")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /copy booking id/i }),
    ).toBeInTheDocument();
  });

  it("copies the booking id by touch", async () => {
    getBookingMock.mockResolvedValue(BOOKING);
    getTransactionMock.mockResolvedValue(null);
    const { default: userEvent } = await import("@testing-library/user-event");
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText");
    const jsx = await BookingDetailPage({
      params: Promise.resolve({ id: "b1" }),
    });
    render(jsx);

    await user.pointer({
      keys: "[TouchA]",
      target: screen.getByRole("button", { name: /copy booking id/i }),
    });

    expect(writeText).toHaveBeenCalledWith("b1");
  });

  it("offers Create balance payment once the deposit exists and balance doesn't yet", async () => {
    getBookingMock.mockResolvedValue(BOOKING);
    const jsx = await BookingDetailPage({
      params: Promise.resolve({ id: "b1" }),
    });
    render(jsx);
    expect(
      screen.getByRole("button", { name: /create balance payment/i }),
    ).toBeInTheDocument();
  });

  it("hides Create balance payment once the balance checkout already exists", async () => {
    getBookingMock.mockResolvedValue({
      ...BOOKING,
      balance_transaction_id: "tx-balance",
    });
    const jsx = await BookingDetailPage({
      params: Promise.resolve({ id: "b1" }),
    });
    render(jsx);
    expect(
      screen.queryByRole("button", { name: /create balance payment/i }),
    ).not.toBeInTheDocument();
  });

  it("hides both actions once the booking is cancelled", async () => {
    getBookingMock.mockResolvedValue({ ...BOOKING, status: "cancelled" });
    const jsx = await BookingDetailPage({
      params: Promise.resolve({ id: "b1" }),
    });
    render(jsx);
    expect(
      screen.queryByRole("button", { name: /create balance payment/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Cancel booking" }),
    ).not.toBeInTheDocument();
  });

  it("keeps Print available even on a cancelled booking", async () => {
    getBookingMock.mockResolvedValue({ ...BOOKING, status: "cancelled" });
    const jsx = await BookingDetailPage({
      params: Promise.resolve({ id: "b1" }),
    });
    render(jsx);
    expect(screen.getByRole("button", { name: /print/i })).toBeInTheDocument();
  });
});

describe("immutable payment display", () => {
  it.each(["image", "link", null] as const)(
    "renders stored %s without encoding its URL as a QR",
    async (checkout_kind) => {
      getBookingMock.mockResolvedValue(BOOKING);
      getTransactionMock.mockResolvedValue({
        ...UNPAID_TX,
        checkout_kind,
        checkout_label: checkout_kind === "link" ? "Original provider" : null,
        qr_payload: "https://pay.example/original.png",
      });
      const { container } = render(
        await BookingDetailPage({ params: Promise.resolve({ id: "b1" }) }),
      );
      expect(container.querySelectorAll("svg[shape-rendering]")).toHaveLength(
        0,
      );
      if (checkout_kind === "image")
        expect(screen.getByAltText("Deposit payment QR code")).toHaveAttribute(
          "src",
          "https://pay.example/original.png",
        );
      else if (checkout_kind === "link")
        expect(
          screen.getByRole("link", { name: "Original provider" }),
        ).toHaveAttribute("href", "https://pay.example/original.png");
      else
        expect(
          screen.getByText(/Original payment display unavailable/),
        ).toBeInTheDocument();
    },
  );
});

describe("BookingDetailPage header and placeholders", () => {
  it("renders a PageHeader with the customer name and Not set for a missing phone", async () => {
    getBookingMock.mockResolvedValue({ ...BOOKING, customer_phone: null });
    render(await BookingDetailPage({ params: Promise.resolve({ id: "b1" }) }));
    expect(screen.queryByText("Booking", { selector: "p" })).toBeNull();
    expect(
      screen.getByRole("heading", { level: 1, name: "Jane Tan" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Not set")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "WhatsApp" })).toBeNull();
  });

  it("links the customer phone to tel and WhatsApp", async () => {
    getBookingMock.mockResolvedValue({
      ...BOOKING,
      customer_phone: "9123 4567",
    });
    render(await BookingDetailPage({ params: Promise.resolve({ id: "b1" }) }));
    expect(screen.getByRole("link", { name: "9123 4567" })).toHaveAttribute(
      "href",
      "tel:91234567",
    );
    expect(screen.getByRole("link", { name: "WhatsApp" })).toHaveAttribute(
      "href",
      "https://wa.me/6591234567",
    );
  });

  it("shows free vendors the Pro refund hint instead of a refund field", async () => {
    readVendorPlanMock.mockResolvedValue("free");
    getBookingMock.mockResolvedValue(BOOKING);
    getTransactionMock.mockResolvedValue(DEPOSIT_TX);
    const { default: userEvent } = await import("@testing-library/user-event");
    render(await BookingDetailPage({ params: Promise.resolve({ id: "b1" }) }));
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: "Cancel booking" }));
    expect(screen.getByText(/Refund tracking comes with Pro/)).toBeVisible();
    expect(screen.getByRole("link", { name: "See plans" })).toHaveAttribute(
      "href",
      "/dashboard/plan",
    );
    expect(screen.queryByLabelText(/refund amount/i)).toBeNull();
  });

  it("does not show the Pro hint when the plan read fails", async () => {
    readVendorPlanMock.mockResolvedValue(null);
    getBookingMock.mockResolvedValue(BOOKING);
    getTransactionMock.mockResolvedValue(DEPOSIT_TX);
    const { default: userEvent } = await import("@testing-library/user-event");
    render(await BookingDetailPage({ params: Promise.resolve({ id: "b1" }) }));
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: "Cancel booking" }));
    expect(screen.queryByText(/Refund tracking is on the Pro plan/)).toBeNull();
    expect(screen.getByLabelText(/refund amount/i)).toBeInTheDocument();
  });
});

describe("booking payments: accepting and cancellation", () => {
  async function show(
    status: Transaction["status"],
    bookingStatus: Booking["status"] = "deposit_paid",
    checkout: Partial<Transaction> = {},
  ) {
    getBookingMock.mockResolvedValue({ ...BOOKING, status: bookingStatus });
    getTransactionMock.mockResolvedValue({
      ...DEPOSIT_TX,
      status,
      ...checkout,
    });
    return render(
      await BookingDetailPage({ params: Promise.resolve({ id: "b1" }) }),
    );
  }
  const acceptLinks = () =>
    screen.queryAllByRole("link", { name: /mark as paid|review payment/i });

  it.each([
    ["pending", "deposit_paid", "Mark as paid: deposit"],
    ["claimed", "deposit_paid", "Review payment: deposit"],
    ["claimed", "cancelled", "Review payment: deposit"],
    ["pending", "cancelled", null],
    ["confirmed", "deposit_paid", null],
    ["confirmed", "cancelled", null],
  ] as const)(
    "%s payment on a %s booking links to the accept screen as expected",
    async (status, bookingStatus, name) => {
      await show(status, bookingStatus);
      if (!name) return expect(acceptLinks()).toHaveLength(0);
      const link = screen.getByRole("link", { name });
      expect(link).toHaveAttribute("href", "/dashboard/confirm/tx-deposit");
      expect(link).toHaveClass("print:hidden", "min-h-11");
    },
  );

  const DISPLAYS = [
    ["qr", "0002..."],
    ["image", "https://pay.example/qr.png"],
    ["link", "https://pay.example/checkout"],
  ] as const;

  it.each([
    ["pending", "deposit_paid", true],
    ["claimed", "deposit_paid", false],
    ["confirmed", "deposit_paid", false],
    ["pending", "cancelled", false],
    ["claimed", "cancelled", false],
    ["confirmed", "cancelled", false],
  ] as const)(
    "%s payment on a %s booking shows the payment display: %s",
    async (status, bookingStatus, shown) => {
      for (const [checkout_kind, qr_payload] of DISPLAYS) {
        const { container, unmount } = await show(status, bookingStatus, {
          checkout_kind,
          qr_payload,
        });
        const found = {
          qr: container.querySelector("svg[shape-rendering]"),
          image: screen.queryByRole("img", { name: /payment QR/ }),
          link: screen.queryByRole("link", { name: "Open payment link" }),
        };
        expect(Boolean(found[checkout_kind])).toBe(shown);
        expect(screen.getAllByText("S$300.00")[0]).toBeInTheDocument();
        unmount();
      }
    },
  );

  it.each([
    ["pending", /Do not collect this payment/],
    ["claimed", /The customer says they paid/],
  ] as const)(
    "tells the vendor what to do with a %s payment on a cancelled booking",
    async (status, message) => {
      await show(status, "cancelled");
      expect(screen.getAllByText(message)[0]).toBeInTheDocument();
    },
  );
});

describe("BookingDetailPage when refunds cannot be read", () => {
  it("says so and offers no refund amount", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    getVendorSessionMock.mockResolvedValue({
      supabase: {
        rpc: async () => ({ data: [], error: null }),
        from: () => ({
          select: () => ({
            in: async () => ({ data: null, error: { message: "down" } }),
          }),
        }),
      },
      user: { id: "v1" },
    });
    getBookingMock.mockResolvedValue(BOOKING);
    getTransactionMock.mockResolvedValue(DEPOSIT_TX);
    const user = userEvent.setup();
    render(await BookingDetailPage({ params: Promise.resolve({ id: "b1" }) }));
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Refunds could not load",
    );
    await user.click(screen.getByRole("button", { name: "Cancel booking" }));
    expect(screen.queryByLabelText(/refund amount/i)).toBeNull();
    expect(screen.queryByText(/already fully refunded/)).toBeNull();
    expect(screen.getByText(/a refund cannot be added here/)).toBeVisible();
  });
});

describe("BookingDetailPage refunds and cancelled payments", () => {
  const show = async (
    status: Booking["status"],
    tx: Transaction,
    refunded: number,
  ) => {
    getVendorSessionMock.mockResolvedValue({
      supabase: {
        rpc: async () => ({ data: [], error: null }),
        from: () => ({
          select: () => ({
            in: async () => ({
              data: [
                {
                  transaction_id: "tx-deposit",
                  refunded_amount_cents: refunded,
                },
              ],
              error: null,
            }),
          }),
        }),
      },
      user: { id: "v1" },
    });
    getBookingMock.mockResolvedValue({ ...BOOKING, status });
    getTransactionMock.mockResolvedValue(tx);
    render(await BookingDetailPage({ params: Promise.resolve({ id: "b1" }) }));
  };

  it.each([
    ["deposit_paid", 10000, "Partly refunded S$100.00"],
    ["cancelled", 30000, "Refunded S$300.00"],
  ] as const)(
    "shows the refunded amount on a %s booking",
    async (status, cents, text) => {
      await show(status, DEPOSIT_TX, cents);
      expect(screen.getByText(text)).toBeInTheDocument();
    },
  );

  it("labels an unpaid payment of a cancelled booking as cancelled", async () => {
    await show("cancelled", UNPAID_TX, 0);
    expect(screen.getByText("Booking cancelled")).toBeInTheDocument();
    expect(screen.queryByText("Awaiting payment")).toBeNull();
  });
});

describe("BookingDetailPage payment link", () => {
  const show = async () =>
    render(await BookingDetailPage({ params: Promise.resolve({ id: "b1" }) }));
  const linkButton = () =>
    screen.queryByRole("button", { name: /payment link: deposit/ });

  it("offers the link for an unpaid payment of a live booking", async () => {
    getBookingMock.mockResolvedValue(BOOKING);
    getTransactionMock.mockResolvedValue(UNPAID_TX);
    payPathsMock.mockResolvedValue({ "tx-deposit": "/pay/tx-deposit?k=abc" });
    await show();
    expect(payPathsMock).toHaveBeenCalledWith(expect.anything(), "v1", [
      "tx-deposit",
    ]);
    expect(linkButton()).toHaveAccessibleName("Copy payment link: deposit");
  });

  it("offers to create one for a payment that has none", async () => {
    getBookingMock.mockResolvedValue(BOOKING);
    getTransactionMock.mockResolvedValue(UNPAID_TX);
    payPathsMock.mockResolvedValue({ "tx-deposit": null });
    await show();
    expect(linkButton()).toHaveAccessibleName("Create payment link: deposit");
  });

  it.each([
    ["claimed", "deposit_paid", "claimed"],
    ["confirmed", "deposit_paid", "confirmed"],
    ["pending on a cancelled booking", "cancelled", "pending"],
  ] as const)("offers none for a payment %s", async (_name, status, tx) => {
    getBookingMock.mockResolvedValue({ ...BOOKING, status });
    getTransactionMock.mockResolvedValue({ ...UNPAID_TX, status: tx });
    await show();
    expect(payPathsMock).toHaveBeenCalledWith(expect.anything(), "v1", []);
    expect(linkButton()).toBeNull();
  });
});

describe("BookingDetailPage QR expiry", () => {
  const args = {
    uen: "201912345A",
    payeeName: "Kopi Cart",
    amountCents: 30000,
    reference: "ref",
  };
  const svgOf = async (payload: string) => {
    const holder = document.createElement("div");
    holder.innerHTML = await qrSvg(payload);
    return holder.innerHTML;
  };

  it("draws a booking payment's QR with a current expiry", async () => {
    getBookingMock.mockResolvedValue(BOOKING);
    getTransactionMock.mockResolvedValue({
      ...UNPAID_TX,
      order_ref: "booking:33333333-3333-4333-8333-333333333333:deposit",
      qr_payload: buildPayNowPayload({ ...args, expiry: "20200101" }),
    });
    const { container } = render(
      await BookingDetailPage({ params: Promise.resolve({ id: "b1" }) }),
    );
    const current = buildPayNowPayload({
      ...args,
      expiry: payNowExpiryDate(new Date()),
    });
    expect(container.innerHTML).toContain(await svgOf(current));
  });
});

describe("BookingDetailPage customer details removal", () => {
  async function show(check: {
    claimed: boolean;
    unrefunded: boolean;
    refund_reason: boolean;
  }) {
    const rpc = vi.fn(async () => ({ data: [check], error: null }));
    getVendorSessionMock.mockResolvedValue({
      supabase: { rpc },
      user: { id: "v1" },
    });
    getBookingMock.mockResolvedValue({ ...BOOKING, status: "cancelled" });
    render(await BookingDetailPage({ params: Promise.resolve({ id: "b1" }) }));
    expect(rpc).toHaveBeenCalledWith("booking_removal_check", {
      p_booking_id: "b1",
    });
  }
  const remove = () =>
    screen.queryByRole("button", { name: "Remove customer details" });

  it("renders the section and passes on what the check found", async () => {
    await show({ claimed: false, unrefunded: false, refund_reason: true });
    await userEvent.setup().click(remove()!);
    expect(screen.getByText(/Refund reasons you typed stay/)).toBeVisible();
    // Shown when the check is missing, so its absence proves it arrived.
    expect(screen.queryByText(/Refund first/)).toBeNull();
  });

  it("offers no removal while a payment is claimed", async () => {
    await show({ claimed: true, unrefunded: false, refund_reason: false });
    expect(remove()).toBeNull();
  });
});
