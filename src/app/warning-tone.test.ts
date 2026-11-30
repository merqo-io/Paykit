import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(__dirname, "..", "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");

describe("warning tone", () => {
  const css = read("src/app/globals.css");

  it("declares --warning for both themes and maps it into the theme", () => {
    expect(css).toMatch(/:root\s*{[\s\S]*?--warning:/);
    expect(css).toMatch(/\.dark\s*{[\s\S]*?--warning:/);
    expect(css).toContain("--color-warning: var(--warning);");
  });

  it.each([
    "src/app/dashboard/bookings/booking-badges.tsx",
    "src/app/dashboard/bookings/inquiry-badges.tsx",
    "src/app/dashboard/config/payment-config-form.tsx",
  ])("%s uses no palette amber", (file) => {
    expect(read(file)).not.toMatch(/\b(amber|yellow)-\d/);
  });
});

describe("shared primitives", () => {
  it("has no local copy of the shared RadioGroup", () => {
    expect(existsSync(join(root, "src/components/ui/radio-group.tsx"))).toBe(
      false,
    );
  });
});
