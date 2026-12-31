import { afterEach, describe, expect, it, vi } from "vitest";
import { withLogging } from "./with-logging";

afterEach(() => vi.restoreAllMocks());

const spy = () => vi.spyOn(console, "warn").mockImplementation(() => {});

describe("withLogging", () => {
  it("passes the response and arguments through and logs no query or header", async () => {
    const info = spy();
    const response = new Response("secret body", { status: 201 });
    const handler = vi.fn().mockResolvedValue(response);
    const request = new Request("https://test.invalid/api/x?token=private", {
      headers: { "x-request-id": "trace", authorization: "Bearer private" },
    });

    await expect(withLogging(handler)(request, "ctx")).resolves.toBe(response);
    expect(handler).toHaveBeenCalledWith(request, "ctx");
    expect(info).toHaveBeenCalledWith("request", {
      requestId: "trace",
      method: "GET",
      path: "/api/x",
      status: 201,
      durationMs: expect.any(Number),
    });
  });

  it("logs a 500 and rethrows without the error text", async () => {
    const info = spy();
    const error = new Error("private error");
    const wrapped = withLogging(() => {
      throw error;
    });

    await expect(
      wrapped(new Request("https://test.invalid/api/x")),
    ).rejects.toBe(error);
    expect(info).toHaveBeenCalledWith("request", {
      requestId: expect.any(String),
      method: "GET",
      path: "/api/x",
      status: 500,
      durationMs: expect.any(Number),
    });
  });
});
