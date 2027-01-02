// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const { claimMock, statusMock, leaveMock, resizeMock } = vi.hoisted(() => ({
  claimMock: vi.fn(),
  statusMock: vi.fn(),
  leaveMock: vi.fn(),
  resizeMock: vi.fn(),
}));
const qrRenders = vi.hoisted(() => vi.fn());

vi.mock("./actions", () => ({
  claimHostedPayment: claimMock,
  getHostedPaymentStatus: statusMock,
}));
vi.mock("react-qr-code", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-qr-code")>();
  const Original = actual.default;
  return {
    default: (props: React.ComponentPropsWithoutRef<typeof Original>) => {
      qrRenders();
      return <Original {...props} />;
    },
  };
});
vi.mock("./leave", () => ({ leaveTo: leaveMock }));
vi.mock("@merqo/ui", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@merqo/ui")>();
  return { ...actual, resizeToWebp: resizeMock };
});

import { PayPanel } from "./pay-panel";

const TX_ID = "22222222-2222-2222-8222-222222222222";
const TOKEN = "a".repeat(43);
const RETURN_URL = "https://qkit.merqo.io/order/b1/pay?t=abc";

type View = Parameters<typeof PayPanel>[0]["view"];
const QR: View = { type: "qr", payload: "00020101PAYLOAD" };
const LINK: View = {
  type: "link",
  url: "https://pay.example/kopitiam",
  label: "Pay with PayLah",
};
const IMAGE: View = { type: "image", url: "https://img.example/qr.png" };

function panel(
  view: View = QR,
  title: string | null = "Order from Kopi",
  expiresAt: string | null = null,
  extra: Partial<Parameters<typeof PayPanel>[0]> = {},
) {
  return render(
    <PayPanel
      id={TX_ID}
      token={TOKEN}
      title={title}
      sellerName="Kopitiam Cart"
      amountCents={450}
      expiresAt={expiresAt}
      view={view}
      {...extra}
    />,
  );
}

function shot(name = "shot.png", type = "image/png", size = 4) {
  return new File([new Uint8Array(size)], name, { type });
}

async function attach(file: File) {
  await userEvent.upload(
    screen.getByLabelText(/Upload .*screenshot/),
    file,
    // The input accepts image/*; the size and type rules are the panel's.
    { applyAccept: false },
  );
}

beforeEach(() => {
  claimMock
    .mockReset()
    .mockResolvedValue({ success: true, returnUrl: RETURN_URL });
  statusMock
    .mockReset()
    .mockResolvedValue({ status: "pending", returnUrl: RETURN_URL });
  leaveMock.mockReset();
  qrRenders.mockReset();
  resizeMock.mockReset().mockImplementation(async (file: File) => ({
    blob: file,
    type: file.type,
  }));
});

afterEach(() => {
  vi.useRealTimers();
});

describe("PayPanel expiry", () => {
  const inMinutes = (m: number) =>
    new Date(Date.now() + m * 60_000).toISOString();

  it("shows how long is left to pay", async () => {
    panel(QR, null, inMinutes(12));
    expect(await screen.findByText("Pay within 12:00")).toBeInTheDocument();
  });

  it("shows no countdown when there is no limit", () => {
    panel();
    expect(screen.queryByText(/Pay within/)).not.toBeInTheDocument();
  });

  it("counts down every second", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    panel(QR, null, inMinutes(2));
    expect(await screen.findByText("Pay within 02:00")).toBeInTheDocument();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });
    expect(screen.getByText("Pay within 01:57")).toBeInTheDocument();
  });

  it("keeps the same QR element across countdown ticks", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { container } = panel(QR, null, inMinutes(5));
    expect(await screen.findByText("Pay within 05:00")).toBeInTheDocument();
    const before = container.querySelector("svg");
    const rendersBefore = qrRenders.mock.calls.length;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });
    expect(screen.getByText("Pay within 04:57")).toBeInTheDocument();
    expect(container.querySelector("svg")).toBe(before);
    expect(qrRenders.mock.calls).toHaveLength(rendersBefore);
  });

  it("swaps to the expired notice when the deadline passes while open", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    panel(QR, null, inMinutes(1));
    expect(await screen.findByText("Pay within 01:00")).toBeInTheDocument();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(90_000);
    });
    expect(
      screen.getByRole("heading", { name: "This order has expired" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "I've paid" })).toBeNull();
  });

  it("shows the expired notice when the claim is refused as expired", async () => {
    claimMock.mockResolvedValue({
      success: false,
      error: "expired",
      expired: true,
    });
    panel(QR, null, inMinutes(5));
    await attach(shot());
    await userEvent.click(screen.getByRole("button", { name: "I've paid" }));
    expect(
      await screen.findByRole("heading", { name: "This order has expired" }),
    ).toBeInTheDocument();
  });
});

