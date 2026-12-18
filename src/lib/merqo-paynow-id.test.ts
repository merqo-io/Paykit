import { describe, it, expect } from "vitest";
import {
  normalizeMobile,
  normalizeUen,
  paynowIdFromConfig,
} from "@/lib/merqo-paynow-id";

describe("normalizeUen", () => {
  it("trims, strips inner spaces and uppercases", () => {
    expect(normalizeUen("  201912345a  ")).toBe("201912345A");
    expect(normalizeUen("t12 ll 0001 a")).toBe("T12LL0001A");
  });
  it("returns null for empty or missing", () => {
    expect(normalizeUen("   ")).toBeNull();
    expect(normalizeUen(null)).toBeNull();
  });
});

describe("normalizeMobile", () => {
  it("keeps digits and drops the 65 country code", () => {
    expect(normalizeMobile("+65 9123 4567")).toBe("91234567");
    expect(normalizeMobile("6591234567")).toBe("91234567");
    expect(normalizeMobile("91234567")).toBe("91234567");
  });
  it("returns null for junk", () => {
    expect(normalizeMobile("abc")).toBeNull();
    expect(normalizeMobile("12345")).toBeNull();
    expect(normalizeMobile("1234567890")).toBeNull();
    expect(normalizeMobile(null)).toBeNull();
  });
});

describe("paynowIdFromConfig", () => {
  it("is null without a config row", () => {
    expect(paynowIdFromConfig(null)).toBeNull();
  });
  it("normalizes whichever proxy is set", () => {
    expect(paynowIdFromConfig({ uen: "53 abc", mobile: null })).toEqual({
      uen: "53ABC",
      mobile: null,
    });
    expect(paynowIdFromConfig({ uen: null, mobile: "+65 9123 4567" })).toEqual({
      uen: null,
      mobile: "91234567",
    });
  });
});
