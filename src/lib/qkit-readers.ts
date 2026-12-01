// Only qkit reads vendor payout details and booking status; other kit keys must not.
export const QKIT_READER_KITS: ReadonlySet<string> = new Set(["qkit"]);
