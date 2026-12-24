import { test, expect } from "@playwright/test";

test.describe("auth guard", () => {
  for (const path of [
    "/dashboard",
    "/dashboard/transactions",
    "/dashboard/bookings?tab=inquiries",
  ]) {
    test(`redirects anonymous ${path} to /login`, async ({ page }) => {
      await page.goto(path);
      await expect(page).toHaveURL(/\/login\?next=/);
      const url = new URL(page.url());
      expect([...url.searchParams]).toEqual([["next", path]]);
    });
  }
});
