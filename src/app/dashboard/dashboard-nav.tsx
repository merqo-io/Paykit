"use client";
import { Wordmark } from "@/components/landing/wordmark";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  DashboardNav as SharedDashboardNav,
  FestiveBackdrop,
  FestiveMotif,
  FestiveStrip,
  getSwitchKits,
  TierChip,
} from "@merqo/ui";
import type { SupportMessageInput } from "@/lib/schemas";
import { SUPPORT_CATEGORY_LABELS } from "@/lib/schemas";
import { submitFeedbackAction } from "@/app/actions/feedback";
import { submitSupportMessageAction } from "@/app/actions/support";
import { reopenOnboarding } from "@/app/dashboard/onboarding-actions";
import {
  isActivePath,
  isLocked,
  isMoreActive,
  navItems,
  type NavItem,
} from "@/lib/nav";
import { BottomTabBar } from "@/components/nav/bottom-tab-bar";
import { MoreSheet } from "@/components/nav/more-sheet";
import { SideRail } from "@/components/nav/side-rail";
import type { NavLinkItem } from "@/components/nav/types";

type Tier = "free" | "pro";

function toLinkItem(
  item: NavItem,
  plan: Tier,
  waitingCount: number | null,
): NavLinkItem {
  return {
    key: item.key,
    label: item.label,
    href: item.href,
    icon: item.icon,
    badge: item.key === "payments" ? (waitingCount ?? undefined) : undefined,
    badgeLabel: item.key === "payments" ? "waiting to confirm" : undefined,
    chip: isLocked(item, { plan }) ? <TierChip tier={item.tier} /> : undefined,
  };
}

/**
 * Customers read the counter screen, so it carries no decoration. It shares
 * the dashboard layout, which does not re-render on navigation, so the path is
 * read on the client; it is also right in the server HTML.
 */
function useIsPlainPage(): boolean {
  return usePathname().startsWith("/dashboard/counter/");
}

export function DashboardFestiveStrip({ now }: { now: string }) {
  return useIsPlainPage() ? null : <FestiveStrip now={now} />;
}

// The pattern bleeds to both window edges, which from `lg` would paint over the
// side rail (`w-56`, beside `main`'s `px-5`). The side margins reach from this
// box up to the top of `main`, so:
// - The clip cuts a slot for the rail that starts further above the box than any
//   page is tall. Beside the margins it runs on to the content, where a narrow
//   strip of them would otherwise show; below them it ends at the rail's border.
// - Left of the rail the pattern fades out as it does beside the content. That
//   takes one mask on the left margin and one on the pattern below the content
//   (the first child), where the rail starts at half the page less `max-w-7xl`.
const CLEAR_OF_RAIL = [
  "lg:[clip-path:polygon(-100vmax_-999999px,-15.25rem_-999999px,-15.25rem_200vmax,-1.25rem_200vmax,-1.25rem_1.75rem,0_1.75rem,0_-999999px,calc(100%+100vmax)_-999999px,calc(100%+100vmax)_200vmax,-100vmax_200vmax)]",
  "lg:[&>[data-festive-side=left]]:[mask-image:linear-gradient(to_right,black_calc(100%_-_19.25rem),transparent_calc(100%_-_16rem))]",
  "lg:[&>div:first-child]:[mask-image:linear-gradient(transparent_1.75rem,black_4rem),linear-gradient(to_right,black_calc(50%_-_44rem),transparent_calc(50%_-_40.75rem),transparent_calc(50%_-_40rem),black_0)]",
  "lg:[&>div:first-child]:[mask-composite:intersect]",
].join(" ");

export function DashboardFestiveBackdrop({ now }: { now: string }) {
  return useIsPlainPage() ? null : (
    <FestiveBackdrop now={now} className={CLEAR_OF_RAIL} />
  );
}

/** Phone tab bar plus its More sheet; lives in the layout so it never remounts on navigation. */
export function DashboardTabBar({
  plan,
  waitingCount,
}: {
  plan: Tier;
  /** Null when the count could not be read; no badge is shown. */
  waitingCount: number | null;
}) {
  const path = usePathname();
  const router = useRouter();
  const [moreOpen, setMoreOpen] = useState(false);
  const ctx = { plan };
  const isActive = (href: string) => isActivePath(path, href);
  return (
    <>
      <BottomTabBar
        items={navItems("primary", ctx).map((i) =>
          toLinkItem(i, plan, waitingCount),
        )}
        isActive={isActive}
        moreActive={isMoreActive(path, ctx)}
        moreOpen={moreOpen}
        onMoreClick={() => setMoreOpen(true)}
      />
      <MoreSheet
        open={moreOpen}
        onOpenChange={setMoreOpen}
        items={navItems("more", ctx).map((i) =>
          toLinkItem(i, plan, waitingCount),
        )}
        isActive={isActive}
        onSetupGuide={async () => {
          await reopenOnboarding();
          router.push("/dashboard");
        }}
      />
    </>
  );
}

