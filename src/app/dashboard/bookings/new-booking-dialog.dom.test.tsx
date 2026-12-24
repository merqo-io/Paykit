// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { toast } from "sonner";
import { NewBookingDialog } from "./new-booking-dialog";
import type { BookingActionState } from "./actions";

const { createBookingActionMock } = vi.hoisted(() => ({
  createBookingActionMock: vi.fn(),
}));

vi.mock("sonner", () => ({ toast: { success: vi.fn(), warning: vi.fn() } }));
vi.mock("./actions", () => ({
  createBookingAction: createBookingActionMock,
}));

beforeEach(() => {
  vi.clearAllMocks();
  createBookingActionMock
    .mockReset()
    .mockResolvedValue({ status: "ok" } satisfies BookingActionState);
});

async function fillValidForm(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText("Customer name"), "Jane Tan");
  await user.type(screen.getByLabelText("Event date"), "2026-12-01");
  await user.type(screen.getByLabelText("Balance due date"), "2026-11-24");
  await user.type(screen.getByLabelText("Total amount"), "1000");
  await user.type(screen.getByLabelText("Deposit"), "300");
}

describe("NewBookingDialog", () => {
  it("converts an inquiry: prefilled client details and the inquiry id", async () => {
    const user = userEvent.setup();
    render(
      <NewBookingDialog
        triggerLabel="Convert to booking"
        prefill={{
          inquiryId: "i1",
          customerName: "Ah Hock",
          customerPhone: "91234567",
          eventDate: "2026-12-12",
        }}
      />,
    );
    await user.click(
      screen.getByRole("button", { name: "Convert to booking" }),
    );
    expect(screen.getByLabelText("Customer name")).toHaveValue("Ah Hock");
    expect(screen.getByLabelText("Customer phone (optional)")).toHaveValue(
      "91234567",
    );
    expect(screen.getByLabelText("Event date")).toHaveValue("2026-12-12");
    await user.type(screen.getByLabelText("Balance due date"), "2026-12-01");
    await user.type(screen.getByLabelText("Total amount"), "1000");
    await user.type(screen.getByLabelText("Deposit"), "300");
    await user.click(screen.getByRole("button", { name: "Create booking" }));
    await waitFor(() => expect(createBookingActionMock).toHaveBeenCalled());
    const fd = createBookingActionMock.mock.calls[0][1] as FormData;
    expect(fd.get("inquiry_id")).toBe("i1");
  });

  it("opens the dialog and submits a booking, then closes on success", async () => {
    const user = userEvent.setup();
    render(<NewBookingDialog />);

    await user.click(screen.getByRole("button", { name: "New booking" }));
    expect(
      screen.getByRole("heading", { name: "New booking" }),
    ).toBeInTheDocument();

    await fillValidForm(user);
    await user.click(screen.getByRole("button", { name: /create booking/i }));

    await waitFor(() => expect(createBookingActionMock).toHaveBeenCalled());
    await waitFor(() =>
      expect(
        screen.queryByRole("heading", { name: "New booking" }),
      ).not.toBeInTheDocument(),
    );
  });

  it("auto-derives the balance amount from total - deposit until the vendor edits it", async () => {
    const user = userEvent.setup();
    render(<NewBookingDialog />);
    await user.click(screen.getByRole("button", { name: "New booking" }));

    await user.type(screen.getByLabelText("Total amount"), "1000");
    await user.type(screen.getByLabelText("Deposit"), "300");
    expect(screen.getByLabelText("Balance")).toHaveValue("700.00");

    await user.clear(screen.getByLabelText("Balance"));
    await user.type(screen.getByLabelText("Balance"), "650");
    await user.type(screen.getByLabelText("Deposit"), "1");
    // Now touched — no longer overwritten by the total/deposit derivation.
    expect(screen.getByLabelText("Balance")).toHaveValue("650");
  });

  it("keeps the dialog open and shows an inline error on a failed submit", async () => {
    createBookingActionMock.mockResolvedValue({
      status: "error",
      message: "Could not create booking. Try again.",
    } satisfies BookingActionState);
    const user = userEvent.setup();
    render(<NewBookingDialog />);
    await user.click(screen.getByRole("button", { name: "New booking" }));

    await fillValidForm(user);
    await user.click(screen.getByRole("button", { name: /create booking/i }));

    expect(
      await screen.findByText("Could not create booking. Try again."),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "New booking" }),
    ).toBeInTheDocument();
  });
});

