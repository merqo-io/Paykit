import { z } from "zod";

/** What a Home tile or list says when its read fails. */
export const LOAD_FAILED = "Could not load. Refresh to try again.";

/** Where the dashboard polls for the payments waiting to be confirmed. */
export const WAITING_PATH = "/api/dashboard/waiting";

export const waitingResponseSchema = z.object({
  count: z.number().int().nonnegative(),
  cents: z.number().int().nonnegative(),
  readAt: z.number().int().nonnegative(),
});

/**
 * Payments waiting to be confirmed, as of `readAt` (epoch ms, taken before the
 * read). `cents` is null when only the count was read.
 */
export type WaitingReading = {
  count: number;
  cents: number | null;
  readAt: number;
};

/**
 * The newer of the held reading and the next one, so a slow poll cannot bring
 * back what a later server render already replaced. A count-only reading never
 * displaces one of the same instant that also has the amount.
 */
export function newestReading(
  held: WaitingReading | null,
  next: WaitingReading,
): WaitingReading {
  if (held === null || next.readAt > held.readAt) return next;
  if (next.readAt < held.readAt) return held;
  return next.cents === null && held.cents !== null ? held : next;
}