/** Desktop left rail (`lg` and up). */
export function DashboardRail({
  plan,
  waitingCount,
}: {
  plan: Tier;
  /** Null when the count could not be read; no badge is shown. */
  waitingCount: number | null;
}) {
  const path = usePathname();
  const ctx = { plan };
  const items = [...navItems("primary", ctx), ...navItems("more", ctx)];
  return (
    <SideRail
      items={items.map((i) => toLinkItem(i, plan, waitingCount))}
      isActive={(href) => isActivePath(path, href)}
    />
  );
}

// Category list/labels for the nav's Get-help sheet.
const HELP_CATEGORIES: {
  value: SupportMessageInput["category"];
  label: string;
}[] = Object.entries(SUPPORT_CATEGORY_LABELS).map(([value, label]) => ({
  value: value as SupportMessageInput["category"],
  label,
}));

// @merqo/ui's getHelp.onSubmit types `category` as a bare `string | undefined`
// (it has no knowledge of paykit's own category literals), so narrow it back
// to SupportMessageInput["category"] by checking membership in the values
// HELP_CATEGORIES itself offers, instead of asserting the type.
const HELP_CATEGORY_VALUES: readonly string[] = HELP_CATEGORIES.map(
  (c) => c.value,
);
function isHelpCategory(
  value: string | undefined,
): value is SupportMessageInput["category"] {
  return value !== undefined && HELP_CATEGORY_VALUES.includes(value);
}

/**
 * Dashboard nav — composes `@merqo/ui`'s `DashboardNav`/`AccountMenu` for the
 * sticky header row (account dropdown only; no inline links and no burger,
 * the tab bar below `lg` and the rail from `lg` carry navigation) instead of
 * hand-rolling it. This file now owns only paykit-specific bits: the
 * wordmark, the link list, active-route logic, the tier badge,
 * and thin throw-adapting wrappers around
 * `submitFeedbackAction`/`submitSupportMessageAction` (both return a
 * `{success, error}` result rather than throwing, but the shared
 * component's `onSubmit` contract requires a promise that rejects on
 * failure so its own inline error UI can surface it).
 */
export function DashboardNav({
  signOut,
  vendorName,
  avatarUrl = null,
  plan,
  now,
}: {
  signOut: () => Promise<void>;
  vendorName: string;
  avatarUrl?: string | null;
  plan: Tier;
  /** The server's current instant, so the festive ornament is in its HTML. */
  now?: string;
}) {
  const path = usePathname();
  const plain = useIsPlainPage();
  return (
    <SharedDashboardNav
      festiveSwitch
      wordmark={
        // The ornament sits beside the link so the hover fade leaves it alone.
        <span className="relative flex shrink-0">
          <Link
            href="/dashboard"
            aria-label="PayKit dashboard home"
            className="font-display text-3xl font-semibold tracking-tight outline-none transition-opacity hover:opacity-80 focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            <Wordmark className="text-3xl" />
          </Link>
          {plain ? null : <FestiveMotif now={now} />}
        </span>
      }
      navLinks={[]}
      mobileNav="none"
      isActiveHref={(href) => isActivePath(path, href)}
      vendor={{
        name: vendorName,
        avatarUrl: avatarUrl ?? undefined,
        tier: plan,
        // AccountMenu renders only `subtitle` beside the trigger, so it carries
        // the same label as `name`.
        subtitle: vendorName,
      }}
      textSizeKey="paykit:scale:dashboard"
      signOutAction={signOut}
      tierBadge={<TierChip tier={plan} />}
      showPlanItem
      extraLink={{ href: "/dashboard/config", label: "Payment setup" }}
      switchKits={getSwitchKits("paykit")}
      getHelp={{
        type: "form",
        onSubmit: async ({ message, category }) => {
          const res = await submitSupportMessageAction({
            category: isHelpCategory(category) ? category : "other",
            body: message,
          });
          if (!res.success) throw new Error(res.error);
        },
        categories: HELP_CATEGORIES,
      }}
      onFeedbackSubmit={async ({ message, nps }) => {
        const res = await submitFeedbackAction({
          nps: nps ?? 0,
          message: message.trim() || undefined,
        });
        if (!res.success) throw new Error(res.error);
      }}
      feedbackSource="vendor"
      feedbackMetric="nps"
      showNps
    />
  );
}
