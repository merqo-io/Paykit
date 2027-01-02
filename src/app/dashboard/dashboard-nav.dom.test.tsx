// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ActionResult } from "@merqo/ui/kit-api";
import {
  DashboardFestiveBackdrop,
  DashboardNav,
  DashboardTabBar,
} from "./dashboard-nav";

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  reopenOnboarding: vi.fn(async () => {}),
  submitFeedbackAction: vi.fn(async (): Promise<ActionResult> => ({
    success: true,
  })),
  submitSupportMessageAction: vi.fn(async (): Promise<ActionResult> => ({
    success: true,
  })),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/dashboard",
  useRouter: () => ({ push: mocks.push }),
}));
vi.mock("@/app/dashboard/onboarding-actions", () => ({
  reopenOnboarding: mocks.reopenOnboarding,
}));
vi.mock("@/app/actions/feedback", () => ({
  submitFeedbackAction: mocks.submitFeedbackAction,
}));
vi.mock("@/app/actions/support", () => ({
  submitSupportMessageAction: mocks.submitSupportMessageAction,
}));

// Decorations follow the calendar, so the clock is pinned: ORDINARY_DAY by
// default, CHRISTMAS_DAY where a run is wanted.
const ORDINARY_DAY = new Date("2027-04-15T04:00:00Z");
const CHRISTMAS_DAY = new Date("2026-12-10T04:00:00Z");

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(ORDINARY_DAY);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("DashboardNav festive switch", () => {
  beforeEach(() => {
    vi.setSystemTime(CHRISTMAS_DAY);
  });

  const openMenu = async () => {
    const user = userEvent.setup();
    render(
      <DashboardNav
        signOut={vi.fn(async () => {})}
        vendorName="Kopitiam Cart"
        plan="free"
      />,
    );
    await user.pointer({
      keys: "[TouchA]",
      target: screen.getByRole("button", { name: /account menu/i }),
    });
  };
  const row = () =>
    screen.queryByRole("menuitem", { name: /Festive decorations/ });

  it("offers the decorations choice in the account menu during a run", async () => {
    await openMenu();
    expect(row()).toHaveTextContent("Subtle");
  });

  it("offers no choice outside a run", async () => {
    vi.setSystemTime(ORDINARY_DAY);
    await openMenu();
    expect(screen.getByRole("menuitem", { name: /Theme/ })).toBeInTheDocument();
    expect(row()).toBeNull();
  });
});

describe("DashboardFestiveBackdrop", () => {
  // jsdom lays nothing out, so the rail's edges are checked from the classes.
  const backdrop = () => {
    vi.setSystemTime(CHRISTMAS_DAY);
    const { container } = render(
      <DashboardFestiveBackdrop now={CHRISTMAS_DAY.toISOString()} />,
    );
    return container.querySelector('[data-festive="backdrop"]')!;
  };
  const clipPoints = () =>
    backdrop()
      .className.match(/lg:\[clip-path:polygon\(([^\]]*)\)\]/)![1]
      .split(",")
      .map((point) => point.split("_"));

  it("clips nothing at the top of a long page, where the side margins reach", () => {
    const tops = clipPoints()
      .map(([, y]) => y)
      .filter((y) => y.startsWith("-"));
    expect(tops).not.toHaveLength(0);
    for (const y of tops) {
      expect(y).toMatch(/^-\d+px$/);
      expect(parseInt(y, 10)).toBeLessThanOrEqual(-100_000);
    }
  });

  it("clears the rail, and the gutter beside it while the margins run", () => {
    // `w-56` plus `px-5` is -15.25rem to -1.25rem; 0 is the content edge.
    expect(clipPoints().slice(1, 7)).toEqual([
      ["-15.25rem", "-999999px"],
      ["-15.25rem", "200vmax"],
      ["-1.25rem", "200vmax"],
      ["-1.25rem", "1.75rem"],
      ["0", "1.75rem"],
      ["0", "-999999px"],
    ]);
  });

  it("fades the pattern left of the rail, and finds the parts it styles", () => {
    const box = backdrop();
    expect(box.className).toContain("lg:[&>[data-festive-side=left]]:[mask-");
    expect(box.className).toContain("lg:[&>div:first-child]:[mask-composite:");
    // The library's markup: the first child is the pattern below the content.
    expect(box.firstElementChild?.tagName).toBe("DIV");
    expect(box.firstElementChild).not.toHaveAttribute("data-festive-side");
  });
});

