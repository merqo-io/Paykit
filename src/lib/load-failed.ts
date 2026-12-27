import { unstable_rethrow } from "next/navigation";

/** A page's catch for a failed load, letting Next's `notFound` and redirects through. */
export function loadFailed(error: unknown): null {
  unstable_rethrow(error);
  console.error(
    "admin load failed",
    error instanceof Error ? error.message : "Unexpected failure",
  );
  return null;
}
