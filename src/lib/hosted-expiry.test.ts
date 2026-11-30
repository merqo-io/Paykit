import { describe, it, expect } from "vitest";
import { isHostedExpired } from "@/lib/hosted-expiry";

describe("isHostedExpired", () => {
  const NOW = Date.parse("2026-12-01T10:00:00Z");

  it.each([
    ["pending and past", "pending", "2026-12-01T09:59:59Z", true],
    ["pending and exactly now", "pending", "2026-12-01T10:00:00Z", true],
    ["pending and in the future", "pending", "2026-12-01T10:00:01Z", false],
    ["pending with no limit", "pending", null, false],
    ["claimed and past", "claimed", "2026-12-01T09:00:00Z", false],
    ["confirmed and past", "confirmed", "2026-12-01T09:00:00Z", false],
    ["pending with an unreadable time", "pending", "soon", false],
  ] as const)("%s", (_name, status, expiresAt, expected) => {
    expect(isHostedExpired(status, expiresAt, NOW)).toBe(expected);
  });
});
