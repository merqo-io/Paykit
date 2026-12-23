"use client";

import Link from "next/link";
import { SegmentedControl } from "@merqo/ui";

import { reportsHref, type ReportTab } from "./search-params";

const TABS: { tab: ReportTab; label: string }[] = [
  { tab: "overview", label: "Overview" },
  { tab: "earnings", label: "Earnings" },
];

/** Link mode rather than client state so each tab is server-rendered and deep-linkable. */
export function ReportsTabs({ active }: { active: ReportTab }) {
  return (
    <SegmentedControl
      ariaLabel="Report sections"
      LinkComponent={Link}
      className="mb-6"
      options={TABS.map(({ tab, label }) => ({
        label,
        href: reportsHref(tab),
        selected: tab === active,
      }))}
    />
  );
}
