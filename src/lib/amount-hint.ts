/** The line shown beside a payment screenshot, or null when the check had no answer. */
export function amountHint(match: boolean | null): string | null {
  if (match === true) return "Amount found in screenshot";
  if (match === false) return "Amount not found";
  return null;
}
