import { describe, it, expect, vi, beforeEach } from "vitest";

const {
  getVendorSession,
  allowTelegramLink,
  mintTelegramDeepLink,
  unlinkTelegram,
  allowTelegramTest,
  sendTelegramTest,
} = vi.hoisted(() => ({
  allowTelegramTest: vi.fn(),
  sendTelegramTest: vi.fn(),
  getVendorSession: vi.fn(),
  allowTelegramLink: vi.fn(),
  mintTelegramDeepLink: vi.fn(),
  unlinkTelegram: vi.fn(),
}));
vi.mock("@/lib/vendor-session", () => ({ getVendorSession }));
vi.mock("@/lib/vendor-telegram", () => ({
  allowTelegramLink,
  mintTelegramDeepLink,
  unlinkTelegram,
  allowTelegramTest,
  sendTelegramTest,
}));
vi.mock("@merqo/ui", () => ({ qrSvg: async () => "<svg/>" }));

import {
  connectTelegram,
  disconnectTelegram,
  sendTestTelegram,
} from "./telegram-actions";

beforeEach(() => {
  vi.clearAllMocks();
  getVendorSession.mockResolvedValue({ user: { id: "v1" } });
  allowTelegramLink.mockResolvedValue(true);
  mintTelegramDeepLink.mockResolvedValue("https://t.me/bot?start=t");
  unlinkTelegram.mockResolvedValue(true);
  allowTelegramTest.mockResolvedValue(true);
  sendTelegramTest.mockResolvedValue("sent");
});

describe("signed out", () => {
  it("neither mints nor unlinks", async () => {
    getVendorSession.mockRejectedValue(new Error("NEXT_REDIRECT"));
    await expect(connectTelegram()).rejects.toThrow("NEXT_REDIRECT");
    await expect(disconnectTelegram()).rejects.toThrow("NEXT_REDIRECT");
    expect(mintTelegramDeepLink).not.toHaveBeenCalled();
    expect(unlinkTelegram).not.toHaveBeenCalled();
  });
});

describe("connectTelegram", () => {
  it("returns the session vendor's link and its QR", async () => {
    expect(await connectTelegram()).toEqual({
      success: true,
      deepLink: "https://t.me/bot?start=t",
      qrSvgMarkup: "<svg/>",
    });
    expect(mintTelegramDeepLink).toHaveBeenCalledExactlyOnceWith("v1");
    expect(allowTelegramLink).toHaveBeenCalledWith("v1");
  });

  it("is rate limited before merqo is asked", async () => {
    allowTelegramLink.mockResolvedValue(false);
    expect((await connectTelegram()).success).toBe(false);
    expect(mintTelegramDeepLink).not.toHaveBeenCalled();
  });

  it("fails when no token can be made", async () => {
    mintTelegramDeepLink.mockResolvedValue(null);
    expect((await connectTelegram()).success).toBe(false);
  });
});

describe("disconnectTelegram", () => {
  it("unlinks the session vendor", async () => {
    expect((await disconnectTelegram()).success).toBe(true);
    expect(unlinkTelegram).toHaveBeenCalledExactlyOnceWith("v1");
  });

  it("reports a failed unlink", async () => {
    unlinkTelegram.mockResolvedValue(false);
    expect((await disconnectTelegram()).success).toBe(false);
  });
});

describe("sendTestTelegram", () => {
  it("sends nothing when signed out", async () => {
    getVendorSession.mockRejectedValue(new Error("NEXT_REDIRECT"));
    await expect(sendTestTelegram()).rejects.toThrow("NEXT_REDIRECT");
    expect(sendTelegramTest).not.toHaveBeenCalled();
  });

  it("is rate limited before merqo is asked", async () => {
    allowTelegramTest.mockResolvedValue(false);
    expect(await sendTestTelegram()).toEqual({
      success: false,
      error: "Too many test messages. Try again in an hour.",
    });
    expect(sendTelegramTest).not.toHaveBeenCalled();
  });

  it.each(["sent", "not_linked", "failed"])(
    "reports %s for the session vendor",
    async (result) => {
      sendTelegramTest.mockResolvedValue(result);
      expect(await sendTestTelegram()).toEqual({ success: true, result });
      expect(sendTelegramTest).toHaveBeenCalledExactlyOnceWith("v1");
      expect(allowTelegramTest).toHaveBeenCalledWith("v1");
    },
  );
});
