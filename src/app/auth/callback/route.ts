import { NextResponse } from "next/server";
import { z } from "zod";
import { createServerClient } from "@/lib/supabase/server";
import { authCallbackQuerySchema } from "@/lib/schemas";
import { safeNextPath } from "@/lib/return-to";

// The endpoint is public, so anything logged from it is attacker-controlled:
// drop line breaks and other invisible characters (log forging) and cap the size.
const logValueSchema = z
  .string()
  .transform((value) =>
    value.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, " ").slice(0, 200),
  )
  .optional()
  .catch(undefined);

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const query = authCallbackQuerySchema.safeParse({
    code: searchParams.get("code") ?? undefined,
  });

  // Where to land after the session is established. Both OAuth sign-in and the
  // password-recovery link route through here; recovery passes ?next=/reset-password.
  // Only a same-origin relative path is accepted, so the param can't be an open
  // redirect; anything else goes to the dashboard.
  const safeNext = safeNextPath(searchParams.get("next")) ?? "/dashboard";

  if (!query.success) {
    // A rejected sign-in arrives here with error params instead of a code. The
    // browser only sees a generic error, so this log is the one record of why.
    console.error("auth callback: no valid code", {
      reason: searchParams.has("code") ? "invalid code" : "missing code",
      error: logValueSchema.parse(searchParams.get("error") ?? undefined),
      error_code: logValueSchema.parse(
        searchParams.get("error_code") ?? undefined,
      ),
      error_description: logValueSchema.parse(
        searchParams.get("error_description") ?? undefined,
      ),
    });
    return NextResponse.redirect(`${origin}/login?error=oauth`);
  }

  const supabase = await createServerClient();
  const { error } = await supabase.auth.exchangeCodeForSession(query.data.code);
  if (error) {
    console.error("auth callback: code exchange failed", {
      // Redacted before capping, so truncation can't leave part of the code behind.
      message: logValueSchema.parse(
        error.message.replaceAll(query.data.code, "[redacted]"),
      ),
      code: error.code,
      status: error.status,
    });
    return NextResponse.redirect(`${origin}/login?error=oauth`);
  }

  return NextResponse.redirect(`${origin}${safeNext}`);
}
