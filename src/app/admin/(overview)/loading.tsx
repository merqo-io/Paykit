import { AdminOverviewSkeleton } from "@merqo/ui";

/**
 * The Overview outline; Vendors and Activity bring their own, and the vendor
 * page has none so an unknown vendor still answers 404. The gated layout
 * resolves outside this boundary.
 */
export default function AdminLoading() {
  return <AdminOverviewSkeleton />;
}
