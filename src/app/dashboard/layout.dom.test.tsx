// @vitest-environment jsdom
// Render the async layout to verify shared navigation landmark composition.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import DashboardLayout from "./layout";
import { getVendorSession } from "@/lib/vendor-session";
import { claimedTxCount } from "@/lib/transactions";
import { getOrCreateVendorProfile } from "@/lib/merqo-vendor-profile";

const { requestPath, pathname } = vi.hoisted(() => ({
  requestPath: { value: "/dashboard" },
  pathname: { value: "/dashboard" },
}));
vi.mock("next/headers", () => ({
  headers: vi.fn(
    async () => new Headers({ "x-paykit-request-path": requestPath.value }),
  ),
}));
vi.mock("next/navigation", () => ({
  usePathname: () => pathname.value,
  useRouter: () => ({ push: vi.fn() }),
}));
vi.mock("@/app/dashboard/onboarding-actions", () => ({
  reopenOnboarding: vi.fn(async () => {}),
}));
vi.mock("@/lib/vendor-session", () => ({
  getVendorSession: vi.fn(async () => ({
    supabase: {
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: { tour_seen_at: "2026-01-01T00:00:00Z" },
            }),
          }),
        }),
      }),
    },
    user: { id: "v1", email: "vendor@example.com", user_metadata: {} },
  })),
}));
vi.mock("@/lib/merqo-vendor-profile", () => ({
  getOrCreateVendorProfile: vi.fn(async () => ({
    stall_name: "Kopitiam Cart",
    social_links: {},
  })),
}));
vi.mock("@/lib/transactions", () => ({
  claimedTxCount: vi.fn(async (): Promise<number | null> => 4),
}));
vi.mock("@/app/actions/auth", () => ({
  signOutAction: vi.fn(async () => {}),
}));

// Decorations follow the calendar, so the clock is pinned: ORDINARY_DAY by
// default, CHRISTMAS_DAY where a run is wanted.
const ORDINARY_DAY = new Date("2027-04-15T04:00:00Z");
const CHRISTMAS_DAY = new Date("2026-12-10T04:00:00Z");

beforeEach(() => {
  pathname.value = "/dashboard";
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(ORDINARY_DAY);
});

afterEach(() => {
  vi.useRealTimers();
});

const renderLayout = async () =>
  render(await DashboardLayout({ children: <div>page content</div> }));

describe("DashboardLayout", () => {
  it("renders exactly one <header> landmark (@merqo/ui's DashboardNav owns it — layout.tsx must not wrap it in its own)", async () => {
    const jsx = await DashboardLayout({ children: <div>page content</div> });
    const { container } = render(jsx);

    expect(container.querySelectorAll("header")).toHaveLength(1);
  });

  // jsdom cannot measure sticky layout; verify its containing-block structure.
  it("wraps the header in a display:contents div, not a plain div, so sticky positioning has room to work", async () => {
    const jsx = await DashboardLayout({ children: <div>page content</div> });
    const { container } = render(jsx);

    const header = container.querySelector("header");
    expect(header?.parentElement).toHaveClass("contents", "print:hidden");
  });

  it("hides the footer on phones and in print", async () => {
    const jsx = await DashboardLayout({ children: <div>page content</div> });
    const { container } = render(jsx);

    expect(container.querySelector("footer")?.parentElement).toHaveClass(
      "hidden",
      "lg:contents",
      "print:hidden",
    );
  });

  it("mounts the phone tab bar with the waiting-payments badge, and the rail", async () => {
    const jsx = await DashboardLayout({ children: <div>page content</div> });
    render(jsx);

    expect(
      screen.getByRole("navigation", { name: "Primary" }),
    ).toBeInTheDocument();
    expect(
      screen.getAllByRole("link", { name: /Payments, 4 waiting to confirm/ })
        .length,
    ).toBeGreaterThan(0);
    expect(
      screen.getByRole("navigation", { name: "Sections" }),
    ).toBeInTheDocument();
  });

  it("shows no Payments count, not even zero, when the count cannot be read", async () => {
    vi.mocked(claimedTxCount).mockResolvedValueOnce(null);
    const jsx = await DashboardLayout({ children: <div>page content</div> });
    render(jsx);

    expect(
      screen.queryByRole("link", { name: /waiting to confirm/ }),
    ).not.toBeInTheDocument();
  });

  it("ends with the family footer, hidden in print, without a sign-in link", async () => {
    const jsx = await DashboardLayout({ children: <div>page content</div> });
    const { container } = render(jsx);

    const footer = container.querySelector("footer");
    expect(footer?.parentElement).toHaveClass("lg:contents", "print:hidden");
    expect(
      screen.queryByRole("link", { name: "Vendor sign in →" }),
    ).not.toBeInTheDocument();
  });

  it("labels the account menu with the stall name", async () => {
    const jsx = await DashboardLayout({ children: <div>page content</div> });
    render(jsx);

    expect(screen.getAllByText("Kopitiam Cart").length).toBeGreaterThan(0);
  });

  it("falls back to the email local part, never the full email, when the stall name is empty", async () => {
    vi.mocked(getOrCreateVendorProfile).mockResolvedValueOnce({
      stall_name: "",
      social_links: {},
    } as Awaited<ReturnType<typeof getOrCreateVendorProfile>>);
    const jsx = await DashboardLayout({ children: <div>page content</div> });
    render(jsx);

    expect(screen.getAllByText("vendor").length).toBeGreaterThan(0);
    expect(screen.queryByText("vendor@example.com")).not.toBeInTheDocument();
    expect(screen.queryByText("Your account")).not.toBeInTheDocument();
  });
});

