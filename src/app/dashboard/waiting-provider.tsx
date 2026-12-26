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

type State = {
  held: WaitingReading | null;
  /** When the value stopped being trusted, as an estimated server time. */
  loss: { since: number; signedOut: boolean } | null;
};

/**
 * Takes a successful server read. Only one taken after a loss vouches for the
 * value again; a cached render from before it says nothing about now.
 */
function withRead(state: State, reading: WaitingReading): State {
  const loss =
    state.loss && reading.readAt <= state.loss.since ? state.loss : null;
  return { held: newestReading(state.held, reading), loss };
}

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
  const [{ held, loss }, setState] = useState<State>(() => ({
    held: count === null ? null : { count, cents: null, readAt },
    loss: null,
  }));
  const [seenReadAt, setSeenReadAt] = useState(readAt);
  const failures = useRef(0);
  /** The newest server instant seen, and the client's clock when it arrived. */
  const anchor = useRef({ readAt: 0, at: 0 });
  const lost = loss !== null;

  const see = useCallback((at: number) => {
    if (at > anchor.current.readAt) {
      anchor.current = { readAt: at, at: Date.now() };
    }
  }, []);
  useEffect(() => see(readAt), [readAt, see]);

  // Carried forward by elapsed client time, so it compares with a `readAt`
  // whatever the two clocks say.
  const serverNow = () =>
    anchor.current.readAt + (Date.now() - anchor.current.at);

  // A server read can end a loss, and the next one needs three failures again.
  useEffect(() => {
    if (!lost) failures.current = 0;
  }, [lost]);

  const offer = useCallback(
    (reading: WaitingReading) => {
      see(reading.readAt);
      setState((state) => withRead(state, reading));
    },
    [see],
  );

  // A server action re-renders the layout with a fresh count; taking it during
  // render shows it in the same paint as the rest of that update.
  if (readAt !== seenReadAt) {
    setSeenReadAt(readAt);
    if (count !== null) {
      setState((state) => withRead(state, { count, cents: null, readAt }));
    }
  }

  usePolling(
    async () => {
      try {
        const response = await fetch(WAITING_PATH, { cache: "no-store" });
        if (response.status === 401) {
          // Nothing will refresh the value again, so it must not look live.
          const since = serverNow();
          setState((state) => ({
            ...state,
            loss: { since, signedOut: true },
          }));
          return;
        }
        if (!response.ok) throw new Error(`status ${response.status}`);
        const reading = waitingResponseSchema.parse(await response.json());
        see(reading.readAt);
        // A poll is asked for now, so its answer is current by construction.
        setState((state) => ({
          held: newestReading(state.held, reading),
          loss: null,
        }));
        failures.current = 0;
      } catch {
        failures.current += 1;
        if (failures.current >= MAX_FAILURES) {
          const since = serverNow();
          // The first loss stands: a read taken since then is newer evidence.
          setState((state) => ({
            ...state,
            loss: state.loss ?? { since, signedOut: false },
          }));
        }
      }
    },
    { intervalMs: POLL_MS, enabled: !loss?.signedOut },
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
