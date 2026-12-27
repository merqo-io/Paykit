import type { TxStatus } from "@/lib/types";

/** API status values are unchanged; only the displayed wording differs. */
export const TX_STATUS_LABELS: Record<TxStatus, string> = {
  pending: "Awaiting payment",
  claimed: "Marked paid",
  confirmed: "Received",
};
