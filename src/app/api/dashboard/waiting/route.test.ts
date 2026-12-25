import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

const { getUser, claimedTxSummary } = vi.hoisted(() => ({
  getUser: vi.fn(),
  claimedTxSummary: vi.fn(),
}));
vi.mock("@/lib/supabase/server", () => ({
  createServerClient: vi.fn(async () => ({ auth: { getUser } })),
}));
vi.mock("@/lib/transactions", () => ({ claimedTxSummary }));

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers();
  vi.setSystemTime(1_000);
  getUser.mockResolvedValue({ data: { user: { id: "v1" } } });
  claimedTxSummary.mockResolvedValue({ count: 2, cents: 1650 });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("GET /api/dashboard/waiting", () => {
  it("answers a signed-out caller with a 401 and reads nothing", async () => {
    getUser.mockResolvedValue({ data: { user: null } });

    const response = await GET();

    expect(response.status).toBe(401);
    expect(response.headers.get("location")).toBeNull();
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(claimedTxSummary).not.toHaveBeenCalled();
  });

  it.each([
    ["unreachable", 0],
    ["failing", 500],
    ["unavailable", 503],
    ["rate limiting", 429],
    ["answering nonsense", undefined],
  ])("answers 503, not 401, when the auth server is %s", async (_, status) => {
    getUser.mockResolvedValue({ data: { user: null }, error: { status } });

    const response = await GET();

    expect(response.status).toBe(503);
    expect(claimedTxSummary).not.toHaveBeenCalled();
  });

  it.each([
    ["missing", 400],
    ["invalid", 401],
    ["revoked", 403],
  ])("answers 401 when the session is %s", async (_, status) => {
    getUser.mockResolvedValue({ data: { user: null }, error: { status } });

    expect((await GET()).status).toBe(401);
  });

  it("returns the session vendor's own summary, stamped before the read", async () => {
    claimedTxSummary.mockImplementation(async () => {
      vi.setSystemTime(5_000);
      return { count: 2, cents: 1650 };
    });

    const response = await GET();

    expect(claimedTxSummary).toHaveBeenCalledExactlyOnceWith("v1");
    expect(await response.json()).toEqual({
      count: 2,
      cents: 1650,
      readAt: 1_000,
    });
    expect(response.headers.get("cache-control")).toContain("no-store");
  });

  it("reports a failed read as an error, not as zero", async () => {
    claimedTxSummary.mockResolvedValue(null);

    const response = await GET();

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "unavailable" });
  });
});
