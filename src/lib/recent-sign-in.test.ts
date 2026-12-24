import { describe, expect, it } from "vitest";
import { isRecentSignIn } from "./recent-sign-in";

const NOW = 1_800_000_000_000;
const at = (secondsAgo: number, method = "password") => ({
  method,
  timestamp: NOW / 1000 - secondsAgo,
});

describe("isRecentSignIn", () => {
  it.each([
    ["a sign-in 15 minutes old", [at(900)]],
    ["the newest of several, wherever it sits", [at(86400), at(60, "totp")]],
    ["a small clock skew", [at(-30)]],
  ])("accepts %s", (_, amr) => {
    expect(isRecentSignIn(amr, NOW)).toBe(true);
  });

  it.each([
    ["an older sign-in", [at(901)]],
    ["a time in the future", [at(-3600)]],
    ["a token refresh", [at(0, "token_refresh")]],
    ["an anonymous entry", [at(0, "anonymous")]],
    ["no claim", undefined],
    ["a claim that is not a list", "password"],
    ["entries without a numeric time", ["password", { timestamp: "now" }]],
    ["an empty list", []],
  ])("rejects %s", (_, amr) => {
    expect(isRecentSignIn(amr, NOW)).toBe(false);
  });
});
