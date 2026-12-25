import { NextResponse } from "next/server";
import { createServerClient } from "@/lib/supabase/server";
import { claimedTxSummary } from "@/lib/transactions";

const NO_STORE = { "Cache-Control": "private, no-store" };

function reply(body: object, status = 200) {
  return NextResponse.json(body, { status, headers: NO_STORE });
}

/** No answer, a rate limit or a server fault: nothing is known about the session. */
function isTransient(status: number | undefined): boolean {
  return !status || status === 429 || status >= 500;
}

/**
 * The signed-in vendor's payments waiting to be confirmed, polled by the
 * dashboard. The vendor is the session's and nothing is taken from the request.
 * It sits outside /dashboard so a signed-out poll gets this 401, not the
 * proxy's redirect to the login page.
 */
export async function GET() {
  const supabase = await createServerClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  // A 401 ends the dashboard's polling, so a passing auth outage must not be one.
  if (error && isTransient(error.status)) {
    return reply({ error: "unavailable" }, 503);
  }
  if (!user) return reply({ error: "unauthorized" }, 401);

  const readAt = Date.now();
  const summary = await claimedTxSummary(user.id);
  if (!summary) return reply({ error: "unavailable" }, 503);
  return reply({ ...summary, readAt });
}
