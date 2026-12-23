import { describe, it, expect } from "vitest";
import { earningsReportToCsv } from "./earnings-csv";
import type { EarningsReport } from "./earnings-report";

function report(overrides: Partial<EarningsReport> = {}): EarningsReport {
  return {
    year: 2026,
    months: [],
    lines: [
      {
        key: "booking:b1",
        label: "Jane Tan",
        event_date: "2026-12-25",
        gross_cents: 100000,
        refunded_cents: 0,
        net_cents: 100000,
      },
    ],
    gross_cents: 100000,
    refunded_cents: 0,
    net_cents: 100000,
    ...overrides,
  };
}

describe("earningsReportToCsv", () => {
  it("renders a header, one row per line, and a total row", () => {
    const csv = earningsReportToCsv(report());
    const rows = csv.split("\n");
    expect(rows[0]).toBe(
      "Date,Customer,Revenue (SGD),Refunded (SGD),Net (SGD)",
    );
    expect(rows[1]).toBe("2026-12-25,Jane Tan,1000.00,0.00,1000.00");
    expect(rows[2]).toBe(",Total,1000.00,0.00,1000.00");
  });

  it("neutralizes a customer name that starts with a formula-triggering character", () => {
    const csv = earningsReportToCsv(
      report({
        lines: [
          {
            key: "booking:b2",
            label: "=1+1",
            event_date: "2026-12-25",
            gross_cents: 5000,
            refunded_cents: 0,
            net_cents: 5000,
          },
        ],
      }),
    );
    expect(csv).not.toContain(",=1+1,");
    expect(csv).toContain("'=1+1");
  });

  it("neutralizes +, -, and @ prefixes too", () => {
    for (const dangerous of ["+cmd", "-2+3", "@SUM(A1)"]) {
      const csv = earningsReportToCsv(
        report({
          lines: [
            {
              key: "booking:b3",
              label: dangerous,
              event_date: "2026-12-25",
              gross_cents: 5000,
              refunded_cents: 0,
              net_cents: 5000,
            },
          ],
        }),
      );
      expect(csv).toContain(`'${dangerous}`);
    }
  });

  it("quotes a customer name containing a comma", () => {
    const csv = earningsReportToCsv(
      report({
        lines: [
          {
            key: "booking:b4",
            label: "Tan, Jane",
            event_date: "2026-12-25",
            gross_cents: 5000,
            refunded_cents: 0,
            net_cents: 5000,
          },
        ],
      }),
    );
    expect(csv).toContain('"Tan, Jane"');
  });

  it("leaves an ordinary customer name untouched", () => {
    const csv = earningsReportToCsv(report());
    expect(csv).toContain("Jane Tan");
  });
});

it("quotes carriage returns so a customer cannot create a new CSV row", () => {
  const csv = earningsReportToCsv(
    report({
      lines: [
        {
          key: "b",
          label: "Name\r=1+1",
          event_date: "2026-10-08",
          gross_cents: 100,
          refunded_cents: 0,
          net_cents: 100,
        },
      ],
    }),
  );
  expect(csv).toContain('"Name\r=1+1"');
});
it.each([" \t=1+1", "\t@SUM(A1)", "\r+1"])(
  "neutralizes formula prefixes after whitespace: %s",
  (label) => {
    const csv = earningsReportToCsv(
      report({
        lines: [
          {
            key: "b",
            label,
            event_date: "2026-10-08",
            gross_cents: 100,
            refunded_cents: 0,
            net_cents: 100,
          },
        ],
      }),
    );
    expect(csv).toContain("'" + label);
  },
);

it("shows revenue, refunded and net on each line and on the total", () => {
  const amounts = {
    gross_cents: 100000,
    refunded_cents: 100000,
    net_cents: 0,
  };
  const csv = earningsReportToCsv(
    report({
      ...amounts,
      lines: [
        { key: "b", label: "Jane Tan", event_date: "2026-12-25", ...amounts },
      ],
    }),
  );
  expect(csv.split("\n").slice(1)).toEqual([
    "2026-12-25,Jane Tan,1000.00,1000.00,0.00",
    ",Total,1000.00,1000.00,0.00",
  ]);
});
