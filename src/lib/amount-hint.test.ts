import { describe, it, expect } from "vitest";
import { amountHint, amountHintTone } from "./amount-hint";

describe("amountHint", () => {
  it("names the result of the amount check", () => {
    expect(amountHint(true)).toBe("Amount found in screenshot");
    expect(amountHint(false)).toBe("Amount not found");
    expect(amountHint(null)).toBeNull();
  });
});

describe("amountHintTone", () => {
  it("colours a found amount as success and a missing one as warning", () => {
    expect(amountHintTone(true)).toBe("text-success");
    expect(amountHintTone(false)).toBe("text-warning");
    expect(amountHintTone(null)).toBeNull();
  });
});
