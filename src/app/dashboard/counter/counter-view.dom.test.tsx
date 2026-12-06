// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";

const { statusMock } = vi.hoisted(() => ({ statusMock: vi.fn() }));
vi.mock("./actions", () => ({ counterStatusAction: statusMock }));
vi.mock("../confirm/actions", () => ({ resolvePaymentAction: vi.fn() }));

import { CounterView } from "./counter-view";

const BACK = "https://qkit.merqo.io/dashboard/orders";

function view(
  initialStatus: "pending" | "claimed" | "confirmed",
  returnTo?: string,
) {
  return render(
    <CounterView
      transactionId="t1"
      payload="000201"
      amountCents={1250}
      orderRef="A-1"
      initialStatus={initialStatus}
      returnTo={returnTo}
    />,
  );
}

const tick = () => act(() => vi.advanceTimersByTimeAsync(3000));

function setVisibility(state: "visible" | "hidden") {
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    get: () => state,
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  statusMock.mockReset();
  setVisibility("visible");
});

afterEach(() => {
  vi.useRealTimers();
});

describe("CounterView", () => {
  it("shows Mark paid while pending and the done state when polling sees confirmed", async () => {
    statusMock.mockResolvedValue("confirmed");
    view("pending", BACK);
    expect(screen.getByText("Waiting for payment.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Mark paid" })).toBeTruthy();
    await tick();
    expect(screen.getByText("Payment received.")).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Back" }).getAttribute("href"),
    ).toBe(BACK);
    expect(screen.queryByRole("button", { name: "Mark paid" })).toBeNull();
  });

  it("reflects a customer claim from the poll", async () => {
    statusMock.mockResolvedValue("claimed");
    view("pending");
    await tick();
    expect(screen.getByText("Customer says they paid.")).toBeTruthy();
  });

  it("starts in the done state and never polls when already confirmed", async () => {
    view("confirmed");
    expect(screen.getByText("Payment received.")).toBeTruthy();
    await tick();
    expect(statusMock).not.toHaveBeenCalled();
  });

  it("skips polling while the tab is hidden", async () => {
    setVisibility("hidden");
    view("pending");
    await tick();
    expect(statusMock).not.toHaveBeenCalled();
  });

  it("stops polling after a failed poll", async () => {
    statusMock.mockRejectedValue(new Error("offline"));
    view("pending");
    await tick();
    await tick();
    expect(statusMock).toHaveBeenCalledTimes(1);
  });

  it("stops polling when the transaction is no longer the vendor's", async () => {
    statusMock.mockResolvedValue(null);
    view("pending");
    await tick();
    await tick();
    expect(statusMock).toHaveBeenCalledTimes(1);
  });
});