describe("DashboardLayout deep link", () => {
  it("hands the requested path to the session gate", async () => {
    requestPath.value = "/dashboard/bookings/b1?tab=x";
    await DashboardLayout({ children: null });
    expect(getVendorSession).toHaveBeenLastCalledWith(
      "/dashboard/bookings/b1?tab=x",
    );
  });

  it("drops a path that could leave the site", async () => {
    requestPath.value = "//evil.example";
    await DashboardLayout({ children: null });
    expect(getVendorSession).toHaveBeenLastCalledWith(undefined);
  });
});

describe("DashboardLayout festive decorations", () => {
  // The ornament's own class; the header also names it in a `group-has` variant.
  const ORNAMENT = /[" ]festive-beside /;

  // jsdom has no matchMedia, which the festive strip reads to size itself.
  beforeEach(() => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({
        matches: false,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );
    vi.setSystemTime(CHRISTMAS_DAY);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("makes main a flex column that is a block again in print", async () => {
    await renderLayout();

    expect(screen.getByRole("main")).toHaveClass(
      "flex",
      "flex-col",
      "print:block",
    );
  });

  it("hangs the strip under the header, above the rail and main row", async () => {
    const { container } = await renderLayout();

    const strip = container.querySelector('[data-festive="strip"]')!;
    expect(strip.previousElementSibling).toContainElement(
      container.querySelector("header"),
    );
    expect(strip.nextElementSibling).toContainElement(screen.getByRole("main"));
  });

  it("puts the pattern last in main, clear of the side rail", async () => {
    await renderLayout();

    const backdrop = screen.getByRole("main").lastElementChild!;
    expect(backdrop).toHaveAttribute("data-festive", "backdrop");
    expect(backdrop.className).toContain("lg:[clip-path:polygon(");
  });

  it("hangs the ornament beside the wordmark, outside the home link", async () => {
    const { container } = await renderLayout();

    const motif = container.querySelector("header .festive-beside")!;
    expect(motif).not.toBeNull();
    expect(motif.closest("a")).toBeNull();
  });

  it("holds the decorations in the server HTML", async () => {
    const html = renderToString(
      await DashboardLayout({ children: <div>page content</div> }),
    );

    expect(html).toContain('data-festive="strip"');
    expect(html).toContain('data-festive="backdrop"');
    expect(html).toMatch(ORNAMENT);
  });

  it("keeps the counter page plain, from the server HTML on", async () => {
    pathname.value = "/dashboard/counter/tx1";
    const html = renderToString(
      await DashboardLayout({ children: <div>page content</div> }),
    );
    expect(html).not.toContain('data-festive="');
    expect(html).not.toMatch(ORNAMENT);

    const { container } = await renderLayout();
    expect(
      container.querySelector("[data-festive], .festive-beside"),
    ).toBeNull();
  });

  it("drops and restores the decorations as the vendor moves to and from the counter", async () => {
    const found = () =>
      document.querySelectorAll("[data-festive], .festive-beside").length;
    const { rerender } = await renderLayout();
    const decorated = found();
    expect(decorated).toBeGreaterThan(0);

    pathname.value = "/dashboard/counter/tx1";
    rerender(await DashboardLayout({ children: <div>page content</div> }));
    expect(found()).toBe(0);

    pathname.value = "/dashboard";
    rerender(await DashboardLayout({ children: <div>page content</div> }));
    expect(found()).toBe(decorated);
  });

  it("renders nothing festive outside a run", async () => {
    vi.setSystemTime(ORDINARY_DAY);
    const { container } = await renderLayout();

    expect(
      container.querySelector("[data-festive], .festive-beside"),
    ).toBeNull();
  });
});
