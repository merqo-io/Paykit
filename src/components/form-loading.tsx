import { PageContainer } from "@merqo/ui";
import { Skeleton } from "@merqo/ui/primitives";

/**
 * Loading fallback for single-record and settings pages. Uses the same
 * `PageContainer` form width as those pages so the skeleton does not jump
 * when content arrives.
 */
export function FormLoading() {
  return (
    <PageContainer width="form">
      <div className="mb-7 space-y-2" aria-hidden="true">
        <Skeleton className="h-10 w-56" />
        <Skeleton className="h-4 w-72 max-w-full" />
      </div>
      <Skeleton className="h-64 w-full" aria-hidden="true" />
    </PageContainer>
  );
}
