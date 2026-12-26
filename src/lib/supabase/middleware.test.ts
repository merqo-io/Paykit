import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";

const { createServerClient } = vi.hoisted(() => ({
  createServerClient: vi.fn(),
}));
vi.mock("@supabase/ssr", () => ({ createServerClient }));

import { safeNextPath } from "@/lib/return-to";
import { REQUEST_PATH_HEADER, updateSession } from "./middleware";

type CookieOptions = {
  cookies: {
    setAll: (
      cookies: { name: string; value: string; options: object }[],
    ) => void;
  };
};

describe("updateSession — host-only duplicate auth cookie cleanup", () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_AUTH_COOKIE_DOMAIN = ".merqo.io";
    createServerClient.mockImplementation(() => ({
      auth: {
        getUser: vi.fn().mockResolvedValue({ data: { user: { id: "u1" } } }),
      },
    }));
  });

  afterEach(() => {
    delete process.env.NEXT_PUBLIC_AUTH_COOKIE_DOMAIN;
    vi.clearAllMocks();
  });

  const request = (cookie: string) =>
    new NextRequest("https://paykit.merqo.io/dashboard", {
      headers: { cookie },
    });
  const cleared = (
    response: Response & {
      cookies: {
        getAll: () => { name: string; value: string; maxAge?: number }[];
      };
    },
    name: string,
  ) => response.cookies.getAll().find((c) => c.name === name);

  it("clears the host-only copy when the browser sends the same auth cookie twice", async () => {
    const response = await updateSession(
      request("sb-project-auth-token=host-only; sb-project-auth-token=domain"),
    );

    const out = cleared(response, "sb-project-auth-token");
    expect(out?.value).toBe("");
    expect(out?.maxAge).toBe(0);
  });

  it("clears chunked token names too", async () => {
    const response = await updateSession(
      request(
        "sb-project-auth-token.0=a; sb-project-auth-token.0=b; sb-project-auth-token.1=a; sb-project-auth-token.1=b",
      ),
    );

    expect(cleared(response, "sb-project-auth-token.0")?.maxAge).toBe(0);
    expect(cleared(response, "sb-project-auth-token.1")?.maxAge).toBe(0);
  });

  it("clears again on every request while the duplicate exists, with no marker cookie", async () => {
    const header =
      "sb-project-auth-token=host-only; sb-project-auth-token=domain";
    const first = await updateSession(request(header));
    const second = await updateSession(request(header));

    expect(cleared(first, "sb-project-auth-token")?.maxAge).toBe(0);
    expect(cleared(second, "sb-project-auth-token")?.maxAge).toBe(0);
    expect(
      first.cookies.getAll().find((c) => c.name.includes("migrated")),
    ).toBeUndefined();
  });

  it("leaves a single auth cookie alone", async () => {
    const response = await updateSession(
      request("sb-project-auth-token=only-one"),
    );

    expect(cleared(response, "sb-project-auth-token")).toBeUndefined();
  });

  it("does nothing when NEXT_PUBLIC_AUTH_COOKIE_DOMAIN is unset", async () => {
    delete process.env.NEXT_PUBLIC_AUTH_COOKIE_DOMAIN;
    const response = await updateSession(
      request("sb-project-auth-token=a; sb-project-auth-token=b"),
    );

    expect(cleared(response, "sb-project-auth-token")).toBeUndefined();
  });

  it("does not clobber a same-request token refresh", async () => {
    createServerClient.mockImplementation((_url, _key, options) => ({
      auth: {
        getUser: vi.fn().mockImplementation(async () => {
          // @supabase/ssr rotates the session as a side effect of getUser().
          options.cookies.setAll([
            {
              name: "sb-project-auth-token",
              value: "freshly-refreshed",
              options: {},
            },
          ]);
          return { data: { user: { id: "u1" } } };
        }),
      },
    }));

    const response = await updateSession(
      request("sb-project-auth-token=host-only; sb-project-auth-token=domain"),
    );

    expect(cleared(response, "sb-project-auth-token")?.value).toBe(
      "freshly-refreshed",
    );
  });
});

