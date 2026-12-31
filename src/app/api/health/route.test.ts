import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

afterEach(() => vi.restoreAllMocks());

describe("GET /api/health", () => {
  it("answers 200 with only a status and a timestamp", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});

    const response = await GET(new Request("http://localhost/api/health"));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      status: "ok",
      timestamp: expect.any(String),
    });
  });
});
