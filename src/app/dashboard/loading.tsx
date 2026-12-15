import { ListSkeleton, PageContainer, StatTileSkeleton } from "@merqo/ui";
import { Skeleton } from "@merqo/ui/primitives";

/**
 * Route-segment loading fallback for every /dashboard/* page. `layout.tsx`
 * (header, rail, tab bar) resolves outside this Suspense boundary, so this
 * only stands in for the content inside `<main>`. It mirrors a list page's
 * real shape (title, two stat cards, five rows) in the same `PageContainer`
 * full width as those pages, so the page does not jump when content arrives.
 * Form-width routes have their own `loading.tsx`; Home's setup state is the
 * one form-width page that falls back to this one.
 */
export default function DashboardLoading() {
  return (
    <PageContainer>
      <div className="mb-7 space-y-2" aria-hidden="true">
        <Skeleton className="h-10 w-56" />
        <Skeleton className="h-4 w-full sm:w-72" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <StatTileSkeleton />
        <StatTileSkeleton />
      </div>
      <ListSkeleton rows={5} className="mt-6" />
    </PageContainer>
  );
}
