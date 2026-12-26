"use client";

import type { ComponentProps } from "react";
import { DashboardRail, DashboardTabBar } from "./dashboard-nav";
import { useWaitingCount } from "./waiting-provider";

type Plan = ComponentProps<typeof DashboardRail>["plan"];

export function LiveDashboardRail({ plan }: { plan: Plan }) {
  return <DashboardRail plan={plan} waitingCount={useWaitingCount()} />;
}

export function LiveDashboardTabBar({ plan }: { plan: Plan }) {
  return <DashboardTabBar plan={plan} waitingCount={useWaitingCount()} />;
}
