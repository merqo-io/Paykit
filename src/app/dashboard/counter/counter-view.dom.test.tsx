// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";

const { statusMock } = vi.hoisted(() => ({ statusMock: vi.fn() }));
vi.mock("./actions", () => ({ counterStatusAction: statusMock }));
vi.mock("../confirm/actions", () => ({ resolvePaymentAction: vi.fn() }));

import { CounterView } from "./counter-view";
import { resolvePaymentAction } from "../confirm/actions";

const BACK = "https://qkit.merqo.io/dashboard/orders";

const CONFIRM_HREF = "/dashboard/confirm/t1";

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
      confirmHref={CONFIRM_HREF}
    />,
  );
}

const tick = () => act(() => vi.advanceTimersByTimeAsync(3000));

function setVisibility(state: "visible" | "hidden") {
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    get: () => state,
  });
  Object.defineProperty(document, "hidden", {
    configurable: true,
    get: () => state === "hidden",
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
  it("marks a pending payment paid in one tap, with no second question", async () => {
    vi.mocked(resolvePaymentAction).mockResolvedValue({
      status: "done",
      outcome: "confirmed",
    });
    view("pending");
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Mark paid" }));
    });
    expect(resolvePaymentAction).toHaveBeenCalledWith(
      "t1",
      "confirm",
      undefined,
    );
    expect(
      screen.queryByRole("button", { name: "Yes, accept payment" }),
    ).toBeNull();
  });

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

  it("reflects a customer claim from the poll, with a way to the screenshot", async () => {
    statusMock.mockResolvedValue("claimed");
    view("pending");
    expect(screen.queryByRole("link", { name: "Check screenshot" })).toBeNull();
    await tick();
    expect(screen.getByText("Customer says they paid.").className).toContain(
      "text-warning",
    );
    expect(
      screen
        .getByRole("link", { name: "Check screenshot" })
        .getAttribute("href"),
    ).toBe(CONFIRM_HREF);
  });

  it("asks the vendor to check their bank while waiting", () => {
    view("pending");
    expect(screen.getByText(/once the money shows in your bank/)).toBeTruthy();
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

  it("resumes polling when a hidden tab becomes visible again", async () => {
    statusMock.mockResolvedValue("pending");
    setVisibility("hidden");
    view("pending");
    await tick();
    expect(statusMock).not.toHaveBeenCalled();
    setVisibility("visible");
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(statusMock).toHaveBeenCalledTimes(1);
  });

  it("stops polling after a failed poll and says so", async () => {
    statusMock.mockRejectedValue(new Error("offline"));
    view("pending");
    expect(screen.queryByText(/Updates stopped/)).toBeNull();
    await act(async () => {});
    await tick();
    await tick();
    expect(statusMock).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("alert")).toHaveTextContent(/Updates stopped/);
    expect(screen.getByRole("button", { name: "Refresh" })).toBeTruthy();
  });

  it("stops polling when the transaction is no longer the vendor's", async () => {
    statusMock.mockResolvedValue(null);
    view("pending");
    await act(async () => {});
    await tick();
    await tick();
    expect(statusMock).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/Updates stopped/)).toBeTruthy();
  });
});
