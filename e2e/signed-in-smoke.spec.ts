import type { Server } from "node:http";
import { test, expect } from "@playwright/test";
import { signedInCookie, startSupabaseMock } from "./mock-supabase";

const SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321";
const USER_ID = "6df824a1-9da2-4608-ad13-2400a9114ec0";
const USER_EMAIL = "e2e-vendor@merqo.test";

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

  test.beforeAll(async () => {
    const url = new URL(SUPABASE_URL);
    server = startSupabaseMock({
      tables: {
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
      },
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
