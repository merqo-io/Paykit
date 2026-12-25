// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Booking } from "@/lib/types";

const { actionMock } = vi.hoisted(() => ({ actionMock: vi.fn() }));

vi.mock("../privacy-actions", () => ({
  removeCustomerDetailsAction: actionMock,
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { toast } from "sonner";
import { CustomerDetailsRemoval } from "./customer-details-removal";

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
  status: "cancelled",
  deposit_transaction_id: null,
  balance_transaction_id: null,
  created_at: "2026-08-20T00:00:00Z",
  updated_at: "2026-08-20T00:00:00Z",
  customer_details_removed_at: null,
};
const CLEAR = { claimed: false, unrefunded: false, refund_reason: false };
const BUTTON = { name: "Remove customer details" };

beforeEach(() => {
  actionMock.mockReset().mockResolvedValue({ status: "ok" });
  vi.mocked(toast.success).mockReset();
});

async function open(check: typeof CLEAR | null) {
  const user = userEvent.setup();
  render(<CustomerDetailsRemoval booking={BOOKING} check={check} />);
  await user.click(screen.getByRole("button", BUTTON));
  return user;
}

describe("CustomerDetailsRemoval", () => {
  it("says what goes and what stays, then removes", async () => {
    const user = await open(CLEAR);
    expect(screen.getByText(/can.t be undone/i)).toBeInTheDocument();
    expect(screen.getByText(/payment screenshots/i)).toBeInTheDocument();
    expect(screen.getByText(/kept for tax records/i)).toBeInTheDocument();
    expect(screen.queryByText(/refund first/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/refund reasons/i)).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Remove details" }));
    expect(actionMock).toHaveBeenCalledWith("b1");
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
  });

  it("warns about money still to refund and typed refund reasons", async () => {
    await open({ claimed: false, unrefunded: true, refund_reason: true });
    expect(screen.getByText(/refund first/i)).toBeInTheDocument();
    expect(screen.getByText(/refund reasons/i)).toBeInTheDocument();
  });

  it("warns to refund first when the payments could not be read", async () => {
    await open(null);
    expect(screen.getByText(/refund first/i)).toBeInTheDocument();
  });

  it("keeps the dialog open with the refusal", async () => {
    actionMock.mockResolvedValue({ status: "error", message: "Refused." });
    const user = await open(CLEAR);
    await user.click(screen.getByRole("button", { name: "Remove details" }));
    expect(await screen.findByText("Refused.")).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it.each([
    ["an active booking", { status: "deposit_paid" as const }, CLEAR],
    ["a claimed payment", {}, { ...CLEAR, claimed: true }],
  ])("offers nothing for %s", (_, change, check) => {
    render(
      <CustomerDetailsRemoval
        booking={{ ...BOOKING, ...change }}
        check={check}
      />,
    );
    expect(screen.queryByRole("button", BUTTON)).not.toBeInTheDocument();
  });

  it("shows when the details were removed instead of the button", () => {
    render(
      <CustomerDetailsRemoval
        booking={{
          ...BOOKING,
          customer_details_removed_at: "2026-09-01T02:00:00Z",
        }}
        check={null}
      />,
    );
    expect(screen.getByText(/customer details removed on/i)).toHaveTextContent(
      "1 Sep 2026",
    );
    expect(screen.queryByRole("button", BUTTON)).not.toBeInTheDocument();
  });
});
