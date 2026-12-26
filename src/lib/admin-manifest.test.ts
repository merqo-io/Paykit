import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { LEGACY_ACTIONS } from "./admin-manifest";

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

const NAMES = LEGACY_ACTIONS.map((action) => action.name);

describe("LEGACY_ACTIONS", () => {
  // An action missing from the list would not appear in the activity log's
  // action filter, so a new `recordAudit` call must add its label.
  it("covers every action string passed to recordAudit", () => {
    const used = new Set<string>();
    for (const file of sourceFiles(join(process.cwd(), "src"))) {
      const text = readFileSync(file, "utf-8");
      for (const m of text.matchAll(/recordAudit\([\w.]+, "(\w+)"/g)) {
        used.add(m[1]);
      }
    }
    expect(used.size).toBeGreaterThan(0);
    expect([...used].filter((a) => !NAMES.includes(a))).toEqual([]);
  });

  it("keeps the retired plan and pricing actions, each with a readable label", () => {
    expect(NAMES).toEqual(
      expect.arrayContaining(["set_vendor_plan", "set_pricing"]),
    );
    for (const { name, label } of LEGACY_ACTIONS) {
      expect(label).not.toBe(name);
      expect(label.trim()).not.toBe("");
    }
  });
});
