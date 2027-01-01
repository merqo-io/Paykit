import type { Server } from "node:http";
import { test, expect } from "@playwright/test";
import { signedInCookie, startSupabaseMock } from "./mock-supabase";

const SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321";
const USER_ID = "6df824a1-9da2-4608-ad13-2400a9114ec0";
const USER_EMAIL = "e2e-vendor@merqo.test";
const BOOKING_ID = "0b7a3c52-3f43-4c0e-9d0d-1f6f0a5b7c11";
const INQUIRY_ID = "9c1d5e74-6a2b-4f7e-8d3a-2b4c6e8f0a13";

// One row each, only so that the two detail pages render instead of a 404.
const BOOKING = {
  id: BOOKING_ID,
  vendor_id: USER_ID,
  customer_name: "Smoke Customer",
  customer_phone: "+6591234567",
  event_date: "2027-03-01",
  total_amount_cents: 20000,
  deposit_amount_cents: 5000,
  balance_amount_cents: 15000,
  balance_due_date: "2027-02-22",
  status: "pending_deposit",
  deposit_transaction_id: null,
  balance_transaction_id: null,
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
  customer_details_removed_at: null,
};
const INQUIRY = {
  id: INQUIRY_ID,
  vendor_id: USER_ID,
  customer_name: "Smoke Customer",
  customer_phone: "+6591234567",
  event_date: "2027-03-01",
  message: "Are you free on this date?",
  status: "new",
  terms_url: null,
  terms_version: null,
  terms_accepted_at: null,
  booking_id: null,
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
  customer_details_removed_at: null,
};

// The `error.tsx` boundaries carry no `data-error-boundary` marker, so they are
// found by their titles.
const ERROR_BOUNDARY = [
  "This page didn't load",
  "Could not load this page",
  "Could not load the app",
]
  .map((title) => `:text("${title}")`)
  .join(", ");

// Signed in as an admin vendor with MFA cleared, against a stand-in for
// Supabase: every dashboard and admin page must render without a 5xx, an error
// boundary, a page error, a CSP violation, a 404 or a redirect. The stand-in answers with
// empty data, so this proves rendering, not seeded content.
test.describe("signed-in render smoke", () => {
  // One worker owns the stand-in's port for both tests.
  test.describe.configure({ mode: "serial" });

  let server: Server;
  let listening = false;
  // The stand-in reads this on each request, so a test can add rows.
  const tables: Record<string, unknown[]> = {
    admins: [{ user_id: USER_ID }],
    // A fresh cached answer: without it the legal gate asks merqo, fails
    // closed and sends every dashboard route to /legal/accept.
    legal_check_state: [
      {
        email: USER_EMAIL,
        checked_at: new Date().toISOString(),
        is_current: true,
      },
    ],
  };

  test.beforeAll(async () => {
    const url = new URL(SUPABASE_URL);
    server = startSupabaseMock({
      tables,
      // The dashboard layout reads the profile, so a null answer crashes it.
      rpc: {
        get_or_create_vendor_profile: {
          vendor_id: USER_ID,
          stall_name: "Smoke Stall",
          social_links: {},
          created_at: "2026-01-01T00:00:00Z",
          updated_at: "2026-01-01T00:00:00Z",
        },
      },
    });
    listening = await new Promise<boolean>((resolve) => {
      server.once("error", () => resolve(false));
      server.listen(Number(url.port), url.hostname, () => resolve(true));
    });
  });

  test.afterAll(async () => {
    if (listening)
      await new Promise<void>((done) => server.close(() => done()));
  });

  test.beforeEach(() => {
    // Intentional, conditional skip: a real stack already owns the port.
    test.skip(!listening, "the Supabase stand-in could not bind its port");
  });

  test("every dashboard and admin page renders", async ({
    context,
    page,
    baseURL,
  }) => {
    const { name, value } = signedInCookie(SUPABASE_URL);
    await context.addCookies([
      { name, value, url: baseURL ?? "http://localhost:3000" },
    ]);

    const notFound: string[] = [];
    page.on("response", (response) => {
      if (
        response.request().isNavigationRequest() &&
        response.status() === 404
      ) {
        notFound.push(response.url());
      }
    });

    // Dynamic: Playwright loads specs as CJS and the helper is ESM-only.
    const { renderSmoke } = await import("@merqo/ui/testing");
    const redirected: string[] = [];
    const settledPage = {
      on: page.on.bind(page),
      locator: page.locator.bind(page),
      // A boundary that catches a streamed render error only shows after
      // hydration, later than the load event.
      goto: async (route: string) => {
        const response = await page.goto(route, { waitUntil: "networkidle" });
        const { pathname, search } = new URL(page.url());
        if (pathname + search !== route) {
          redirected.push(`${route} -> ${pathname + search}`);
        }
        return response;
      },
    };
    const routes = [
      "/dashboard",
      "/dashboard/bookings",
      "/dashboard/config",
      "/dashboard/plan",
      "/dashboard/profile",
      "/dashboard/reports",
      "/dashboard/reports?tab=earnings",
      "/dashboard/transactions",
      "/admin",
      "/admin/activity",
      "/admin/vendors",
    ];
    const failures = await renderSmoke(settledPage, routes, {
      errorBoundarySelector: ERROR_BOUNDARY,
    });

    expect(redirected).toEqual([]);
    expect(failures).toEqual([]);
    expect(notFound).toEqual([]);
  });

  // A `space-y-*` parent spaces its children with their bottom margins, so a
  // header with its own margin zeroed sits flush against the next element.
  test("page headings keep a gap below them", async ({
    context,
    page,
    baseURL,
  }) => {
    const { name, value } = signedInCookie(SUPABASE_URL);
    await context.addCookies([
      { name, value, url: baseURL ?? "http://localhost:3000" },
    ]);
    tables.bookings = [BOOKING];
    tables.inquiries = [INQUIRY];

    const routes = [
      "/dashboard/plan",
      "/dashboard/profile",
      `/dashboard/bookings/${BOOKING_ID}`,
      `/dashboard/bookings/inquiries/${INQUIRY_ID}`,
      "/admin",
      "/admin/activity",
      "/admin/vendors",
    ];
    for (const width of [390, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      for (const route of routes) {
        await page.goto(route);
        const header = page.locator("header:has(h1)");
        // Streaming holds a hidden copy of the page: wait for the reveal, then its removal.
        await expect(header.filter({ visible: true })).toHaveCount(1);
        await expect(header).toHaveCount(1);
        await expect(header).toBeVisible();
        const gap = await header.evaluate((element) => {
          let next = element.nextElementSibling;
          while (next && next.getClientRects().length === 0) {
            next = next.nextElementSibling;
          }
          if (!next) return null;
          return (
            next.getBoundingClientRect().top -
            element.getBoundingClientRect().bottom
          );
        });
        expect.soft(gap, `${route} at ${width}px`).toBeGreaterThanOrEqual(24);
      }
    }
  });

  test("a password-only admin session is sent to /mfa", async ({
    context,
    page,
    baseURL,
  }) => {
    const { name, value } = signedInCookie(SUPABASE_URL, { aal: "aal1" });
    await context.addCookies([
      { name, value, url: baseURL ?? "http://localhost:3000" },
    ]);

    await page.goto("/admin");
    await expect(page).toHaveURL(/\/mfa/);
  });
});
