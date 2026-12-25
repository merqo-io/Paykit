import { NextResponse } from "next/server";
import { createServerClient } from "@/lib/supabase/server";
import { claimedTxSummary } from "@/lib/transactions";

const NO_STORE = { "Cache-Control": "private, no-store" };

function reply(body: object, status = 200) {
  return NextResponse.json(body, { status, headers: NO_STORE });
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
  } = await supabase.auth.getUser();
  if (!user) return reply({ error: "unauthorized" }, 401);

  const readAt = Date.now();
  const summary = await claimedTxSummary(user.id);
  if (!summary) return reply({ error: "unavailable" }, 503);
  return reply({ ...summary, readAt });
}
