// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { BookingTable } from "./booking-table";
import type { Booking } from "@/lib/types";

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
  status: "pending_deposit",
  deposit_transaction_id: "tx-deposit",
  balance_transaction_id: null,
  created_at: "2026-08-20T00:00:00Z",
  updated_at: "2026-08-20T00:00:00Z",
  customer_details_removed_at: null,
};

describe("BookingTable", () => {
  it("renders one row per booking with customer, total, and a link to the detail page", () => {
    render(<BookingTable bookings={[BOOKING]} />);
    const link = screen.getByRole("link", { name: "Jane Tan" });
    expect(link).toHaveAttribute("href", "/dashboard/bookings/b1");
    expect(
      within(screen.getByRole("table")).getByText("S$1,000.00"),
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole("table")).getByText("Awaiting deposit"),
    ).toBeInTheDocument();
  });

  it("shows an empty state with no bookings", () => {
    render(<BookingTable bookings={[]} />);
    expect(screen.getByText(/no bookings yet/i)).toBeInTheDocument();
  });

  it("shows a balance-due badge for a deposit_paid booking due soon", () => {
    // Computed relative to "now" (BookingTable doesn't thread a fixed `now`
    // through) so this stays true regardless of when the suite runs.
    const dueSoon = new Date();
    dueSoon.setUTCDate(dueSoon.getUTCDate() + 5);
    render(
      <BookingTable
        bookings={[
          {
            ...BOOKING,
            status: "deposit_paid",
            balance_due_date: dueSoon.toISOString().slice(0, 10),
          },
        ]}
      />,
    );
    const row = screen.getByRole("row", { name: /jane tan/i });
    expect(within(row).getByText(/balance due in/i)).toBeInTheDocument();
  });

  describe("phone list", () => {
    it("shows name, status, date and total, then expands to the detail link", () => {
      render(<BookingTable bookings={[BOOKING]} />);
      const list = within(screen.getByRole("list", { name: "Bookings" }));
      expect(list.getByText("Jane Tan")).toBeInTheDocument();
      expect(list.getByText("Awaiting deposit")).toBeInTheDocument();
      expect(list.getByText("S$1,000.00")).toBeInTheDocument();
      expect(
        list.queryByRole("link", { name: /view booking/i }),
      ).not.toBeInTheDocument();
      const toggle = list.getByRole("button", { name: "Jane Tan" });
      fireEvent.click(toggle);
      expect(toggle).toHaveAttribute("aria-expanded", "true");
      expect(list.getByRole("link", { name: /view booking/i })).toHaveAttribute(
        "href",
        "/dashboard/bookings/b1",
      );
    });
  });
});
