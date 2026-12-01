// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PaymentStory } from "./payment-story";

beforeEach(() => {
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

it("tells the story in three steps on two devices", () => {
  render(<PaymentStory />);
  expect(screen.getAllByRole("heading", { level: 3 })).toHaveLength(3);
  expect(
    screen.getByRole("group", { name: "Customer's phone" }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("group", { name: "Vendor's tablet" }),
  ).toBeInTheDocument();
  expect(screen.getByText("paykit.merqo.io")).toBeInTheDocument();
});

it("starts with the QR and no confirm button", () => {
  render(<PaymentStory />);
  expect(screen.getByRole("button", { name: "I've paid" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Confirm payment" })).toBeNull();
  expect(screen.queryByText("Received")).toBeNull();
});

it("walks the order from Awaiting payment to Received and replays", async () => {
  render(<PaymentStory />);
  await userEvent.click(screen.getByRole("button", { name: "I've paid" }));
  expect(screen.getAllByText("Payment recorded").length).toBeGreaterThan(0);
  expect(
    screen.getByText(
      "Order A82F is marked paid. Waiting for the vendor to confirm.",
    ),
  ).toBeInTheDocument();

  await userEvent.click(
    screen.getByRole("button", { name: "Confirm payment" }),
  );
  expect(screen.getAllByText("Received").length).toBeGreaterThan(0);
  expect(screen.queryByRole("button", { name: "Confirm payment" })).toBeNull();

  await userEvent.click(screen.getByRole("button", { name: "Replay" }));
  expect(screen.getByRole("button", { name: "I've paid" })).toBeInTheDocument();
});

it("switches the visible screen when a device tab is selected", async () => {
  render(<PaymentStory />);
  const tablet = screen.getByRole("tab", { name: /Your screen/ });
  await userEvent.click(tablet);
  expect(tablet).toHaveAttribute("aria-selected", "true");
  expect(screen.getByRole("tab", { name: /Customer's phone/ })).toHaveAttribute(
    "aria-selected",
    "false",
  );
});
