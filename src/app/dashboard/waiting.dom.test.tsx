// @vitest-environment jsdom
// The provider, its readers and the poll, under fake timers.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { LiveDashboardRail, LiveDashboardTabBar } from "./live-nav";
import { WaitingLink, WaitingTile } from "./waiting-home";
import { useWaitingCount, WaitingProvider } from "./waiting-provider";

const fetchMock = vi.fn();

vi.mock("next/navigation", () => ({
  usePathname: () => "/dashboard",
  useRouter: () => ({ push: vi.fn() }),
}));
vi.mock("@/app/dashboard/onboarding-actions", () => ({
  reopenOnboarding: vi.fn(),
}));
vi.mock("@/app/actions/feedback", () => ({ submitFeedbackAction: vi.fn() }));
vi.mock("@/app/actions/support", () => ({
  submitSupportMessageAction: vi.fn(),
}));

function answer(count: number, cents: number, readAt: number) {
  return new Response(JSON.stringify({ count, cents, readAt }));
}

const failure = () => new Response("{}", { status: 503 });

function Badge() {
  return <span data-testid="badge">{String(useWaitingCount())}</span>;
}

type Home = { count: number | null; cents: number | null; readAt: number };

function tree(layout: { count: number | null; readAt: number }, home?: Home) {
  return (
    <WaitingProvider {...layout}>
      <Badge />
      {home && (
        <>
          <WaitingTile {...home} />
          <WaitingLink {...home} />
        </>
      )}
    </WaitingProvider>
  );
}

const tick = (ms = 30_000) => act(() => vi.advanceTimersByTimeAsync(ms));
const badge = () => screen.getByTestId("badge").textContent;
const link = () => screen.getByRole("link");
const announced = () => screen.getByRole("status").textContent;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(1_000);
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("waiting payments on the dashboard", () => {
  it("updates the badge, tile and link after a poll, and announces the rise", async () => {
    fetchMock.mockImplementation(async () => answer(0, 0, 100));
    render(
      tree({ count: 0, readAt: 100 }, { count: 0, cents: 0, readAt: 100 }),
    );
    await tick(0);
    expect(announced()).toBe("");
    expect(link()).toHaveTextContent("View payments");

    fetchMock.mockImplementation(async () => answer(2, 1650, 200));
    await tick();

    expect(fetchMock).toHaveBeenLastCalledWith("/api/dashboard/waiting", {
      cache: "no-store",
    });
    expect(badge()).toBe("2");
    expect(screen.getByText("S$16.50")).toBeInTheDocument();
    expect(
      screen.getByText("2 payments marked paid by customers"),
    ).toBeInTheDocument();
    expect(link()).toHaveTextContent("Review these payments");
    expect(link()).toHaveAttribute(
      "href",
      "/dashboard/transactions?status=claimed",
    );
    expect(announced()).toBe("2 payments waiting to confirm");
  });

  it("takes a newer server render at once and ignores a poll that started before it", async () => {
    fetchMock.mockImplementation(async () => answer(2, 900, 200));
    const view = render(tree({ count: 1, readAt: 100 }));
    await tick(0);
    expect(badge()).toBe("2");

    view.rerender(tree({ count: 1, readAt: 300 }));
    expect(badge()).toBe("1");

    fetchMock.mockImplementation(async () => answer(2, 900, 250));
    await tick();
    expect(badge()).toBe("1");
  });

  it("counts Home's own newer read for the badge", async () => {
    fetchMock.mockImplementation(async () => failure());
    render(
      tree({ count: 1, readAt: 100 }, { count: 3, cents: 300, readAt: 200 }),
    );
    await tick(0);

    expect(badge()).toBe("3");
    expect(screen.getByText("S$3.00")).toBeInTheDocument();
  });

  it("never pairs an older amount with a newer count", async () => {
    fetchMock.mockImplementation(async () => failure());
    const home = { count: 1, cents: 450, readAt: 100 };
    const view = render(tree({ count: 1, readAt: 100 }, home));
    await tick(0);

    view.rerender(tree({ count: 2, readAt: 300 }, home));

    expect(
      screen.getByText("2 payments marked paid by customers"),
    ).toBeInTheDocument();
    expect(screen.queryByText("S$4.50")).not.toBeInTheDocument();
    expect(screen.getByText("—")).toBeInTheDocument();
  });

  it("keeps the value through two failed polls and drops it on the third, until one succeeds", async () => {
    fetchMock.mockImplementation(async () => failure());
    render(
      tree({ count: 2, readAt: 100 }, { count: 2, cents: 1650, readAt: 100 }),
    );
    await tick(0);
    await tick();
    expect(badge()).toBe("2");
    expect(screen.getByText("S$16.50")).toBeInTheDocument();

    await tick();
    expect(badge()).toBe("null");
    expect(screen.getByText(/^Could not load/)).toBeInTheDocument();
    expect(
      screen.queryByText("Nothing to confirm right now."),
    ).not.toBeInTheDocument();
    expect(link()).toHaveTextContent("View payments");

    fetchMock.mockImplementation(async () => answer(2, 1650, 200));
    await tick();
    expect(badge()).toBe("2");
    expect(announced()).toBe("");
  });

  it("counts a rejected request and a malformed body as failures", async () => {
    fetchMock
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(new Response("{}"))
      .mockResolvedValueOnce(new Response("not json"));
    render(tree({ count: 2, readAt: 100 }));
    await tick(0);
    await tick();
    await tick();

    expect(badge()).toBe("null");
  });

  it("stops polling on a 401 and no longer shows a count", async () => {
    fetchMock.mockImplementation(
      async () => new Response("{}", { status: 401 }),
    );
    render(tree({ count: 2, readAt: 100 }));
    await tick(0);
    const calls = fetchMock.mock.calls.length;

    await tick(120_000);

    expect(fetchMock).toHaveBeenCalledTimes(calls);
    expect(badge()).toBe("null");
  });

  it("shows a failed server read as unknown, not zero", async () => {
    fetchMock.mockImplementation(async () => failure());
    render(
      tree(
        { count: null, readAt: 100 },
        { count: null, cents: null, readAt: 100 },
      ),
    );
    await tick(0);

    expect(badge()).toBe("null");
    expect(screen.getByText(/^Could not load/)).toBeInTheDocument();
    expect(screen.getByText("—")).toBeInTheDocument();
  });

  it("counts failures afresh after a poll succeeds", async () => {
    fetchMock.mockImplementation(async () => failure());
    render(tree({ count: 2, readAt: 100 }));
    await tick(0);
    await tick();
    fetchMock.mockImplementation(async () => answer(2, 900, 200));
    await tick();

    fetchMock.mockImplementation(async () => failure());
    await tick();
    await tick();

    expect(badge()).toBe("2");
  });

  it("changes the rail and tab bar badges after a poll", async () => {
    fetchMock.mockImplementation(async () => answer(1, 450, 100));
    render(
      <WaitingProvider count={1} readAt={100}>
        <LiveDashboardRail plan="free" />
        <LiveDashboardTabBar plan="free" />
      </WaitingProvider>,
    );
    await tick(0);
    const badged = (count: number) =>
      screen.queryAllByRole("link", {
        name: new RegExp(`Payments, ${count} waiting to confirm`),
      });
    expect(badged(1)).toHaveLength(2);

    fetchMock.mockImplementation(async () => answer(3, 900, 200));
    await tick();

    expect(badged(3)).toHaveLength(2);
    expect(badged(1)).toHaveLength(0);
  });
});

