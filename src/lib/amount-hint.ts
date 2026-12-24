/** The line shown beside a payment screenshot, or null when the check had no answer. */
export function amountHint(match: boolean | null): string | null {
  if (match === true) return "Amount found in screenshot";
  if (match === false) return "Amount not found";
  return null;
}

/**
 * The text colour for that line: success when the amount was found, warning
 * when it was not, so a vendor glancing at a phone sees which one it is
 * before reading the words. Null when there is no line to colour.
 */
export function amountHintTone(match: boolean | null): string | null {
  if (match === true) return "text-success";
  if (match === false) return "text-warning";
  return null;
}

/** Shown when the reused-screenshot check could not run, so its silence is not read as a pass. */
export const DUPLICATE_UNCHECKED_WARNING =
  "We couldn't check whether this screenshot was used before.";
