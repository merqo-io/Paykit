import { expect, it, vi } from "vitest";
import { withLogging } from "./with-logging";

it("logs a 500 without query, header or error text, then rethrows", async () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const error = new Error("private error");
  const request = new Request("https://test.invalid/api/x?token=private", {
    headers: { "x-request-id": "trace", authorization: "Bearer private" },
  });
  const wrapped = withLogging(() => {
    throw error;
  });

  await expect(wrapped(request)).rejects.toBe(error);
  expect(warn.mock.calls).toEqual([
    [
      "request",
      {
        requestId: "trace",
        method: "GET",
        path: "/api/x",
        status: 500,
        durationMs: expect.any(Number),
      },
    ],
  ]);
});
