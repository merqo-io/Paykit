import { describe, expect, it } from "vitest";
import {
  computeVendorMetrics,
  vendorMetricsWindow,
} from "@/lib/merqo-vendor-metrics";

// Half past midnight in Singapore, while UTC is still on the previous day.
const NOW = new Date("2026-12-22T16:30:00.000Z");

describe("vendorMetricsWindow", () => {
  it("covers today and the six Singapore days before it on Pro", () => {
    expect(vendorMetricsWindow("pro", NOW)).toEqual({
      startIso: "2026-12-16T16:00:00.000Z",
      endIso: "2026-12-23T16:00:00.000Z",
    });
  });

  it("covers only the Singapore today on Free", () => {
    expect(vendorMetricsWindow("free", NOW)).toEqual({
      startIso: "2026-12-22T16:00:00.000Z",
      endIso: "2026-12-23T16:00:00.000Z",
    });
  });
});

describe("computeVendorMetrics", () => {
  const payments = [
    { id: "a", amount_cents: 1000 },
    { id: "b", amount_cents: 500 },
  ];
  const values = (refunded: number[]) =>
    computeVendorMetrics({
      plan: "pro",
      payments,
      refunds: refunded.map((cents) => ({
        transaction_id: "a",
        refunded_amount_cents: cents,
      })),
      waitingCount: 3,
    }).map((m) => m.value);

  it("subtracts a partial refund and keeps the payment counted", () => {
    expect(values([250])).toEqual(["S$12.50", "2", "3"]);
  });

  it("subtracts a full refund and keeps the payment counted", () => {
    expect(values([600, 400])).toEqual(["S$5.00", "2", "3"]);
  });
});
