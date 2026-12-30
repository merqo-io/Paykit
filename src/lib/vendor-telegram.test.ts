import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const { eq, del, from, schema, rateLimit } = vi.hoisted(() => {
  const eq = vi.fn();
  const del = vi.fn(() => ({ eq }));
  const from = vi.fn(() => ({ delete: del }));
  const schema = vi.fn(() => ({ from }));
  return { eq, del, from, schema, rateLimit: vi.fn() };
});
vi.mock("@/lib/supabase/server", () => ({
  createServiceClient: async () => ({ schema }),
}));
vi.mock("@/lib/rate-limit", () => ({ rateLimit }));

import {
  allowTelegramLink,
  getTelegramLinkStatus,
  mintTelegramDeepLink,
  unlinkTelegram,
} from "./vendor-telegram";

const fetchMock = vi.fn();
const reply = (body: unknown, status = 200) =>
  fetchMock.mockResolvedValue(new Response(JSON.stringify(body), { status }));

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("MERQO_CUSTOMER_SECRET", "s");
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("getTelegramLinkStatus", () => {
  it.each([
    [true, "linked"],
    [false, "unlinked"],
  ])("maps linked %s to %s", async (linked, expected) => {
    reply({ ok: true, linked });
    expect(await getTelegramLinkStatus("v1")).toBe(expected);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toContain("/api/merqo/vendor-connect-status");
    expect(JSON.parse(init.body)).toEqual({ vendor_id: "v1" });
  });

  it.each([
    ["a non-2xx answer", () => reply({ ok: true, linked: true }, 500)],
    ["a bad body", () => reply({ linked: true })],
    [
      "a body that is not JSON",
      () => fetchMock.mockResolvedValue(new Response("<html>")),
    ],
    ["a timeout", () => fetchMock.mockRejectedValue(new Error("timeout"))],
    ["a missing secret", () => vi.stubEnv("MERQO_CUSTOMER_SECRET", "")],
  ])("is unknown on %s", async (_, arrange) => {
    arrange();
    expect(await getTelegramLinkStatus("v1")).toBe("unknown");
  });
});

describe("mintTelegramDeepLink", () => {
  it("asks merqo for a paykit link", async () => {
    reply({ token: "t", deep_link: "https://t.me/bot?start=t" });
    expect(await mintTelegramDeepLink("v1")).toBe("https://t.me/bot?start=t");
    expect(JSON.parse(fetchMock.mock.calls[0]![1].body)).toEqual({
      vendor_id: "v1",
      kit_slug: "paykit",
    });
  });

  it("is null when merqo refuses", async () => {
    reply({}, 401);
    expect(await mintTelegramDeepLink("v1")).toBeNull();
  });
});

describe("allowTelegramLink", () => {
  it("allows five links a minute per vendor", async () => {
    rateLimit.mockResolvedValue(false);
    expect(await allowTelegramLink("v1")).toBe(false);
    expect(rateLimit).toHaveBeenCalledWith(
      { schema },
      "telegram-link:v1",
      5,
      60,
    );
  });
});

describe("unlinkTelegram", () => {
  it("deletes only that vendor's shared row", async () => {
    eq.mockResolvedValue({ error: null });
    expect(await unlinkTelegram("v1")).toBe(true);
    expect(schema).toHaveBeenCalledWith("merqo");
    expect(from).toHaveBeenCalledWith("vendor_telegram");
    expect(del).toHaveBeenCalledOnce();
    expect(eq).toHaveBeenCalledExactlyOnceWith("vendor_id", "v1");
  });

  it("reports a failed delete", async () => {
    eq.mockResolvedValue({ error: { message: "denied" } });
    expect(await unlinkTelegram("v1")).toBe(false);
  });
});
