import { csvCell } from "@merqo/ui";

import type { EarningsAmounts, EarningsReport } from "@/lib/earnings-report";

// csvCell only neutralises formulas at the very start; Excel also runs ones behind leading whitespace.
function textCell(value: string): string {
  return csvCell(/^\s+[=+\-@]/.test(value) ? `'${value}` : value);
}

// Amounts stay pre-formatted strings so they keep two decimals and a negative isn't quote-prefixed.
function formatDollars(cents: number): string {
  return (cents / 100).toFixed(2);
}

function amountCells(amounts: EarningsAmounts): string {
  return [amounts.gross_cents, amounts.refunded_cents, amounts.net_cents]
    .map(formatDollars)
    .join(",");
}

export function earningsReportToCsv(report: EarningsReport): string {
  const rows = [
    "Date,Customer,Revenue (SGD),Refunded (SGD),Net (SGD)",
    ...report.lines.map(
      (line) =>
        `${textCell(line.event_date)},${textCell(line.label)},${amountCells(line)}`,
    ),
    `,Total,${amountCells(report)}`,
  ];
  return rows.join("\n");
}
