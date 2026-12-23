// @vitest-environment jsdom
import { formatMoney } from "@merqo/ui";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const { cancelBookingActionMock } = vi.hoisted(() => ({
  cancelBookingActionMock: vi.fn(),
}));

vi.mock("../actions", () => ({ cancelBookingAction: cancelBookingActionMock }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { toast } from "sonner";
import { CancelBookingDialog } from "./cancel-booking-dialog";
import type { Transaction } from "@/lib/types";

const CONFIRMED_DEPOSIT: Transaction = {
  id: "tx-deposit",
  vendor_id: "v1",
  kit_slug: "paykit",
  order_ref: "booking:b1:deposit",
  amount_cents: 30000,
  status: "confirmed",
  qr_payload: "0002...",
  claimed_at: "2026-08-20T00:01:00Z",
  confirmed_at: "2026-08-20T00:02:00Z",
  created_at: "2026-08-20T00:00:00Z",
};

beforeEach(() => {
  cancelBookingActionMock.mockReset();
  vi.mocked(toast.success).mockReset();
});

describe("CancelBookingDialog", () => {
  it("opens, submits the typed reason, toasts, and closes on success", async () => {
    cancelBookingActionMock.mockResolvedValue({ status: "ok" });
    const user = userEvent.setup();
    render(<CancelBookingDialog bookingId="b1" />);

    await user.click(screen.getByRole("button", { name: "Cancel booking" }));
    await user.type(screen.getByLabelText(/reason/i), "Customer rescheduled");
    await user.click(
      screen.getByRole("button", { name: /confirm cancellation/i }),
    );

    await waitFor(() =>
      expect(cancelBookingActionMock).toHaveBeenCalledWith(
        "b1",
        "Customer rescheduled",
      ),
    );
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    await waitFor(() =>
      expect(
        screen.queryByRole("heading", { name: /cancel this booking/i }),
      ).not.toBeInTheDocument(),
    );
  });

  it("keeps the dialog open and shows the error on failure", async () => {
    cancelBookingActionMock.mockResolvedValue({
      status: "error",
      message: "Could not cancel the booking. Try again.",
    });
    const user = userEvent.setup();
    render(<CancelBookingDialog bookingId="b1" />);

    await user.click(screen.getByRole("button", { name: "Cancel booking" }));
    await user.click(
      screen.getByRole("button", { name: /confirm cancellation/i }),
    );

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Could not cancel the booking. Try again.",
      ),
    );
    expect(
      screen.getByRole("heading", { name: /cancel this booking/i }),
    ).toBeInTheDocument();
  });

  it("hides the refund field when no single transaction is unambiguously refundable", async () => {
    const user = userEvent.setup();
    render(<CancelBookingDialog bookingId="b1" />);
    await user.click(screen.getByRole("button", { name: "Cancel booking" }));
    expect(screen.queryByLabelText(/refund amount/i)).not.toBeInTheDocument();
  });

  it("shows a refund field for the one confirmed transaction and passes it through on submit", async () => {
    cancelBookingActionMock.mockResolvedValue({ status: "ok" });
    const user = userEvent.setup();
    render(
      <CancelBookingDialog bookingId="b1" depositTx={CONFIRMED_DEPOSIT} />,
    );

    await user.click(screen.getByRole("button", { name: "Cancel booking" }));
    await user.type(screen.getByLabelText(/refund amount/i), "150.00");
    await user.click(
      screen.getByRole("button", { name: /confirm cancellation/i }),
    );

    await waitFor(() =>
      expect(cancelBookingActionMock).toHaveBeenCalledWith("b1", "", {
        transactionId: "tx-deposit",
        amountCents: 15000,
      }),
    );
  });
});

