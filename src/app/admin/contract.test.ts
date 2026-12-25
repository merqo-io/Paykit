import path from "node:path";

import { checkAdminContract } from "@merqo/ui/testing";
import { expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ usePathname: () => "/admin" }));

import { ADMIN_TABS } from "@/app/admin/admin-chrome";
import { admin } from "@/lib/admin-manifest";

it("meets the admin portal standard", () => {
  expect(
    checkAdminContract({
      manifest: admin,
      tabs: ADMIN_TABS,
      adminDir: path.resolve(process.cwd(), "src/app/admin"),
    }),
  ).toEqual([]);
});