describe("updateSession — return path on the sign-in redirect", () => {
  // getUser() also rotates a cookie, so the tests can see it survive.
  beforeEach(() => {
    createServerClient.mockImplementation((_url, _key, options) => ({
      auth: {
        getUser: vi.fn().mockImplementation(async () => {
          options.cookies.setAll([
            { name: "sb-project-auth-token", value: "rotated", options: {} },
          ]);
          return { data: { user: null } };
        }),
      },
    }));
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  const visit = (path: string, init?: { method: string }) =>
    updateSession(new NextRequest(`https://paykit.merqo.io${path}`, init));

  const location = (response: Response) =>
    new URL(response.headers.get("location") ?? "");

  it("carries the deep link and its query in next, and nowhere else", async () => {
    const response = await visit("/dashboard/bookings/b1?tab=pay&tag=a&tag=b");

    const to = location(response);
    expect(to.origin).toBe("https://paykit.merqo.io");
    expect(to.pathname).toBe("/login");
    expect([...to.searchParams.keys()]).toEqual(["next"]);
    expect(to.searchParams.get("next")).toBe(
      "/dashboard/bookings/b1?tab=pay&tag=a&tag=b",
    );
  });

  it("lands on the deep link after the login page reads next", async () => {
    const response = await visit("/dashboard/config?return_to=x%26y");

    const next = location(response).searchParams.get("next");
    expect(safeNextPath(next)).toBe("/dashboard/config?return_to=x%26y");
  });

  it("does not redirect a signed-out dashboard poll, so its 401 gets through", async () => {
    const response = await visit("/api/dashboard/waiting");

    expect(response.headers.get("location")).toBeNull();
  });

  it("keeps the redirect status and the rotated cookie", async () => {
    const response = await visit("/dashboard");

    expect(response.status).toBe(307);
    expect(response.cookies.get("sb-project-auth-token")?.value).toBe(
      "rotated",
    );
  });

  it("does not let a next in the original query pick the destination", async () => {
    const response = await visit("/dashboard?next=https://evil.example");

    expect(location(response).searchParams.get("next")).toBe(
      "/dashboard?next=https://evil.example",
    );
  });

  it("drops a path the validator rejects and falls back to bare /login", async () => {
    const response = await visit(`/dashboard?q=${"a".repeat(7000)}`);

    expect(response.headers.get("location")).toBe(
      "https://paykit.merqo.io/login",
    );
  });

  it("leaves a server action's redirect alone", async () => {
    const response = await visit("/dashboard/bookings?a=1", { method: "POST" });

    expect(location(response).searchParams.has("next")).toBe(false);
  });

  it("does not redirect a public page", async () => {
    const response = await visit("/pay/abc?x=1");

    expect(response.headers.get("location")).toBeNull();
  });
});

describe("updateSession — request path header", () => {
  const FORWARDED = `x-middleware-request-${REQUEST_PATH_HEADER}`;

  beforeEach(() => {
    createServerClient.mockImplementation(
      (_url, _key, options: CookieOptions) => ({
        auth: {
          getUser: vi.fn().mockImplementation(async () => {
            options.cookies.setAll([
              { name: "sb-project-auth-token", value: "new", options: {} },
            ]);
            return { data: { user: { id: "u1" } } };
          }),
        },
      }),
    );
  });
  afterEach(() => vi.clearAllMocks());

  it("forwards the path and query, replacing a client-supplied value", async () => {
    const response = await updateSession(
      new NextRequest("https://paykit.merqo.io/dashboard/bookings?q=a", {
        headers: { [REQUEST_PATH_HEADER]: "/evil" },
      }),
    );

    expect(response.headers.get(FORWARDED)).toBe("/dashboard/bookings?q=a");
  });

  it("keeps the refreshed auth cookie", async () => {
    const response = await updateSession(
      new NextRequest("https://paykit.merqo.io/dashboard/plan"),
    );

    expect(response.cookies.get("sb-project-auth-token")?.value).toBe("new");
    expect(response.headers.get(FORWARDED)).toBe("/dashboard/plan");
  });
});
