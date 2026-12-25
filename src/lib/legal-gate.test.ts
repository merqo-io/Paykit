import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { LEGAL_VERSIONS } from "@merqo/ui/legal";

vi.mock("@/lib/supabase/server", () => ({ createServiceClient: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));

const { createServiceClient } = await import("@/lib/supabase/server");
const { redirect } = await import("next/navigation");
import {
  checkLegalAcceptance,
  legalStatus,
  requireCurrentLegalAcceptance,
} from "./legal-gate";

const originalFetch = global.fetch;

function clientWith(opts: {
  cached?: { checked_at: string; is_current: boolean } | null;
  upsert?: ReturnType<typeof vi.fn>;
}) {
  const maybeSingle = vi.fn().mockResolvedValue({ data: opts.cached ?? null });
  const upsert = opts.upsert ?? vi.fn().mockResolvedValue({ error: null });
  const abortSignal = vi.fn(() => ({ maybeSingle }));
  return {
    client: {
      from: () => ({
        select: () => ({ eq: () => ({ maybeSingle, abortSignal }) }),
        upsert,
      }),
    },
    maybeSingle,
    abortSignal,
    upsert,
  };
}

beforeEach(() => {
  process.env.MERQO_BASE_URL = "https://merqo.example.com";
  process.env.MERQO_CUSTOMER_SECRET = "test-secret";
  vi.mocked(createServiceClient).mockReset();
  global.fetch = originalFetch;
});

afterEach(() => {
  global.fetch = originalFetch;
});

describe("checkLegalAcceptance", () => {
  it("returns the cached result within the TTL without calling fetch", async () => {
    const { client } = clientWith({
      cached: { checked_at: new Date().toISOString(), is_current: true },
    });
    vi.mocked(createServiceClient).mockResolvedValue(client as never);
    const fetchSpy = vi.fn();
    global.fetch = fetchSpy as never;

    const result = await checkLegalAcceptance("Vendor@Example.com");

    expect(result).toBe(true);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("still passes a current vendor when the cache write throws", async () => {
    const upsert = vi.fn().mockRejectedValue(new Error("cache down"));
    const { client } = clientWith({ cached: null, upsert });
    vi.mocked(createServiceClient).mockResolvedValue(client as never);
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        terms: LEGAL_VERSIONS.terms,
        privacy: LEGAL_VERSIONS.privacy,
      }),
    }) as never;
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const result = await checkLegalAcceptance("vendor@example.com");

    expect(result).toBe(true);
    expect(upsert).toHaveBeenCalledOnce();
    errorSpy.mockRestore();
  });

  it("still passes a current vendor when the cache write returns an error", async () => {
    const upsert = vi.fn().mockResolvedValue({ error: { message: "x" } });
    const { client } = clientWith({ cached: null, upsert });
    vi.mocked(createServiceClient).mockResolvedValue(client as never);
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        terms: LEGAL_VERSIONS.terms,
        privacy: LEGAL_VERSIONS.privacy,
      }),
    }) as never;
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const result = await checkLegalAcceptance("vendor@example.com");

    expect(result).toBe(true);
    expect(errorSpy).toHaveBeenCalledWith(
      "checkLegalAcceptance: cache upsert failed",
      { message: "x" },
    );
    errorSpy.mockRestore();
  });

  it("calls merqo and caches the result when there is no cache row", async () => {
    const { client, upsert } = clientWith({ cached: null });
    vi.mocked(createServiceClient).mockResolvedValue(client as never);
    const fetchSpy = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        terms: LEGAL_VERSIONS.terms,
        privacy: LEGAL_VERSIONS.privacy,
        pilot: null,
      }),
    });
    global.fetch = fetchSpy as never;

    const result = await checkLegalAcceptance("vendor@example.com");

    expect(result).toBe(true);
    expect(fetchSpy).toHaveBeenCalledOnce();
    const calledUrl = String(fetchSpy.mock.calls[0][0]);
    expect(calledUrl).toContain(
      "https://merqo.example.com/api/merqo/legal-status",
    );
    expect(calledUrl).toContain("email=vendor%40example.com");
    expect(fetchSpy.mock.calls[0][1].headers.Authorization).toBe(
      "Bearer test-secret",
    );
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        email: "vendor@example.com",
        is_current: true,
      }),
    );
  });

  it("re-checks and caches when the cached row is older than the TTL", async () => {
    const stale = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    const { client, upsert } = clientWith({
      cached: { checked_at: stale, is_current: true },
    });
    vi.mocked(createServiceClient).mockResolvedValue(client as never);
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ terms: "1999-01-01", privacy: "1999-01-01" }),
    }) as never;

    const result = await checkLegalAcceptance("vendor@example.com");

    expect(result).toBe(false);
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        email: "vendor@example.com",
        is_current: false,
      }),
    );
  });

  it("returns false when merqo reports an out-of-date accepted version", async () => {
    const { client } = clientWith({ cached: null });
    vi.mocked(createServiceClient).mockResolvedValue(client as never);
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ terms: "2026-09-04", privacy: null }),
    }) as never;

    expect(await checkLegalAcceptance("vendor@example.com")).toBe(false);
  });

  it("keeps a vendor in through an outage when the acceptance is under a day old", async () => {
    const anHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const { client } = clientWith({
      cached: { checked_at: anHourAgo, is_current: true },
    });
    vi.mocked(createServiceClient).mockResolvedValue(client as never);
    global.fetch = vi.fn().mockRejectedValue(new Error("network")) as never;

    expect(await checkLegalAcceptance("vendor@example.com")).toBe(true);
  });

  it("fails closed (returns false) when merqo is unreachable", async () => {
    const { client } = clientWith({ cached: null });
    vi.mocked(createServiceClient).mockResolvedValue(client as never);
    global.fetch = vi.fn().mockRejectedValue(new Error("network")) as never;

    expect(await checkLegalAcceptance("vendor@example.com")).toBe(false);
  });

  it("fails closed (returns false) when merqo responds non-2xx", async () => {
    const { client } = clientWith({ cached: null });
    vi.mocked(createServiceClient).mockResolvedValue(client as never);
    global.fetch = vi
      .fn()
      .mockResolvedValue({ ok: false, status: 500 }) as never;

    expect(await checkLegalAcceptance("vendor@example.com")).toBe(false);
  });

  it("fails closed (returns false) when MERQO_CUSTOMER_SECRET is unset", async () => {
    delete process.env.MERQO_CUSTOMER_SECRET;
    const { client } = clientWith({ cached: null });
    vi.mocked(createServiceClient).mockResolvedValue(client as never);
    const fetchSpy = vi.fn();
    global.fetch = fetchSpy as never;

    expect(await checkLegalAcceptance("vendor@example.com")).toBe(false);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe("requireCurrentLegalAcceptance", () => {
  it("is a no-op when email is falsy", async () => {
    vi.mocked(redirect).mockClear();
    await requireCurrentLegalAcceptance(null);
    await requireCurrentLegalAcceptance(undefined);
    expect(redirect).not.toHaveBeenCalled();
  });

  it("redirects to /legal/accept when the vendor's acceptance is stale", async () => {
    const { client } = clientWith({
      cached: { checked_at: new Date().toISOString(), is_current: false },
    });
    vi.mocked(createServiceClient).mockResolvedValue(client as never);
    vi.mocked(redirect).mockClear();

    await requireCurrentLegalAcceptance("vendor@example.com");

    expect(redirect).toHaveBeenCalledWith("/legal/accept");
  });

  it("carries a safe next path on the stale redirect", async () => {
    const { client } = clientWith({
      cached: { checked_at: new Date().toISOString(), is_current: false },
    });
    vi.mocked(createServiceClient).mockResolvedValue(client as never);
    vi.mocked(redirect).mockClear();

    await requireCurrentLegalAcceptance(
      "vendor@example.com",
      "/dashboard/transactions?status=claimed",
    );
    expect(redirect).toHaveBeenCalledWith(
      "/legal/accept?next=%2Fdashboard%2Ftransactions%3Fstatus%3Dclaimed",
    );

    vi.mocked(redirect).mockClear();
    await requireCurrentLegalAcceptance("vendor@example.com", "//evil.example");
    expect(redirect).toHaveBeenCalledWith("/legal/accept?next=%2Fdashboard");
  });

  it("sends an outage to the unavailable notice, still blocked", async () => {
    const { client } = clientWith({ cached: null });
    vi.mocked(createServiceClient).mockResolvedValue(client as never);
    global.fetch = vi.fn().mockRejectedValue(new Error("network")) as never;
    vi.mocked(redirect).mockClear();

    await requireCurrentLegalAcceptance("vendor@example.com", "/dashboard/x");

    expect(redirect).toHaveBeenCalledWith(
      "/legal/accept?reason=unavailable&next=%2Fdashboard%2Fx",
    );
  });

  it("treats an old stale row plus an outage as unavailable, not changed terms", async () => {
    const old = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const { client } = clientWith({
      cached: { checked_at: old, is_current: false },
    });
    vi.mocked(createServiceClient).mockResolvedValue(client as never);
    global.fetch = vi.fn().mockResolvedValue({ ok: false }) as never;

    expect(await legalStatus("vendor@example.com")).toBe("unavailable");
  });

  it("opts the state re-read out of Next fetch memoization with an abort signal", async () => {
    const { client, abortSignal } = clientWith({
      cached: { checked_at: new Date().toISOString(), is_current: false },
    });
    vi.mocked(createServiceClient).mockResolvedValue(client as never);
    global.fetch = vi.fn().mockRejectedValue(new Error("network")) as never;

    expect(await legalStatus("vendor@example.com")).toBe("stale");
    expect(abortSignal).toHaveBeenCalledWith(expect.any(AbortSignal));
  });

  it("logs a failed state read and still reports unavailable", async () => {
    const { client, maybeSingle } = clientWith({ cached: null });
    vi.mocked(createServiceClient).mockResolvedValue(client as never);
    maybeSingle
      .mockResolvedValueOnce({ data: null })
      .mockResolvedValueOnce({ data: null, error: { message: "boom" } });
    global.fetch = vi.fn().mockRejectedValue(new Error("network")) as never;
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    expect(await legalStatus("vendor@example.com")).toBe("unavailable");
    expect(errorSpy).toHaveBeenCalledWith(
      "legalStatus: state read failed",
      "boom",
    );
    errorSpy.mockRestore();
  });

  it("accepts a fresh stale row stamped slightly in the future (clock skew)", async () => {
    const ahead = new Date(Date.now() + 10 * 1000).toISOString();
    const { client } = clientWith({
      cached: { checked_at: ahead, is_current: false },
    });
    vi.mocked(createServiceClient).mockResolvedValue(client as never);

    expect(await legalStatus("vendor@example.com")).toBe("stale");
  });

  it("does not trust a row stamped far in the future", async () => {
    const ahead = new Date(Date.now() + 10 * 60 * 1000).toISOString();
    const { client } = clientWith({
      cached: { checked_at: ahead, is_current: false },
    });
    vi.mocked(createServiceClient).mockResolvedValue(client as never);
    global.fetch = vi.fn().mockResolvedValue({ ok: false }) as never;

    expect(await legalStatus("vendor@example.com")).toBe("unavailable");
  });

  it("reports unavailable when the follow-up read itself throws", async () => {
    const { client, maybeSingle } = clientWith({ cached: null });
    vi.mocked(createServiceClient).mockResolvedValue(client as never);
    maybeSingle.mockRejectedValue(new Error("down"));
    global.fetch = vi.fn().mockRejectedValue(new Error("network")) as never;

    expect(await legalStatus("vendor@example.com")).toBe("unavailable");
  });

  it.each(["https://evil.example", "//evil.example", "javascript:alert(1)"])(
    "reduces the open-redirect attempt %s to a safe path",
    async (bad) => {
      const { client } = clientWith({ cached: null });
      vi.mocked(createServiceClient).mockResolvedValue(client as never);
      global.fetch = vi.fn().mockRejectedValue(new Error("network")) as never;
      vi.mocked(redirect).mockClear();

      await requireCurrentLegalAcceptance("vendor@example.com", bad);

      expect(redirect).toHaveBeenCalledWith(
        "/legal/accept?reason=unavailable&next=%2Fdashboard",
      );
    },
  );

  it("reports current without reading the state table again", async () => {
    const { client } = clientWith({
      cached: { checked_at: new Date().toISOString(), is_current: true },
    });
    vi.mocked(createServiceClient).mockResolvedValue(client as never);

    expect(await legalStatus("vendor@example.com")).toBe("current");
  });

  it("does not redirect when the vendor's acceptance is current", async () => {
    const { client } = clientWith({
      cached: { checked_at: new Date().toISOString(), is_current: true },
    });
    vi.mocked(createServiceClient).mockResolvedValue(client as never);
    vi.mocked(redirect).mockClear();

    await requireCurrentLegalAcceptance("vendor@example.com");

    expect(redirect).not.toHaveBeenCalled();
  });
});

it.each(["client", "read"])(
  "fails closed on rejected %s persistence",
  async (stage) => {
    const { client, maybeSingle } = clientWith({});
    vi.mocked(createServiceClient).mockResolvedValue(client as never);
    if (stage === "client")
      vi.mocked(createServiceClient).mockRejectedValue(new Error("network"));
    if (stage === "read") maybeSingle.mockRejectedValue(new Error("network"));
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        terms: LEGAL_VERSIONS.terms,
        privacy: LEGAL_VERSIONS.privacy,
      }),
    }) as never;
    await expect(checkLegalAcceptance("vendor@example.com")).resolves.toBe(
      false,
    );
  },
);

describe("requireCurrentLegalAcceptance next path", () => {
  it("refuses a next path that decodes to another host", async () => {
    vi.mocked(redirect).mockClear();
    delete process.env.MERQO_CUSTOMER_SECRET;
    await requireCurrentLegalAcceptance(
      "vendor@example.com",
      "/%2F%2Fevil.example",
    );
    expect(redirect).toHaveBeenCalledWith(
      expect.stringMatching(/next=%2Fdashboard$/),
    );
  });
});
