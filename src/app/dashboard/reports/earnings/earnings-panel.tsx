import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { EmptyState, Money } from "@merqo/ui";
import type { EarningsReport } from "@/lib/earnings-report";
import { reportsHref } from "../search-params";
import { DownloadCsvButton } from "./download-csv-button";
import { EarningsMonthsTable, EarningsLinesTable } from "./earnings-tables";

const ARROW_CLASS =
  "inline-flex size-11 items-center justify-center rounded-lg text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";

export function EarningsPanel({
  report,
  year,
}: {
  report: EarningsReport;
  year: number;
}) {
  const isEmpty = report.lines.length === 0;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-1">
          <Link
            href={reportsHref("earnings", year - 1)}
            aria-label="Previous year"
            className={ARROW_CLASS}
          >
            <ChevronLeft aria-hidden className="size-4" />
          </Link>
          <span className="min-w-12 text-center text-sm font-semibold">
            {year}
          </span>
          <Link
            href={reportsHref("earnings", year + 1)}
            aria-label="Next year"
            className={ARROW_CLASS}
          >
            <ChevronRight aria-hidden className="size-4" />
          </Link>
        </div>
        <DownloadCsvButton report={report} />
      </div>

      <p className="text-sm text-muted-foreground">
        Revenue from confirmed payments after refunds, grouped by event date. A
        refund counts against the date of the payment it was made on. Use it as
        a record for your own bookkeeping, not as a profit figure or a tax
        filing.
      </p>

      {isEmpty ? (
        <EmptyState
          title={`No earnings in ${year}`}
          description="Confirmed payments for this year show up here, by month and by booking."
        />
      ) : (
        <>
          <div className="rounded-xl border p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Total revenue
            </p>
            <p className="mt-1 text-2xl font-semibold">
              <Money cents={report.net_cents} />
            </p>
            {report.refunded_cents > 0 && (
              <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm text-muted-foreground">
                <div className="flex gap-2">
                  <dt>Before refunds</dt>
                  <dd>
                    <Money cents={report.gross_cents} />
                  </dd>
                </div>
                <div className="flex gap-2">
                  <dt>Refunded</dt>
                  <dd>
                    <Money cents={report.refunded_cents} />
                  </dd>
                </div>
              </dl>
            )}
          </div>

          <div className="rounded-xl border">
            <EarningsMonthsTable months={report.months} />
          </div>

          <div className="rounded-xl border">
            <EarningsLinesTable lines={report.lines} />
          </div>
        </>
      )}
    </div>
  );
}
