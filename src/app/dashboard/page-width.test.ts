import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { findPageWidthViolations } from "@merqo/ui";

const DASHBOARD_DIR = __dirname;

function pageFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return pageFiles(path);
    return name === "page.tsx" || name === "loading.tsx" ? [path] : [];
  });
}

// Page width belongs to PageContainer so a page and its loading skeleton can
// never drift apart; an inner cap goes in a component file instead.
describe("dashboard page widths", () => {
  const files = pageFiles(DASHBOARD_DIR);

  it("finds the dashboard page and loading files", () => {
    expect(files.length).toBeGreaterThan(0);
  });

  it.each(files.map((f) => [relative(DASHBOARD_DIR, f), f]))(
    "%s has no max-w-* class",
    (_name, file) => {
      expect(findPageWidthViolations(readFileSync(file, "utf8"))).toEqual([]);
    },
  );
});