describe("CancelBookingDialog refund field", () => {
  it("labels the amount with an S$ prefix and a decimal keyboard", async () => {
    const user = userEvent.setup();
    render(
      <CancelBookingDialog bookingId="b1" depositTx={CONFIRMED_DEPOSIT} />,
    );
    await user.click(screen.getByRole("button", { name: "Cancel booking" }));
    const input = screen.getByLabelText("Refund amount (optional)");
    expect(input).toHaveAttribute("inputmode", "decimal");
    expect(screen.getByText("S$")).toBeInTheDocument();
  });

  it("does not cancel when Enter is pressed in the refund field", async () => {
    const user = userEvent.setup();
    render(
      <CancelBookingDialog bookingId="b1" depositTx={CONFIRMED_DEPOSIT} />,
    );
    await user.click(screen.getByRole("button", { name: "Cancel booking" }));
    await user.type(
      screen.getByLabelText("Refund amount (optional)"),
      "12{Enter}",
    );
    expect(cancelBookingActionMock).not.toHaveBeenCalled();
    expect(
      screen.getByRole("button", { name: /confirm cancellation/i }),
    ).toBeEnabled();
  });

  it("rejects a non-positive refund inline without calling the action", async () => {
    const user = userEvent.setup();
    render(
      <CancelBookingDialog bookingId="b1" depositTx={CONFIRMED_DEPOSIT} />,
    );
    await user.click(screen.getByRole("button", { name: "Cancel booking" }));
    const input = screen.getByLabelText("Refund amount (optional)");
    await user.type(input, "0");
    await user.click(
      screen.getByRole("button", { name: /confirm cancellation/i }),
    );
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription(
      /Enter an amount greater than 0\./,
    );
    expect(cancelBookingActionMock).not.toHaveBeenCalled();
  });

  it("explains refund tracking is Pro for free vendors and sends no refund", async () => {
    cancelBookingActionMock.mockResolvedValue({ status: "ok" });
    const user = userEvent.setup();
    render(
      <CancelBookingDialog
        bookingId="b1"
        depositTx={CONFIRMED_DEPOSIT}
        isPro={false}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Cancel booking" }));
    expect(screen.queryByLabelText(/refund amount/i)).toBeNull();
    expect(screen.getByText(/Refund tracking comes with Pro/)).toBeVisible();
    await user.click(
      screen.getByRole("button", { name: /confirm cancellation/i }),
    );
    await waitFor(() =>
      expect(cancelBookingActionMock).toHaveBeenCalledWith("b1", ""),
    );
  });

  it("disables the confirm and shows Cancelling while pending, by touch", async () => {
    let resolve: (v: { status: "ok" }) => void = () => {};
    cancelBookingActionMock.mockReturnValue(
      new Promise((r) => {
        resolve = r;
      }),
    );
    const user = userEvent.setup();
    render(<CancelBookingDialog bookingId="b1" />);
    await user.pointer({
      keys: "[TouchA]",
      target: screen.getByRole("button", { name: "Cancel booking" }),
    });
    await user.pointer({
      keys: "[TouchA]",
      target: await screen.findByRole("button", {
        name: /confirm cancellation/i,
      }),
    });
    const pendingButton = await screen.findByRole("button", {
      name: /cancelling/i,
    });
    expect(pendingButton).toBeDisabled();
    await user.pointer({ keys: "[TouchA]", target: pendingButton });
    expect(cancelBookingActionMock).toHaveBeenCalledTimes(1);
    resolve({ status: "ok" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("closes with Keep booking", async () => {
    const user = userEvent.setup();
    render(<CancelBookingDialog bookingId="b1" />);
    await user.click(screen.getByRole("button", { name: "Cancel booking" }));
    await user.click(screen.getByRole("button", { name: "Keep booking" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("CancelBookingDialog refund limit", () => {
  async function openWith(refundedCents: Record<string, number>) {
    render(
      <CancelBookingDialog
        bookingId="b1"
        depositTx={CONFIRMED_DEPOSIT}
        refundedCents={refundedCents}
      />,
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Cancel booking" }),
    );
  }

  it("hints the largest refund and blocks a bigger one inline", async () => {
    const left = CONFIRMED_DEPOSIT.amount_cents - 100;
    await openWith({ [CONFIRMED_DEPOSIT.id]: 100 });
    expect(screen.getByText(`Up to ${formatMoney(left)}`)).toBeInTheDocument();
    await userEvent.type(
      screen.getByLabelText("Refund amount (optional)"),
      String(CONFIRMED_DEPOSIT.amount_cents / 100),
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Confirm cancellation" }),
    );
    expect(screen.getByRole("alert")).toHaveTextContent(formatMoney(left));
    expect(cancelBookingActionMock).not.toHaveBeenCalled();
  });

  it("offers no refund field once the payment is fully refunded", async () => {
    await openWith({
      [CONFIRMED_DEPOSIT.id]: CONFIRMED_DEPOSIT.amount_cents,
    });
    expect(screen.queryByLabelText("Refund amount (optional)")).toBeNull();
    expect(screen.getByText(/already fully refunded/)).toBeInTheDocument();
  });

  it.each(["0.001", "0.004"])(
    "does not cancel when %s would round to no refund",
    async (amount) => {
      await openWith({});
      await userEvent.type(
        screen.getByLabelText("Refund amount (optional)"),
        amount,
      );
      await userEvent.click(
        screen.getByRole("button", { name: "Confirm cancellation" }),
      );
      expect(screen.getByRole("alert")).toHaveTextContent("greater than 0");
      expect(cancelBookingActionMock).not.toHaveBeenCalled();
    },
  );
});
