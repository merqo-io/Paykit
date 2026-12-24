// @vitest-environment jsdom
// Render the async layout to verify shared navigation landmark composition.
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import DashboardLayout from "./layout";
import { getVendorSession } from "@/lib/vendor-session";
import { claimedTxCount } from "@/lib/transactions";
import { getOrCreateVendorProfile } from "@/lib/merqo-vendor-profile";

const { requestPath } = vi.hoisted(() => ({
  requestPath: { value: "/dashboard" },
}));
vi.mock("next/headers", () => ({
  headers: vi.fn(
    async () => new Headers({ "x-paykit-request-path": requestPath.value }),
  ),
}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/dashboard",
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
