import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const { exchangeCodeForSessionMock, createServerClientMock } = vi.hoisted(
  () => ({
    exchangeCodeForSessionMock: vi.fn(),
    createServerClientMock: vi.fn(),
  }),
);

vi.mock("@/lib/supabase/server", () => ({
  createServerClient: createServerClientMock,
}));

beforeEach(() => {
  exchangeCodeForSessionMock.mockReset();
  createServerClientMock.mockReset().mockResolvedValue({
    auth: { exchangeCodeForSession: exchangeCodeForSessionMock },
  });
});

const errorLog = vi.spyOn(console, "error");
const otherLogs = (["log", "info", "warn"] as const).map((method) =>
  vi.spyOn(console, method),
);

beforeEach(() => {
  errorLog.mockReset().mockImplementation(() => {});
  for (const spy of otherLogs) spy.mockReset().mockImplementation(() => {});
});

// Every path, success included: the error log is the only output allowed.
afterEach(() => {
  for (const spy of otherLogs) expect(spy).not.toHaveBeenCalled();
});

function req(url: string) {
  return new Request(url);
}

describe("GET /auth/callback", () => {
  it("redirects to /login?error=oauth when no code param is present", async () => {
    const { GET } = await import("./route");
    const res = await GET(req("http://localhost/auth/callback"));
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe(
      "http://localhost/login?error=oauth",
    );
    expect(createServerClientMock).not.toHaveBeenCalled();
  });

  it("redirects to /dashboard by default on a successful exchange", async () => {
    exchangeCodeForSessionMock.mockResolvedValue({ error: null });
    const { GET } = await import("./route");
    const res = await GET(req("http://localhost/auth/callback?code=abc"));
    expect(exchangeCodeForSessionMock).toHaveBeenCalledWith("abc");
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("http://localhost/dashboard");
  });

  it("redirects to a safe relative ?next= path on success", async () => {
    exchangeCodeForSessionMock.mockResolvedValue({ error: null });
    const { GET } = await import("./route");
    const res = await GET(
      req("http://localhost/auth/callback?code=abc&next=/settings"),
    );
    expect(res.headers.get("location")).toBe("http://localhost/settings");
  });

  it("falls back to /dashboard when ?next= is a protocol-relative open redirect (//evil.com)", async () => {
    exchangeCodeForSessionMock.mockResolvedValue({ error: null });
    const { GET } = await import("./route");
    const res = await GET(
      req("http://localhost/auth/callback?code=abc&next=//evil.com"),
    );
    expect(res.headers.get("location")).toBe("http://localhost/dashboard");
  });

  it("falls back to /dashboard when ?next= is an absolute URL", async () => {
    exchangeCodeForSessionMock.mockResolvedValue({ error: null });
    const { GET } = await import("./route");
    const res = await GET(
      req(
        "http://localhost/auth/callback?code=abc&next=" +
          encodeURIComponent("https://evil.com"),
      ),
    );
    expect(res.headers.get("location")).toBe("http://localhost/dashboard");
  });

  it.each([
    "/\t/evil.com",
    "/\n/evil.com",
    "/%2F%2Fevil.com",
    "/\\evil.com",
    "/%5Cevil.com",
  ])("falls back to /dashboard for hostile ?next= %j", async (hostile) => {
    exchangeCodeForSessionMock.mockResolvedValue({ error: null });
    const { GET } = await import("./route");
    const res = await GET(
      req(
        `http://localhost/auth/callback?code=abc&next=${encodeURIComponent(hostile)}`,
      ),
    );
    expect(res.headers.get("location")).toBe("http://localhost/dashboard");
  });

  it("keeps a double-encoded return_to inside ?next= as a same-origin path", async () => {
    exchangeCodeForSessionMock.mockResolvedValue({ error: null });
    const { GET } = await import("./route");
    const next = `/dashboard/config?return_to=${encodeURIComponent("https://qkit.merqo.io/dashboard/booths/b1/qr")}`;
    const res = await GET(
      req(
        `http://localhost/auth/callback?code=abc&next=${encodeURIComponent(next)}`,
      ),
    );
    expect(res.headers.get("location")).toBe(`http://localhost${next}`);
  });

  it("redirects to /login?error=oauth when the code exchange fails", async () => {
    exchangeCodeForSessionMock.mockResolvedValue({
      error: { message: "invalid code" },
    });
    const { GET } = await import("./route");
    const res = await GET(req("http://localhost/auth/callback?code=bad"));
    expect(res.headers.get("location")).toBe(
      "http://localhost/login?error=oauth",
    );
  });

  it("rejects an oversized authorization code without calling Supabase", async () => {
    const { GET } = await import("./route");
    const res = await GET(
      req(`http://localhost/auth/callback?code=${"a".repeat(513)}`),
    );
    expect(res.headers.get("location")).toBe(
      "http://localhost/login?error=oauth",
    );
    expect(createServerClientMock).not.toHaveBeenCalled();
  });

  it("logs nothing on a successful exchange", async () => {
    exchangeCodeForSessionMock.mockResolvedValue({ error: null });
    const { GET } = await import("./route");
    await GET(req("http://localhost/auth/callback?code=abc"));
    expect(errorLog).not.toHaveBeenCalled();
  });

  it("logs the provider error params when sign-in is rejected", async () => {
    const { GET } = await import("./route");
    const res = await GET(
      req(
        "http://localhost/auth/callback?error=access_denied&error_code=otp_expired&error_description=Link+has+expired",
      ),
    );
    expect(errorLog).toHaveBeenCalledWith("auth callback: no valid code", {
      reason: "missing code",
      error: "access_denied",
      error_code: "otp_expired",
      error_description: "Link has expired",
    });
    expect(res.headers.get("location")).toBe(
      "http://localhost/login?error=oauth",
    );
  });

  it("logs a missing code when there are no error params", async () => {
    const { GET } = await import("./route");
    await GET(req("http://localhost/auth/callback"));
    expect(errorLog).toHaveBeenCalledWith("auth callback: no valid code", {
      reason: "missing code",
      error: undefined,
      error_code: undefined,
      error_description: undefined,
    });
  });

  it.each(["", "s".repeat(513)])(
    "logs an invalid code without its value (%#)",
    async (code) => {
      const { GET } = await import("./route");
      const res = await GET(req(`http://localhost/auth/callback?code=${code}`));
      expect(errorLog).toHaveBeenCalledWith(
        "auth callback: no valid code",
        expect.objectContaining({ reason: "invalid code" }),
      );
      expect(JSON.stringify(errorLog.mock.calls)).not.toContain("sss");
      expect(res.headers.get("location")).toBe(
        "http://localhost/login?error=oauth",
      );
    },
  );

  it("logs why the code exchange failed without the code value", async () => {
    exchangeCodeForSessionMock.mockResolvedValue({
      error: {
        message: `bad code secret-code\r\nagain secret-code ${"x".repeat(300)}`,
        code: "validation_failed",
        status: 400,
        access_token: "leaked-token",
      },
    });
    const { GET } = await import("./route");
    await GET(req("http://localhost/auth/callback?code=secret-code"));
    expect(errorLog.mock.calls).toStrictEqual([
      [
        "auth callback: code exchange failed",
        {
          message: `bad code [redacted]  again [redacted] ${"x".repeat(162)}`,
          code: "validation_failed",
          status: 400,
        },
      ],
    ]);
  });

  it("strips control characters and caps long error params", async () => {
    const { GET } = await import("./route");
    const hostile = `a\r\nforged\u0000\u2028b${"x".repeat(5000)}`;
    const res = await GET(
      req(
        `http://localhost/auth/callback?error_description=${encodeURIComponent(hostile)}`,
      ),
    );
    const detail = errorLog.mock.calls[0][1] as { error_description: string };
    expect(detail.error_description).toBe(`a  forged  b${"x".repeat(188)}`);
    expect(res.headers.get("location")).toBe(
      "http://localhost/login?error=oauth",
    );
  });
});