describe("PayPanel", () => {
  it("shows the title, the amount and a PayNow QR with a save button", () => {
    const { container } = panel();
    expect(
      screen.getByRole("heading", {
        name: "Scan to pay with PayNow",
      }),
    ).toBeInTheDocument();
    expect(screen.getByText("Order from Kopi")).toBeInTheDocument();
    expect(screen.getByText("Paying Kopitiam Cart")).toBeInTheDocument();
    expect(screen.getByText("S$4.50")).toBeInTheDocument();
    expect(container.querySelector("svg")).not.toBeNull();
    expect(
      screen.getByRole("button", { name: "Save QR image" }),
    ).toBeInTheDocument();
  });

  it("shows no title line when the kit sent none", () => {
    panel(QR, null);
    expect(screen.queryByText("Order from Kopi")).not.toBeInTheDocument();
  });

  it("shows a payment link as a button that opens a new tab and tells it nothing", () => {
    panel(LINK);
    const link = screen.getByRole("link", { name: "Pay with PayLah" });
    expect(link).toHaveAttribute("href", "https://pay.example/kopitiam");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    expect(
      screen.queryByRole("button", { name: "Save QR image" }),
    ).not.toBeInTheDocument();
  });

  it("shows the seller's own QR image, and says so when it cannot load", () => {
    panel(IMAGE);
    const img = screen.getByAltText("Payment QR");
    expect(img).toHaveAttribute("src", "https://img.example/qr.png");
    expect(img).toHaveAttribute("referrerpolicy", "no-referrer");
    act(() => {
      img.dispatchEvent(new Event("error"));
    });
    expect(
      screen.getByText(/Could not load the payment QR/),
    ).toBeInTheDocument();
  });

  it("says payment could not load when there is no stored view", () => {
    panel(null);
    expect(
      screen.getByRole("heading", { name: "Could not load payment" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "I've paid" }),
    ).not.toBeInTheDocument();
  });

  it("requires a screenshot before it claims", async () => {
    panel();
    await userEvent.click(screen.getByRole("button", { name: "I've paid" }));
    expect(screen.getByRole("alert")).toHaveTextContent(
      "A payment screenshot is required.",
    );
    expect(claimMock).not.toHaveBeenCalled();
    expect(screen.getByLabelText(/Upload .*screenshot/)).toHaveFocus();
  });

  it("announces the screenshot once attached, with no numbered sections", async () => {
    panel();
    expect(screen.queryByRole("heading", { level: 2 })).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
    await attach(shot());
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Screenshot attached",
    );
  });

  it("shows the seller's own QR image without a save button", () => {
    panel(IMAGE);
    expect(
      screen.queryByRole("button", { name: "Save QR image" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "I've paid" })).toBeEnabled();
  });

  it("says it is sending while the claim is on its way", async () => {
    let finish: (v: unknown) => void = () => {};
    claimMock.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    panel();
    await attach(shot());
    await userEvent.click(screen.getByRole("button", { name: "I've paid" }));
    const sending = await screen.findByRole("button", { name: "Sending…" });
    expect(sending).toBeDisabled();
    expect(sending).toHaveAttribute("aria-busy", "true");
    await act(async () => {
      finish({ success: true, returnUrl: RETURN_URL });
    });
    await waitFor(() => expect(leaveMock).toHaveBeenCalledWith(RETURN_URL));
  });

  it("claims with the attached screenshot and leaves for the return address", async () => {
    panel();
    await attach(shot());
    expect(await screen.findByText("Screenshot attached")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "I've paid" }));
    await waitFor(() => expect(leaveMock).toHaveBeenCalledWith(RETURN_URL));
    const [id, token, body] = claimMock.mock.calls[0]!;
    expect(id).toBe(TX_ID);
    expect(token).toBe(TOKEN);
    expect((body as FormData).getAll("proof")).toHaveLength(1);
    expect((body as FormData).get("proof")).toBeInstanceOf(File);
  });

  it("says the seller is checking, not that the page can be closed, when there is nowhere to return to", async () => {
    claimMock.mockResolvedValue({ success: true, returnUrl: null });
    const { container } = panel();
    await attach(shot());
    await userEvent.click(screen.getByRole("button", { name: "I've paid" }));
    expect(
      await screen.findByRole("heading", { name: "Checking your payment" }),
    ).toBeInTheDocument();
    expect(container.textContent).toContain(
      "Kopitiam Cart has been told and is checking. This page updates by itself.",
    );
    expect(container.textContent).not.toMatch(/close this page/i);
    expect(leaveMock).not.toHaveBeenCalled();
  });

  it("shows the server's error inline and stays on the page when the claim fails", async () => {
    claimMock.mockResolvedValue({
      success: false,
      error: "Could not record payment. Try again.",
    });
    panel();
    await attach(shot());
    await userEvent.click(screen.getByRole("button", { name: "I've paid" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not record payment. Try again.",
    );
    expect(leaveMock).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "I've paid" })).toBeEnabled();
  });

  it("shows an inline error when the claim call itself throws", async () => {
    claimMock.mockRejectedValue(new Error("offline"));
    panel();
    await attach(shot());
    await userEvent.click(screen.getByRole("button", { name: "I've paid" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not mark as paid. Try again.",
    );
  });

  it("shows an inline error, and attaches nothing, when the resize fails", async () => {
    resizeMock.mockRejectedValue(new Error("decode failed"));
    panel();
    await attach(shot());
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not read that image. Try another screenshot.",
    );
    expect(screen.queryByText("Screenshot attached")).not.toBeInTheDocument();
  });

  it("has exactly one filled button, and no em dashes, at each step", async () => {
    const { container } = panel();
    expect(container.textContent).not.toContain("—");
    const filled = () =>
      screen
        .getAllByRole("button")
        .concat(Array.from(container.querySelectorAll<HTMLElement>("label")))
        .filter((el) => el.className.includes("bg-primary"));
    expect(filled()).toHaveLength(1);
    await attach(shot());
    await screen.findByText("Screenshot attached");
    expect(filled()).toHaveLength(1);
  });

  it.each([
    [
      "an empty file",
      shot("e.png", "image/png", 0),
      "The payment screenshot is empty.",
    ],
    [
      "a file over 1 MB",
      shot("big.png", "image/png", 1024 * 1024 + 1),
      "That image is too large. Try a screenshot instead of a photo.",
    ],
    [
      "a file that is not an accepted image",
      shot("a.gif", "image/gif"),
      "Upload a screenshot or photo (JPEG, PNG or WebP).",
    ],
  ])("refuses %s before any upload", async (_name, file, message) => {
    panel();
    await attach(file);
    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(screen.queryByText("Screenshot attached")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "I've paid" }));
    expect(claimMock).not.toHaveBeenCalled();
  });

  it("names the resized file after the one the customer picked", async () => {
    resizeMock.mockResolvedValue({
      blob: new Blob([new Uint8Array(4)], { type: "image/webp" }),
      type: "image/webp",
    });
    panel();
    await attach(shot("receipt.png"));
    expect(await screen.findByText("receipt.png")).toBeInTheDocument();
  });

  describe("while it is open", () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });

    it("asks for the status on open, then every 5 seconds, and stays while pending", async () => {
      panel();
      await act(() => vi.advanceTimersByTimeAsync(0));
      expect(statusMock).toHaveBeenCalledTimes(1);
      await act(() => vi.advanceTimersByTimeAsync(5000));
      await act(() => vi.advanceTimersByTimeAsync(5000));
      expect(statusMock).toHaveBeenCalledTimes(3);
      expect(statusMock).toHaveBeenCalledWith(TX_ID, TOKEN);
      expect(leaveMock).not.toHaveBeenCalled();
    });

    it("leaves once the payment is confirmed from elsewhere, and stops asking", async () => {
      statusMock.mockResolvedValue({
        status: "confirmed",
        returnUrl: RETURN_URL,
      });
      panel();
      await act(() => vi.advanceTimersByTimeAsync(0));
      expect(leaveMock).toHaveBeenCalledWith(RETURN_URL);
      await act(() => vi.advanceTimersByTimeAsync(15000));
      expect(statusMock).toHaveBeenCalledTimes(1);
    });

    it("shows the seller is checking when claimed elsewhere with no return address, and keeps asking", async () => {
      statusMock.mockResolvedValue({ status: "claimed", returnUrl: null });
      panel();
      await act(() => vi.advanceTimersByTimeAsync(0));
      expect(
        screen.getByRole("heading", { name: "Checking your payment" }),
      ).toBeInTheDocument();
      await act(() => vi.advanceTimersByTimeAsync(10000));
      expect(statusMock).toHaveBeenCalledTimes(3);
    });

    it.each([
      ["answers nothing", () => Promise.resolve(null)],
      ["fails", () => Promise.reject(new Error("offline"))],
    ])("keeps asking when a status call %s", async (_name, answer) => {
      statusMock.mockImplementation(answer);
      panel();
      await act(() => vi.advanceTimersByTimeAsync(10000));
      expect(statusMock).toHaveBeenCalledTimes(3);
      expect(leaveMock).not.toHaveBeenCalled();
    });

    it("does not ask while the tab is hidden, and asks again when it is shown", async () => {
      const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
      try {
        panel();
        await act(() => vi.advanceTimersByTimeAsync(15000));
        expect(statusMock).not.toHaveBeenCalled();
        hidden.mockReturnValue(false);
        await act(async () => {
          document.dispatchEvent(new Event("visibilitychange"));
        });
        expect(statusMock).toHaveBeenCalledTimes(1);
      } finally {
        hidden.mockRestore();
      }
    });

    it("stops asking when the page is closed", async () => {
      const { unmount } = panel();
      unmount();
      await vi.advanceTimersByTimeAsync(15000);
      expect(statusMock).toHaveBeenCalledTimes(1);
    });
  });
});

