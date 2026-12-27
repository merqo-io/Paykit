import type { Metadata } from "next";
import { describe, it, expect } from "vitest";

type MetadataModule = { metadata?: Metadata };

const PAGES: [string, () => Promise<MetadataModule>, string][] = [
  ["/dashboard", () => import("./dashboard/page"), "Dashboard"],
  [
    "/dashboard/bookings",
    () => import("./dashboard/bookings/page"),
    "Bookings",
  ],
  [
    "/dashboard/bookings/[id]",
    () => import("./dashboard/bookings/[id]/page"),
    "Booking",
  ],
  [
    "/dashboard/bookings/inquiries/[id]",
    () => import("./dashboard/bookings/inquiries/[id]/page"),
    "Inquiry",
  ],
  [
    "/dashboard/config",
    () => import("./dashboard/config/page"),
    "Payment setup",
  ],
  ["/dashboard/plan", () => import("./dashboard/plan/page"), "Plan"],
  ["/dashboard/profile", () => import("./dashboard/profile/page"), "Profile"],
  ["/dashboard/reports", () => import("./dashboard/reports/page"), "Reports"],
  [
    "/dashboard/transactions",
    () => import("./dashboard/transactions/page"),
    "Payments",
  ],
  ["/admin", () => import("./admin/(overview)/page"), "Admin overview"],
  ["/admin/vendors", () => import("./admin/vendors/(list)/page"), "Vendors"],
  ["/admin/vendors/[id]", () => import("./admin/vendors/[id]/page"), "Vendor"],
  ["/admin/activity", () => import("./admin/activity/page"), "Activity"],
  ["not-found", () => import("./not-found"), "Page not found"],
  ["/about", () => import("./about/page"), "About"],
  ["/faq", () => import("./faq/page"), "FAQ"],
  ["/login", () => import("./login/layout"), "Sign in"],
  [
    "/reset-password",
    () => import("./reset-password/layout"),
    "Reset password",
  ],
  ["/pay/[id]", () => import("./pay/[id]/page"), "Pay"],
  [
    "/inquire/[publicId]",
    () => import("./inquire/[publicId]/page"),
    "Send an inquiry",
  ],
  [
    "/legal/accept",
    () => import("./legal/accept/page"),
    "Accept the updated terms",
  ],
  ["/legal/terms", () => import("./legal/terms/page"), "Terms of Service"],
  ["/legal/privacy", () => import("./legal/privacy/page"), "Privacy Policy"],
];

describe("page titles", () => {
  it.each(PAGES)("%s has its own title", async (_route, load, title) => {
    const { metadata } = await load();
    expect(metadata?.title).toBe(title);
  });
});