describe("NewBookingDialog amounts", () => {
  it("blocks a mismatched split inline and never calls the action", async () => {
    createBookingActionMock.mockClear();
    const user = userEvent.setup();
    render(<NewBookingDialog />);
    await user.click(screen.getByRole("button", { name: "New booking" }));
    await fillValidForm(user);
    const balance = screen.getByLabelText("Balance");
    await user.clear(balance);
    await user.type(balance, "5");
    await user.click(screen.getByRole("button", { name: /create booking/i }));
    await waitFor(() => {
      expect(balance).toHaveAttribute("aria-invalid", "true");
      expect(balance).toHaveAccessibleDescription(
        "Deposit and balance must add up to the total.",
      );
    });
    expect(createBookingActionMock).not.toHaveBeenCalled();
  });

  it("asks for a valid amount when a value is not a number", async () => {
    createBookingActionMock.mockClear();
    const user = userEvent.setup();
    render(<NewBookingDialog />);
    await user.click(screen.getByRole("button", { name: "New booking" }));
    await fillValidForm(user);
    const balance = screen.getByLabelText("Balance");
    await user.clear(balance);
    await user.type(balance, "700");
    await user.type(screen.getByLabelText("Deposit"), "x");
    await user.click(screen.getByRole("button", { name: /create booking/i }));
    await waitFor(() =>
      expect(screen.getByLabelText("Balance")).toHaveAccessibleDescription(
        "Enter a valid amount.",
      ),
    );
    expect(createBookingActionMock).not.toHaveBeenCalled();
  });

  it("uses S$-prefixed decimal inputs and closes with Cancel", async () => {
    const user = userEvent.setup();
    render(<NewBookingDialog />);
    await user.click(screen.getByRole("button", { name: "New booking" }));
    expect(screen.getByLabelText("Total amount")).toHaveAttribute(
      "inputmode",
      "decimal",
    );
    expect(screen.getAllByText("S$")).toHaveLength(3);
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("NewBookingDialog keeps typed values", () => {
  const typed = {
    "Customer name": "Jane Tan",
    "Customer phone (optional)": "+6591234567",
    "Event date": "2026-12-01",
    "Balance due date": "2026-11-24",
    "Total amount": "1000",
    Deposit: "300",
  };

  async function openAndType(user: ReturnType<typeof userEvent.setup>) {
    await user.click(screen.getByRole("button", { name: "New booking" }));
    for (const [label, value] of Object.entries(typed))
      await user.type(screen.getByLabelText(label), value);
  }
  const submit = (user: ReturnType<typeof userEvent.setup>) =>
    user.click(screen.getByRole("button", { name: /create booking/i }));
  function expectTyped() {
    for (const [label, value] of Object.entries(typed))
      expect(screen.getByLabelText(label)).toHaveDisplayValue(value);
  }

  it("after a client-side error", async () => {
    const user = userEvent.setup();
    render(<NewBookingDialog />);
    await openAndType(user);
    await user.clear(screen.getByLabelText("Balance"));
    await user.type(screen.getByLabelText("Balance"), "1");
    await submit(user);

    // The hint under the fields carries the same words as the error.
    await waitFor(() =>
      expect(
        screen.getAllByText("Deposit and balance must add up to the total."),
      ).toHaveLength(2),
    );
    expectTyped();
    expect(createBookingActionMock).not.toHaveBeenCalled();
  });

  it("after a server error, and clears them after a success", async () => {
    createBookingActionMock.mockResolvedValueOnce({
      status: "error",
      message: "Could not create booking. Try again.",
    } satisfies BookingActionState);
    const user = userEvent.setup();
    render(<NewBookingDialog />);
    await openAndType(user);
    await submit(user);
    await screen.findByText("Could not create booking. Try again.");
    expectTyped();

    await submit(user);
    await waitFor(() =>
      expect(screen.queryByRole("heading", { name: "New booking" })).toBeNull(),
    );
    const sent = createBookingActionMock.mock.calls[1][1] as FormData;
    expect(sent.get("customer_name")).toBe("Jane Tan");

    await user.click(screen.getByRole("button", { name: "New booking" }));
    for (const label of Object.keys(typed))
      expect(screen.getByLabelText(label)).toHaveDisplayValue("");
  });
});

describe("NewBookingDialog without payment details", () => {
  it("closes on the saved booking and links to the payment settings", async () => {
    createBookingActionMock.mockResolvedValue({
      status: "ok",
      needsSetup: true,
      message: "Booking saved. Set up payment details first.",
    } satisfies BookingActionState);
    const user = userEvent.setup();
    render(<NewBookingDialog />);
    await user.click(screen.getByRole("button", { name: "New booking" }));
    await fillValidForm(user);
    await user.click(screen.getByRole("button", { name: /create booking/i }));

    await waitFor(() => expect(toast.warning).toHaveBeenCalled());
    const options = vi.mocked(toast.warning).mock.calls[0][1];
    render(<>{options?.description as ReactNode}</>);
    expect(
      screen.getByRole("link", { name: "Set up payment details" }),
    ).toHaveAttribute("href", "/dashboard/config");
    expect(toast.success).not.toHaveBeenCalled();
  });
});