describe("PayPanel after a claim", () => {
  const CHECKING = { name: "Checking your payment" };
  const DECLINED = "Kopitiam Cart could not confirm your payment.";
  const claimed = { status: "claimed", returnUrl: null };
  const pending = { status: "pending", returnUrl: null };
  const past = () => new Date(Date.now() - 60_000).toISOString();

  const tick = (ms = 5000) => act(() => vi.advanceTimersByTimeAsync(ms));

  async function claim() {
    await attach(shot());
    await userEvent.click(screen.getByRole("button", { name: "I've paid" }));
  }

  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    claimMock.mockResolvedValue({ success: true, returnUrl: null });
    statusMock.mockResolvedValue(pending);
  });

  it("shows the final notice once the seller confirms, and stops asking", async () => {
    panel();
    await claim();
    statusMock.mockResolvedValue({ status: "confirmed", returnUrl: null });
    await tick();
    expect(
      screen.getByRole("heading", { name: "Payment received" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Kopitiam Cart received your payment.",
    );
    const asked = statusMock.mock.calls.length;
    await tick(15000);
    expect(statusMock).toHaveBeenCalledTimes(asked);
  });

  it("announces a decline and takes a second claim and a second decline", async () => {
    panel();
    for (const round of [1, 2]) {
      statusMock.mockResolvedValue(claimed);
      await claim();
      expect(screen.getByRole("heading", CHECKING)).toBeInTheDocument();
      statusMock.mockResolvedValue(pending);
      await tick();
      const alert = screen.getByRole("alert");
      expect(alert).toHaveTextContent(DECLINED);
      expect(alert).toHaveTextContent(
        "Already paid? Do not pay again. Show Kopitiam Cart the payment in your bank app, or send a clearer screenshot.",
      );
      expect(screen.queryByText("Screenshot attached")).toBeNull();
      expect(
        screen.getByRole("button", { name: "I've paid" }),
      ).toBeInTheDocument();
      expect(claimMock).toHaveBeenCalledTimes(round);
    }
  });

  it("does not send the declined screenshot again", async () => {
    panel();
    await claim();
    await tick();
    await userEvent.click(screen.getByRole("button", { name: "I've paid" }));
    expect(claimMock).toHaveBeenCalledTimes(1);
  });

  it("names 'the seller' in the decline when there is no name", async () => {
    panel(QR, null, null, { sellerName: null, initialClaimed: true });
    await tick(0);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "The seller could not confirm your payment.",
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Show the seller");
  });

  it("ignores a pending answer asked for before the claim went through", async () => {
    let answer: (v: unknown) => void = () => {};
    statusMock.mockReturnValueOnce(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    statusMock.mockResolvedValue(claimed);
    panel();
    await tick(0);
    await claim();
    await act(async () => answer(pending));
    expect(screen.getByRole("heading", CHECKING)).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("shows no decline to a page that never saw the claim", async () => {
    panel();
    await tick(10000);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it.each([
    ["answers nothing", () => Promise.resolve(null)],
    ["fails", () => Promise.reject(new Error("offline"))],
  ])("stays on checking when a status call %s", async (_name, answer) => {
    statusMock.mockImplementation(answer);
    panel();
    await claim();
    await tick(10000);
    expect(screen.getByRole("heading", CHECKING)).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("starts on checking after a reload, ignores the expiry, and hears the answer", async () => {
    statusMock.mockResolvedValue(claimed);
    panel(QR, null, past(), { initialClaimed: true });
    await tick(10000);
    expect(screen.getByRole("heading", CHECKING)).toBeInTheDocument();
    statusMock.mockResolvedValue({ status: "confirmed", returnUrl: null });
    await tick();
    expect(
      screen.getByRole("heading", { name: "Payment received" }),
    ).toBeInTheDocument();
  });

  function expectDeclinedAndExpired() {
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent(DECLINED);
    expect(alert).toHaveTextContent("Already paid? Do not pay again.");
    expect(alert).toHaveTextContent("Talk to Kopitiam Cart.");
    expect(alert).not.toHaveTextContent("Do not pay for it");
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByTitle("PayNow QR code")).toBeNull();
  }

  it("shows a decline on an expired order without the QR or the claim button", async () => {
    panel(QR, null, past(), { initialClaimed: true });
    await tick(0);
    expectDeclinedAndExpired();
  });

  it("drops the QR when the order expires while the decline is showing", async () => {
    panel(QR, null, new Date(Date.now() + 60_000).toISOString(), {
      initialClaimed: true,
    });
    await tick(0);
    expect(
      screen.getByRole("button", { name: "I've paid" }),
    ).toBeInTheDocument();
    await tick(90_000);
    expectDeclinedAndExpired();
  });

  const checkingText = () => screen.getByRole("status").textContent;
  const STUCK = "If this page does not change, refresh it or ask the seller.";

  it("shows the decline-expired copy and no QR when the second claim is refused as expired", async () => {
    panel();
    await claim();
    await tick();
    expect(screen.getByRole("alert")).toHaveTextContent(DECLINED);
    claimMock.mockResolvedValue({
      success: false,
      error: "expired",
      expired: true,
    });
    await claim();
    expectDeclinedAndExpired();
  });

  it("opens with the decline warning when the server says it was declined", async () => {
    panel(QR, null, null, { initialDeclined: true });
    await tick(0);
    expect(screen.getByRole("alert")).toHaveTextContent(DECLINED);
    expect(
      screen.getByRole("button", { name: "I've paid" }),
    ).toBeInTheDocument();
  });

  it.each([
    ["claimed here", false],
    ["already claimed on load", true],
  ])(
    "asks every 5 seconds for 2 minutes, then every 20, when %s",
    async (_name, initialClaimed) => {
      if (initialClaimed) statusMock.mockResolvedValue(claimed);
      panel(QR, null, null, { initialClaimed });
      if (!initialClaimed) await claim();
      else await tick(0);
      statusMock.mockResolvedValue(claimed);
      statusMock.mockClear();
      await tick(60_000);
      expect(statusMock.mock.calls.length).toBeGreaterThanOrEqual(11);
      await tick(65_000);
      statusMock.mockClear();
      await tick(100_000);
      expect(statusMock.mock.calls.length).toBeGreaterThanOrEqual(5);
      expect(statusMock.mock.calls.length).toBeLessThanOrEqual(6);
    },
  );

  it("suggests a refresh after 5 failed reads, never a decline, until a good one", async () => {
    panel();
    statusMock.mockResolvedValue(claimed);
    await claim();
    statusMock.mockResolvedValue(null);
    await tick(20_000);
    expect(checkingText()).not.toContain(STUCK);
    await tick(10_000);
    expect(checkingText()).toContain(STUCK);
    expect(screen.queryByRole("alert")).toBeNull();
    statusMock.mockResolvedValue(claimed);
    await tick();
    expect(checkingText()).not.toContain(STUCK);
  });
});

describe("PayPanel for a cancelled booking", () => {
  const heading = () =>
    screen.queryByRole("heading", { name: "This booking was cancelled" });

  it.each([false, true])(
    "switches when the status poll says so (claimed: %s)",
    async (initialClaimed) => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      statusMock.mockResolvedValue({
        status: "pending",
        returnUrl: null,
        cancelled: true,
      });
      panel(QR, "Booking deposit", null, { initialClaimed });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(5000);
      });
      expect(heading()).toBeInTheDocument();
      expect(screen.queryByTitle("PayNow QR code")).not.toBeInTheDocument();
    },
  );

  it("switches when the claim is refused as cancelled", async () => {
    claimMock.mockResolvedValue({
      success: false,
      error: "cancelled",
      cancelled: true,
    });
    panel(QR, "Booking deposit");
    await attach(shot());
    await userEvent.click(screen.getByRole("button", { name: "I've paid" }));
    await waitFor(() => expect(heading()).toBeInTheDocument());
  });
});

describe("PayPanel upload focus ring", () => {
  it("draws the upload label's ring full strength at 2px", () => {
    panel();
    const label = screen.getByText("Upload payment screenshot");
    expect(label).toHaveClass(
      "peer-focus-visible:ring-2",
      "peer-focus-visible:ring-ring",
      "peer-focus-visible:ring-offset-2",
    );
    expect(label.className).not.toMatch(/peer-focus-visible:ring-\[3px\]/);
  });
});
