import type { AdminAttentionItem } from "@merqo/ui";

import { MS_PER_DAY } from "@/lib/utils";
import {
  ATTENTION_MIN_REFUNDS,
  ATTENTION_RATIO,
  STUCK_DAYS,
  type VendorStatus,
} from "@/lib/vendor-health";

/** Why a vendor is "Needs attention" or "Stuck", from the numbers the rule uses. */
export function attentionFor(signals: {
  status: VendorStatus;
  createdAt: string;
  confirmedCount30d: number;
  refundCount30d: number;
}): AdminAttentionItem[] {
  const { status, createdAt, confirmedCount30d, refundCount30d } = signals;
  if (status === "attention") {
    const title =
      refundCount30d >= ATTENTION_MIN_REFUNDS
        ? `${refundCount30d} refunds in the last 30 days. ${ATTENTION_MIN_REFUNDS} or more needs a look.`
        : `Refunds in the last 30 days: ${refundCount30d}, against ${confirmedCount30d} confirmed payments. That is more than ${ATTENTION_RATIO * 100}%.`;
    return [{ id: "refunds", title }];
  }
  if (status === "stuck") {
    const days = Math.floor((Date.now() - Date.parse(createdAt)) / MS_PER_DAY);
    const title =
      days >= STUCK_DAYS
        ? `No confirmed payment yet, ${days} days after setting up payments.`
        : "On the Pro plan but has no confirmed payment yet.";
    return [{ id: "no-payment", title }];
  }
  return [];
}
