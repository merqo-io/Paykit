// @vitest-environment jsdom
import { expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CheckoutCard } from "./checkout-card";

it("starts Awaiting payment with a QR and amount in SGD", () => {
  const { container } = render(<CheckoutCard />);
  expect(container.querySelector("svg")).not.toBeNull();
  expect(screen.getByText("S$7.80")).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Awaiting payment" }),
  ).toHaveAttribute("aria-pressed", "true");
});

it("walks the order through the dashboard's three statuses", async () => {
  render(<CheckoutCard />);
  await userEvent.click(screen.getByRole("button", { name: "Marked paid" }));
  expect(screen.getByRole("button", { name: "Marked paid" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  expect(screen.getByText("Payment recorded")).toBeInTheDocument();

  await userEvent.click(screen.getByRole("button", { name: "Received" }));
  expect(screen.getByText("Payment recorded")).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Awaiting payment" }),
  ).toHaveAttribute("aria-pressed", "false");
});

it("frames the pay page as an iPhone with a Safari bar", () => {
  render(<CheckoutCard />);
  expect(
    screen.getByRole("group", {
      name: "Sample pay page on a customer's phone",
    }),
  ).toBeInTheDocument();
  expect(screen.getByText("paykit.merqo.io")).toBeInTheDocument();
});