describe("DashboardNav", () => {
  const baseProps = {
    signOut: vi.fn(async () => {}),
    vendorName: "Kopitiam Cart",
    avatarUrl: null,
    plan: "free" as const,
  };

  it("renders no inline page links: the tab bar and rail carry navigation", () => {
    render(<DashboardNav {...baseProps} />);
    for (const name of ["Payments", "Bookings", "Reports", "Payment setup"]) {
      expect(screen.queryByRole("link", { name })).not.toBeInTheDocument();
    }
  });

  it("renders no burger: phones navigate through the bottom tab bar", () => {
    render(<DashboardNav {...baseProps} />);
    expect(
      screen.queryByRole("button", { name: /mobile navigation menu/i }),
    ).not.toBeInTheDocument();
  });

  it("links the wordmark to the dashboard home", () => {
    render(<DashboardNav {...baseProps} />);
    expect(
      screen.getByRole("link", { name: "PayKit dashboard home" }),
    ).toHaveAttribute("href", "/dashboard");
  });

  it("shows the Preferences group and Text size row when the account menu opens", async () => {
    const user = userEvent.setup();
    render(<DashboardNav {...baseProps} />);
    await user.click(screen.getByRole("button", { name: /account menu/i }));
    expect(screen.getByText("Preferences")).toBeInTheDocument();
    expect(screen.getByText("Text size · 100%")).toBeInTheDocument();
  });

  it("account menu holds Payment setup, Profile, Plan, help and feedback, theme, text size, then Sign out", async () => {
    const user = userEvent.setup();
    render(<DashboardNav {...baseProps} />);
    await user.click(screen.getByRole("button", { name: /account menu/i }));
    const menuItems = screen.getAllByRole("menuitem");
    expect(menuItems.map((item) => item.textContent)).toEqual([
      "Switch products",
      "Profile",
      "Plan · Free",
      "Get help",
      "Feedback",
      "Payment setup",
      "Theme · System",
      "Text size · 100%",
      "Sign out",
    ]);
    expect(screen.getByRole("menuitem", { name: /^Plan/ })).toHaveAttribute(
      "href",
      "/dashboard/plan",
    );
    expect(
      screen.getByRole("menuitem", { name: "Payment setup" }),
    ).toHaveAttribute("href", "/dashboard/config");
  });

  it("calls the signOut action when Sign out is selected", async () => {
    const user = userEvent.setup();
    render(<DashboardNav {...baseProps} />);
    await user.click(screen.getByRole("button", { name: /account menu/i }));
    await user.click(screen.getByRole("menuitem", { name: "Sign out" }));
    await waitFor(() => expect(baseProps.signOut).toHaveBeenCalled());
  });

  it("shows the vendor's real name as the account subtitle, not a generic label", async () => {
    const user = userEvent.setup();
    render(<DashboardNav {...baseProps} />);
    expect(screen.getAllByText("Kopitiam Cart").length).toBeGreaterThan(0);
    expect(screen.queryByText("Vendor account")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /account menu/i }));
    expect(screen.getAllByText("Kopitiam Cart").length).toBeGreaterThan(1);
  });

  it("renders the tier badge for the current plan", async () => {
    const user = userEvent.setup();
    render(<DashboardNav {...baseProps} plan="pro" />);
    await user.click(screen.getByRole("button", { name: /account menu/i }));
    expect(screen.getByText("Pro")).toBeInTheDocument();
  });

  it("Get help opens a form Sheet (not a mailto link) and maps its message to submitSupportMessage's body field", async () => {
    const user = userEvent.setup();
    render(<DashboardNav {...baseProps} />);
    await user.click(screen.getByRole("button", { name: /account menu/i }));

    const getHelp = screen.getByRole("menuitem", { name: "Get help" });
    expect(getHelp.tagName).not.toBe("A");

    await user.click(getHelp);
    await user.click(screen.getByRole("radio", { name: /payment/i }));
    await user.type(
      screen.getByLabelText("Message"),
      "My QR code isn't scanning",
    );
    await user.click(screen.getByRole("button", { name: "Send" }));

    await waitFor(() =>
      expect(mocks.submitSupportMessageAction).toHaveBeenCalledWith({
        category: "payment",
        body: "My QR code isn't scanning",
      }),
    );
  });

  it("a failed Get-help submit surfaces an inline error, not a silent failure", async () => {
    mocks.submitSupportMessageAction.mockResolvedValueOnce({
      success: false,
      error: "Could not send your message",
    });
    const user = userEvent.setup();
    render(<DashboardNav {...baseProps} />);
    await user.click(screen.getByRole("button", { name: /account menu/i }));
    await user.click(screen.getByRole("menuitem", { name: "Get help" }));
    await user.click(screen.getByRole("radio", { name: /payment/i }));
    await user.type(screen.getByLabelText("Message"), "Help");
    await user.click(screen.getByRole("button", { name: "Send" }));

    expect(
      await screen.findByText("Could not send your message"),
    ).toBeInTheDocument();
  });

  it("opening Feedback and submitting calls submitFeedback with the picked NPS score", async () => {
    const user = userEvent.setup();
    render(<DashboardNav {...baseProps} />);
    await user.click(screen.getByRole("button", { name: /account menu/i }));
    await user.click(screen.getByRole("menuitem", { name: "Feedback" }));

    await user.click(screen.getByRole("radio", { name: "9" }));
    await user.type(screen.getByLabelText("Message"), "Works great");
    await user.click(screen.getByRole("button", { name: "Send" }));

    await waitFor(() =>
      expect(mocks.submitFeedbackAction).toHaveBeenCalledWith({
        nps: 9,
        message: "Works great",
      }),
    );
  });

  it("a failed feedback submit surfaces an inline error, not a silent failure", async () => {
    mocks.submitFeedbackAction.mockResolvedValueOnce({
      success: false,
      error: "Could not send feedback",
    });
    const user = userEvent.setup();
    render(<DashboardNav {...baseProps} />);
    await user.click(screen.getByRole("button", { name: /account menu/i }));
    await user.click(screen.getByRole("menuitem", { name: "Feedback" }));
    await user.click(screen.getByRole("radio", { name: "5" }));
    await user.click(screen.getByRole("button", { name: "Send" }));

    expect(
      await screen.findByText("Could not send feedback"),
    ).toBeInTheDocument();
  });

  it("offers a Switch products submenu linking to the other three live kits", async () => {
    const user = userEvent.setup();
    render(<DashboardNav {...baseProps} />);
    await user.click(screen.getByRole("button", { name: /account menu/i }));
    await user.click(screen.getByText(/switch products/i));

    const qkit = await screen.findByRole("menuitem", { name: "QKit" });
    expect(qkit).toHaveAttribute("href", "https://qkit.merqo.io");
    const loopkit = await screen.findByRole("menuitem", { name: "LoopKit" });
    expect(loopkit).toHaveAttribute("href", "https://loopkit.merqo.io");
    const stockkit = await screen.findByRole("menuitem", { name: "StockKit" });
    expect(stockkit).toHaveAttribute("href", "https://stockkit.merqo.io");
    // paykit doesn't link to itself.
    expect(
      screen.queryByRole("menuitem", { name: "PayKit" }),
    ).not.toBeInTheDocument();
  });

  it("the More sheet's Setup guide reopens onboarding, then goes to Home", async () => {
    const user = userEvent.setup();
    render(<DashboardTabBar plan="free" waitingCount={0} />);
    await user.click(screen.getByRole("button", { name: "More" }));
    await user.click(screen.getByRole("button", { name: "Setup guide" }));
    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith("/dashboard"));
    expect(mocks.reopenOnboarding).toHaveBeenCalledTimes(1);
  });
});

describe("DashboardNav focus ring", () => {
  it("draws the wordmark ring full strength at 2px", () => {
    render(
      <DashboardNav
        signOut={vi.fn(async () => {})}
        vendorName="Kopitiam Cart"
        plan="free"
      />,
    );
    const link = screen.getByRole("link", { name: "PayKit dashboard home" });
    expect(link).toHaveClass("focus-visible:ring-2", "focus-visible:ring-ring");
    expect(link.className).not.toMatch(/ring-\[3px\]|ring-ring\/50/);
  });
});
