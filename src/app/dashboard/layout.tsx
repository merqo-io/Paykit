import type { ReactNode } from "react";
import { headers } from "next/headers";
import { accountLabel } from "@merqo/ui";
import { getVendorSession } from "@/lib/vendor-session";
import { readVendorPlan } from "@/lib/vendor-entitlement";
import { getOrCreateVendorProfile } from "@/lib/merqo-vendor-profile";
import { signOutAction } from "@/app/actions/auth";
import { SiteFooter } from "@/components/site-footer";
import { claimedTxCount } from "@/lib/transactions";
import { safeNextPath } from "@/lib/return-to";
import { REQUEST_PATH_HEADER } from "@/lib/supabase/middleware";
import {
  DashboardFestiveBackdrop,
  DashboardFestiveStrip,
  DashboardNav,
} from "./dashboard-nav";
import { LiveDashboardRail, LiveDashboardTabBar } from "./live-nav";
import { requestReadAt } from "./request-read-at";
import { WaitingProvider } from "./waiting-provider";

export default async function DashboardLayout({
  children,
}: {
  children: ReactNode;
}) {
  // Without the path, the legal gate here would drop the page's deep link.
  const requestPath = (await headers()).get(REQUEST_PATH_HEADER);
  const { supabase, user } = await getVendorSession(
    safeNextPath(requestPath) ?? undefined,
  );
  // Started before the profile reads so the tab-bar badge adds no round trip.
  const readAt = requestReadAt();
  const waitingPromise = claimedTxCount(user.id);
  const [plan, profile] = await Promise.all([
    readVendorPlan(supabase, user.id),
    getOrCreateVendorProfile(supabase, user.id, null),
  ]);

  const waiting = await waitingPromise;

  // Profile icon lives on the auth user's metadata, same as qkit/loopkit —
  // no schema change needed.
  const rawAvatar = user.user_metadata?.avatar_url;
  const avatarUrl = typeof rawAvatar === "string" ? rawAvatar : null;

  // One instant for every decoration, so the server HTML already holds them.
  const now = new Date().toISOString();

  return (
    <div className="flex min-h-screen flex-col">
      {/*
        @merqo/ui's DashboardNav renders its own <header> (sticky/border/
        padding already baked in) — this used to be paykit's own <header>
        wrapper before DashboardNav composed the shared component, but two
        <header> landmarks nested inside each other double the border/
        padding and are invalid semantics. A plain <div> keeps the one thing
        that <header> wasn't already covering (print:hidden) without adding
        a second landmark.

        `contents` is load-bearing, not decorative: the inner <header> is
        `position: sticky`, which is constrained to its containing block. A
        plain wrapper div's box IS that containing block, and it's exactly
        the header's own height, so the header would never have room to
        stick — it'd scroll away like a static element. `display: contents`
        removes the wrapper's own box from layout, so <header> becomes a
        direct child of this component's own `min-h-screen` container
        instead — the same containing block it had pre-migration, when
        paykit's own <header> was that child directly. `print:hidden` still
        wins under `@media print` since `display: none` on an ancestor
        hides descendants regardless of their own `display` value.
      */}
      <div className="contents print:hidden">
        <DashboardNav
          signOut={signOutAction}
          vendorName={accountLabel(user, profile.stall_name)}
          avatarUrl={avatarUrl}
          plan={plan ?? "free"}
          now={now}
        />
      </div>
      <DashboardFestiveStrip now={now} />
      <WaitingProvider count={waiting} readAt={readAt}>
        <div className="mx-auto flex w-full max-w-7xl flex-1">
          <LiveDashboardRail plan={plan ?? "free"} />
          {/* Bottom padding clears the fixed phone tab bar (3.5rem) and any
            anchored page action above it, plus the home-indicator inset.
            A flex column so the festive pattern can fill the room under a
            short page. */}
          <main className="flex min-w-0 flex-1 flex-col px-5 py-7 pb-[calc(5rem+env(safe-area-inset-bottom))] lg:pb-7 print:block">
            {children}
            <DashboardFestiveBackdrop now={now} />
          </main>
        </div>
        <LiveDashboardTabBar plan={plan ?? "free"} />
      </WaitingProvider>
      <div className="hidden lg:contents print:hidden">
        <SiteFooter />
      </div>
    </div>
  );
}
