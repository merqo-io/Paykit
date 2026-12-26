import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import {
  AdminActivityPage,
  parseAdminActivityParams,
  type AdminSearchParams,
} from "@merqo/ui";

import { requireAdmin } from "@/lib/admin";
import { listAudit } from "@/lib/admin-activity";
import { admin, LEGACY_ACTIONS } from "@/lib/admin-manifest";
import { STALL_NAMES_NOTICE } from "@/lib/admin-stalls";
import { loadFailed } from "@/lib/load-failed";

export const metadata: Metadata = {
  title: "Activity",
};

export const revalidate = 0;

export default async function AdminActivityLogPage({
  searchParams,
}: {
  searchParams: Promise<AdminSearchParams>;
}) {
  await requireAdmin();

  const state = parseAdminActivityParams(await searchParams, admin, {
    legacyActions: LEGACY_ACTIONS,
    vendorFilter: true,
  });
  const result = await listAudit(state).catch(loadFailed);
  const about = "Vendor, merqo and staff actions. Dates are Singapore days.";

  return (
    <AdminActivityPage
      manifest={admin}
      legacyActions={LEGACY_ACTIONS}
      state={state}
      result={result}
      vendorName={result?.vendorName}
      description={
        result?.stallNamesFailed ? `${STALL_NAMES_NOTICE} ${about}` : about
      }
      LinkComponent={Link}
      FormComponent={Form}
    />
  );
}
