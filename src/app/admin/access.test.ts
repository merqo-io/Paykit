import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  user: null as { id: string } | null,
  isAdmin: false,
  level: "aal2",
}));
const loaders = vi.hoisted(() => ({
  platformTotals: vi.fn(),
  recentActivity: vi.fn(),
  securityStats: vi.fn(),
  vendorTriage: vi.fn(),
  listVendors: vi.fn(),
  loadVendor: vi.fn(),
  listAudit: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createServerClient: vi.fn(async () => ({
    auth: {
      getUser: async () => ({ data: { user: state.user } }),
      mfa: {
        getAuthenticatorAssuranceLevel: async () => ({
          data: { currentLevel: state.level },
          error: null,
        }),
      },
    },
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: state.isAdmin ? { user_id: "u1" } : null,
          }),
        }),
      }),
    }),
  })),
}));
vi.mock("@/lib/admin-data", () => loaders);
vi.mock("@/lib/admin-activity", () => loaders);
vi.mock("@/app/actions/auth", () => ({ signOutAction: vi.fn() }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
  usePathname: () => "/admin",
}));

import AdminOverviewPage from "./(overview)/page";
import AdminActivityPage from "./activity/page";
import AdminLayout from "./layout";
import AdminVendorsPage from "./vendors/(list)/page";
import AdminVendorPage from "./vendors/[id]/page";

const searchParams = Promise.resolve({});
const params = Promise.resolve({
  id: "11111111-1111-4111-8111-111111111111",
});

const ROUTES: [string, () => Promise<unknown>][] = [
  ["layout", () => AdminLayout({ children: null })],
  ["overview", () => AdminOverviewPage()],
  ["vendors", () => AdminVendorsPage({ searchParams })],
  ["vendor", () => AdminVendorPage({ params })],
  ["activity", () => AdminActivityPage({ searchParams })],
];

describe.each(ROUTES)("admin %s access", (_name, render) => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.assign(state, { user: { id: "u1" }, isAdmin: true, level: "aal2" });
  });

  /** How the page refused, having read nothing first. */
  const refusal = async () => {
    const error: Error = await render().then(
      () => new Error("rendered"),
      (thrown: Error) => thrown,
    );
    const read = Object.values(loaders).filter(
      (load) => load.mock.calls.length,
    );
    return read.length ? "read before the gate" : error.message;
  };

  it("is a 404 when signed out", async () => {
    state.user = null;
    await expect(refusal()).resolves.toBe("NOT_FOUND");
  });

  it("is a 404 for a non-admin", async () => {
    state.isAdmin = false;
    await expect(refusal()).resolves.toBe("NOT_FOUND");
  });

  it("sends a password-only admin to /mfa", async () => {
    state.level = "aal1";
    await expect(refusal()).resolves.toBe("REDIRECT /mfa");
  });
});
