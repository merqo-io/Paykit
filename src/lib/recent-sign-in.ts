import type { createServerClient } from "@/lib/supabase/server";

type SessionClient = Awaited<ReturnType<typeof createServerClient>>;

// The same window and rules as paykit.has_recent_sign_in() in the database,
// which is the authority; this only decides what the vendor is shown.
const RECENT_SECONDS = 15 * 60;
const CLOCK_SKEW_SECONDS = 60;
// Primary sign-ins only: a stolen session can enrol its own second factor.
const SIGN_IN_METHODS = new Set([
  "password",
  "oauth",
  "otp",
  "magiclink",
  "recovery",
  "sso/saml",
]);

function signInTime(entry: unknown): number | null {
  if (typeof entry !== "object" || entry === null) return null;
  const { method, timestamp } = entry as {
    method?: unknown;
    timestamp?: unknown;
  };
  if (typeof timestamp !== "number") return null;
  return typeof method === "string" && SIGN_IN_METHODS.has(method)
    ? timestamp
    : null;
}

export function isRecentSignIn(amr: unknown, nowMs = Date.now()): boolean {
  if (!Array.isArray(amr)) return false;
  const times = amr.map(signInTime).filter((time) => time !== null);
  if (times.length === 0) return false;
  const age = nowMs / 1000 - Math.max(...times);
  return age <= RECENT_SECONDS && age >= -CLOCK_SKEW_SECONDS;
}

/** Reads verified claims. Anything unreadable counts as not recent. */
export async function hasRecentSignIn(
  supabase: SessionClient,
): Promise<boolean> {
  try {
    const { data } = await supabase.auth.getClaims();
    return isRecentSignIn(data?.claims.amr);
  } catch {
    return false;
  }
}
