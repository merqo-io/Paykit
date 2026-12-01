"use client";

import { downloadCsv } from "@merqo/ui";
import { Button } from "@merqo/ui/primitives";

import { earningsReportToCsv } from "@/lib/earnings-csv";
import type { EarningsReport } from "@/lib/earnings-report";

export function DownloadCsvButton({ report }: { report: EarningsReport }) {
  function onClick() {
    downloadCsv(
      `paykit-earnings-${report.year}.csv`,
      earningsReportToCsv(report),
    );
  }

  return (
    <Button variant="outline" size="sm" onClick={onClick}>
      Download CSV
    </Button>
  );
}
