import { csvCell } from "@merqo/ui";

import type { EarningsReport } from "@/lib/earnings-report";

// csvCell only neutralises formulas at the very start; Excel also runs ones behind leading whitespace.
function textCell(value: string): string {
  return csvCell(/^\s+[=+\-@]/.test(value) ? `'${value}` : value);
}

// Amounts stay pre-formatted strings so they keep two decimals and a negative isn't quote-prefixed.
function formatDollars(cents: number): string {
  return (cents / 100).toFixed(2);
}

export function earningsReportToCsv(report: EarningsReport): string {
  const rows = [
    "Date,Customer,Revenue (SGD)",
    ...report.lines.map(
      (line) =>
        `${textCell(line.event_date)},${textCell(line.label)},${formatDollars(line.revenue_cents)}`,
    ),
    `,Total,${formatDollars(report.total_revenue_cents)}`,
  ];
  return rows.join("\n");
}
