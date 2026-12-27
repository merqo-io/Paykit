import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  adminActivityHref,
  AdminVendorPage,
  Timestamp,
  type AdminKeyFact,
} from "@merqo/ui";

import { PaymentsPanel } from "@/app/admin/vendors/[id]/vendor-panels";
import { requireAdmin } from "@/lib/admin";
import { loadVendor, type VendorDetail } from "@/lib/admin-data";
import { admin, LEGACY_ACTIONS } from "@/lib/admin-manifest";
import { STALL_NAMES_NOTICE } from "@/lib/admin-stalls";
import { loadFailed } from "@/lib/load-failed";

export const metadata: Metadata = {
  title: "Vendor",
};

export const revalidate = 0;

const KIND_LABELS: Record<VendorDetail["kind"], string> = {
  paynow: "PayNow",
  pointer: "Payment link or QR",
};

function keyFacts(vendor: VendorDetail): AdminKeyFact[] {
  const method = KIND_LABELS[vendor.kind];
  return [
    {
      label: "Payment method",
      value: vendor.payeeName ? `${method}, ${vendor.payeeName}` : method,
    },
    { label: "Plan", value: vendor.plan === "pro" ? "Pro" : "Free" },
    {
      label: "Joined",
      value: <Timestamp value={vendor.createdAt} variant="date" />,
    },
    {
      label: "Confirmed payments",
      value: `${vendor.confirmedCount} in total, ${vendor.confirmedCount30d} in the last 30 days`,
    },
    { label: "Refunds, last 30 days", value: vendor.refundCount30d },
    {
      label: "Last confirmed payment",
      value: vendor.lastConfirmedAt ? (
        <Timestamp value={vendor.lastConfirmedAt} variant="datetime" />
      ) : (
        "None yet"
      ),
    },
  ];
}

function vendorPanels(vendor: VendorDetail) {
  const payments = {
    title: "Recent payments",
    content: <PaymentsPanel payments={vendor.payments} />,
  };
  // The shared page has no description slot, and all six facts are taken.
  if (!vendor.stallNamesFailed) return [payments];
  const notice = {
    title: "Stall name",
    content: <p role="status">{STALL_NAMES_NOTICE}</p>,
  };
  return [notice, payments];
}

export default async function AdminVendorDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireAdmin();

  const { id } = await params;
  const vendor = await loadVendor(id).catch(loadFailed);
  if (vendor === undefined) notFound();

  return (
    <AdminVendorPage
      manifest={admin}
      legacyActions={LEGACY_ACTIONS}
      vendor={vendor && { ...vendor, facts: keyFacts(vendor) }}
      panels={vendor ? vendorPanels(vendor) : []}
      activityHref={adminActivityHref("/admin/activity", {
        action: null,
        from: null,
        to: null,
        page: 1,
        vendor: id,
      })}
      LinkComponent={Link}
    />
  );
}
