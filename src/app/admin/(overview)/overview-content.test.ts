import { describe, expect, it } from "vitest";

import { changeText } from "./overview-content";

const week = { days: 7, noun: "confirmed payments" };

describe("changeText", () => {
  it("gives no percentage without prior data", () => {
    expect(changeText(4, 0, week)).toBe(
      "No confirmed payments in the 7 days before",
    );
    expect(changeText(0, 0, week)).toBe(
      "No confirmed payments in the 7 days before",
    );
  });

  it("says the direction in words", () => {
    expect(changeText(9, 8, week)).toBe("Up 13% on the 7 days before");
    expect(changeText(6, 8, week)).toBe("Down 25% on the 7 days before");
    expect(changeText(0, 8, week)).toBe("Down 100% on the 7 days before");
    expect(changeText(8, 8, week)).toBe("Same as the 7 days before");
    expect(changeText(1001, 1000, week)).toBe(
      "Up less than 1% on the 7 days before",
    );
  });
});
