// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const { createMock, errorMock } = vi.hoisted(() => ({
  createMock: vi.fn(),
  errorMock: vi.fn(),
}));
vi.mock("./pay-link-actions", () => ({ createPaymentLinkAction: createMock }));
vi.mock("sonner", () => ({
  toast: { error: errorMock, success: vi.fn() },
}));

import { PaymentLink } from "./payment-link";

function show(path: string | null) {
  render(
    <PaymentLink
      bookingId="b1"
      transactionId="t1"
      label="Deposit"
      path={path}
    />,
  );
}

beforeEach(() => {
  createMock.mockReset().mockResolvedValue({ status: "ok" });
  errorMock.mockReset();
});

describe("PaymentLink", () => {
  it("copies the full link for this site", async () => {
    const user = userEvent.setup();
    show("/pay/t1?k=abc");
    await user.click(
      screen.getByRole("button", { name: "Copy payment link: deposit" }),
    );
    await expect(navigator.clipboard.readText()).resolves.toBe(
      `${window.location.origin}/pay/t1?k=abc`,
    );
    expect(
      screen.getByText("Send this link to your customer."),
    ).toBeInTheDocument();
  });

  it("creates the link for a payment that has none", async () => {
    show(null);
    await userEvent.click(
      screen.getByRole("button", { name: "Create payment link: deposit" }),
    );
    await waitFor(() => expect(createMock).toHaveBeenCalledWith("b1", "t1"));
    expect(errorMock).not.toHaveBeenCalled();
  });

  it.each([
    ["a refusal", () => createMock.mockResolvedValue({ status: "error" })],
    ["a thrown error", () => createMock.mockRejectedValue(new Error("x"))],
  ])("reports %s", async (_name, fail) => {
    fail();
    show(null);
    await userEvent.click(screen.getByRole("button"));
    await waitFor(() => expect(errorMock).toHaveBeenCalled());
  });
});
