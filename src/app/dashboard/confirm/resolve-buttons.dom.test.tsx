// @vitest-environment jsdom
import { Component, type ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

// A vi.fn that rejects leaves an unhandled derived promise, so the redirect case uses a plain function.
const { actionMock, plain } = vi.hoisted(() => ({
  actionMock: vi.fn(),
  plain: { fn: null as null | (() => Promise<never>) },
}));
vi.mock("./actions", () => ({
  resolvePaymentAction: (...args: unknown[]) =>
    plain.fn ? plain.fn() : actionMock(...args),
}));

import { ResolveButtons } from "./resolve-buttons";

class Boundary extends Component<
  { children: ReactNode },
  { error: Error | null }
> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    return this.state.error ? (
      <p>caught {this.state.error.message}</p>
    ) : (
      this.props.children
    );
  }
}

beforeEach(() => {
  actionMock.mockReset();
  plain.fn = null;
});

describe("ResolveButtons", () => {
  it("shows Accept only, or Accept and Decline, as told", () => {
    const { rerender } = render(
      <ResolveButtons transactionId="t1" canDecline={false} />,
    );
    expect(screen.getByRole("button", { name: "Accept payment" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Decline" })).toBeNull();
    rerender(<ResolveButtons transactionId="t1" canDecline />);
    expect(screen.getByRole("button", { name: "Decline" })).toBeTruthy();
  });

  it("shows the accepted state and a Back link after accepting", async () => {
    actionMock.mockResolvedValue({ status: "done", outcome: "confirmed" });
    render(
      <ResolveButtons
        transactionId="t1"
        canDecline
        returnTo="https://qkit.merqo.io/dashboard/orders"
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Accept payment" }));
    expect((await screen.findByText("Payment accepted.")).className).toContain(
      "text-success",
    );
    expect(actionMock).toHaveBeenCalledWith(
      "t1",
      "confirm",
      "https://qkit.merqo.io/dashboard/orders",
    );
    expect(
      screen.getByRole("link", { name: "Back" }).getAttribute("href"),
    ).toBe("https://qkit.merqo.io/dashboard/orders");
  });

  it("shows the declined state", async () => {
    actionMock.mockResolvedValue({ status: "done", outcome: "declined" });
    render(<ResolveButtons transactionId="t1" canDecline />);
    fireEvent.click(screen.getByRole("button", { name: "Decline" }));
    expect(
      (await screen.findByText(/Payment declined/)).className,
    ).not.toContain("text-success");
    expect(screen.queryByRole("link", { name: "Back" })).toBeNull();
  });

  it("shows the action's error and keeps the buttons", async () => {
    actionMock.mockResolvedValue({
      status: "error",
      message: "This payment changed. Reload to see its status.",
    });
    render(<ResolveButtons transactionId="t1" canDecline={false} />);
    fireEvent.click(screen.getByRole("button", { name: "Accept payment" }));
    await screen.findByText("This payment changed. Reload to see its status.");
    expect(screen.getByRole("button", { name: "Accept payment" })).toBeTruthy();
  });

  it("does not swallow the redirect the server action throws", async () => {
    const redirectError = Object.assign(new Error("NEXT_REDIRECT"), {
      digest: "NEXT_REDIRECT;replace;https://qkit.merqo.io/x;307;",
    });
    plain.fn = async () => {
      throw redirectError;
    };
    vi.spyOn(console, "error").mockImplementation(() => {});
    render(
      <Boundary>
        <ResolveButtons transactionId="t1" canDecline={false} />
      </Boundary>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Accept payment" }));
    await waitFor(() =>
      expect(screen.getByText("caught NEXT_REDIRECT")).toBeTruthy(),
    );
  });
});
