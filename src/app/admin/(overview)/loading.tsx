import { StatTileSkeleton } from "@merqo/ui";
import { Skeleton } from "@merqo/ui/primitives";

/**
 * The Overview outline; Vendors and Activity bring their own, and the vendor
 * page has none so an unknown vendor still answers 404. The gated layout
 * resolves outside this boundary. Each admin page renders its own `<main>`, so
 * the skeleton keeps that landmark; the shared tile skeletons carry the busy
 * status.
 */
export default function AdminLoading() {
  return (
    <main className="mx-auto w-full max-w-5xl space-y-8 px-5 py-7">
      <div className="space-y-2" aria-hidden="true">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-10 w-72" />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <StatTileSkeleton className="col-span-2 lg:col-span-1" />
        <StatTileSkeleton />
        <StatTileSkeleton />
        <StatTileSkeleton />
        <StatTileSkeleton />
      </div>
    </main>
  );
}
