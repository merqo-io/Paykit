// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { BalanceDueIndicator, BookingStatusBadge } from "./booking-badges";
import type { BookingStatus } from "@/lib/types";

describe("BookingStatusBadge", () => {
  it.each<[BookingStatus, string]>([
    ["pending_deposit", "Awaiting deposit"],
    ["deposit_paid", "Deposit paid"],
    ["fully_paid", "Fully paid"],
    ["cancelled", "Cancelled"],
  ])("labels %s in sentence case", (status, label) => {
    render(<BookingStatusBadge status={status} />);
    expect(screen.getByText(label)).toBeInTheDocument();
  });
});

describe("BalanceDueIndicator tone", () => {
  it("shows an approaching balance in the warning tone", () => {
    const now = new Date("2026-06-01T00:00:00+08:00");
    render(
      <BalanceDueIndicator
        booking={{ status: "deposit_paid", balance_due_date: "2026-06-05" }}
        now={now}
      />,
    );
    const badge = document.querySelector("[data-slot=badge]");
    expect(badge?.className).toContain("text-warning");
    expect(badge?.className).not.toMatch(/amber/);
  });
});
