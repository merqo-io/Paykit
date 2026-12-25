"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { usePolling } from "@merqo/ui";
import {
  newestReading,
  WAITING_PATH,
  waitingResponseSchema,
  type WaitingReading,
} from "./waiting-reading";

const POLL_MS = 30_000;
/** Failed polls in a row before the held value stops being trusted. */
const MAX_FAILURES = 3;

type Waiting = {
  held: WaitingReading | null;
  /** True once polling can no longer vouch for the held value. */
  lost: boolean;
  offer: (reading: WaitingReading) => void;
};

const WaitingContext = createContext<Waiting | null>(null);

/**
 * The dashboard's one poller for payments waiting to be confirmed. The layout
 * does not re-render on navigation, so without it the badge and the Home tile
 * only change on a full reload.
 */
export function WaitingProvider({
  count,
  readAt,
  children,
}: {
  /** The layout's server read; null when it failed. */
  count: number | null;
  readAt: number;
  children: ReactNode;
}) {
  const [held, setHeld] = useState<WaitingReading | null>(() =>
    count === null ? null : { count, cents: null, readAt },
  );
  const [seenReadAt, setSeenReadAt] = useState(readAt);
  const [lost, setLost] = useState(false);
  const [signedOut, setSignedOut] = useState(false);
  const failures = useRef(0);

  const offer = useCallback((reading: WaitingReading) => {
    setHeld((current) => newestReading(current, reading));
  }, []);

  // A server action re-renders the layout with a fresh count; taking it during
  // render shows it in the same paint as the rest of that update.
  if (readAt !== seenReadAt) {
    setSeenReadAt(readAt);
    if (count !== null) offer({ count, cents: null, readAt });
  }

  usePolling(
    async () => {
      try {
        const response = await fetch(WAITING_PATH, { cache: "no-store" });
        if (response.status === 401) {
          // Nothing will refresh the value again, so it must not look live.
          setSignedOut(true);
          setLost(true);
          return;
        }
        if (!response.ok) throw new Error(`status ${response.status}`);
        offer(waitingResponseSchema.parse(await response.json()));
        failures.current = 0;
        setLost(false);
      } catch {
        failures.current += 1;
        if (failures.current >= MAX_FAILURES) setLost(true);
      }
    },
    { intervalMs: POLL_MS, enabled: !signedOut },
  );

  const shown = lost ? null : (held?.count ?? null);
  const [spoken, setSpoken] = useState({ count: shown, message: "" });
  // Compared with the last known count, so an outage in between announces
  // nothing on its own.
  if (shown !== null && shown !== spoken.count) {
    const rose = spoken.count !== null && shown > spoken.count;
    const noun = shown === 1 ? "payment" : "payments";
    setSpoken({
      count: shown,
      message: rose ? `${shown} ${noun} waiting to confirm` : "",
    });
  }

  const value = useMemo(() => ({ held, lost, offer }), [held, lost, offer]);

  return (
    <WaitingContext value={value}>
      {children}
      <p role="status" className="sr-only">
        {spoken.message}
      </p>
    </WaitingContext>
  );
}

/** The count for the nav badges; null when unknown, never zero for unknown. */
export function useWaitingCount(): number | null {
  const waiting = useContext(WaitingContext);
  if (!waiting || waiting.lost) return null;
  return waiting.held?.count ?? null;
}

/**
 * The count and amount Home shows: its own server read or the provider's,
 * whichever is newer. A null field is unknown.
 */
export function useHomeWaiting(
  count: number | null,
  cents: number | null,
  readAt: number,
): { count: number | null; cents: number | null } {
  const waiting = useContext(WaitingContext);
  const offer = waiting?.offer;

  // Home's read counts for the badges too: navigating here does not re-render
  // the layout. A failed read says nothing, so it is not offered.
  useEffect(() => {
    if (count !== null) offer?.({ count, cents, readAt });
  }, [offer, count, cents, readAt]);

  if (waiting?.lost) return { count: null, cents: null };
  const held = waiting?.held;
  if (!held || readAt >= held.readAt) return { count, cents };
  return {
    count: held.count,
    cents: held.count === 0 ? 0 : held.cents,
  };
}