describe("waiting payments after an outage", () => {
  const layout = { count: 2, readAt: 100 };
  const home = { count: 2, cents: 1650, readAt: 100 };
  // Server instants either side of the loss, which comes 60s in.
  const BEFORE_LOSS = 200;
  const AFTER_LOSS = 70_000;

  async function loseValue(view = tree(layout)) {
    fetchMock.mockImplementation(async () => failure());
    const rendered = render(view);
    await tick(0);
    await tick();
    await tick();
    expect(badge()).toBe("null");
    return rendered;
  }

  it("recovers from Home's read taken after the loss, and counts failures afresh", async () => {
    const view = await loseValue();

    view.rerender(tree(layout, { count: 3, cents: 300, readAt: AFTER_LOSS }));

    expect(badge()).toBe("3");
    expect(screen.getByText("S$3.00")).toBeInTheDocument();
    await tick();
    await tick();
    expect(badge()).toBe("3");
    await tick();
    expect(badge()).toBe("null");
  });

  it("recovers from a layout re-render taken after the loss", async () => {
    const view = await loseValue();

    view.rerender(tree({ count: 1, readAt: AFTER_LOSS }));

    expect(badge()).toBe("1");
  });

  it("stays unknown when Home renders again with the props it had", async () => {
    const view = await loseValue(tree(layout, home));

    view.rerender(tree(layout));
    view.rerender(tree(layout, home));

    expect(badge()).toBe("null");
    expect(screen.getByText(/^Could not load/)).toBeInTheDocument();
  });

  it("stays unknown for a newer read taken before the loss", async () => {
    const view = await loseValue();

    view.rerender(tree({ count: 1, readAt: BEFORE_LOSS }));

    expect(badge()).toBe("null");
  });

  it("resumes polling after a 401 once a later server render succeeds", async () => {
    fetchMock.mockImplementation(
      async () => new Response("{}", { status: 401 }),
    );
    const view = render(tree(layout));
    await tick(0);
    await tick(60_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    fetchMock.mockImplementation(async () => answer(4, 400, 80_000));
    view.rerender(tree({ count: 3, readAt: AFTER_LOSS }));
    await tick();

    expect(fetchMock.mock.calls.length).toBeGreaterThan(1);
    expect(badge()).toBe("4");
  });
});
