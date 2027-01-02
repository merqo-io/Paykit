import { NextResponse } from "next/server";
import {
  toStatusResponse,
  vendorDecisionRequestSchema,
  type VendorDecisionRequest,
} from "@/lib/api-schemas";
import {
  runTransition,
  type BodyRead,
  type TransitionContext,
} from "@/lib/payment-transition";
import { rateLimit } from "@/lib/rate-limit";
import { decideTransaction } from "@/lib/vendor-transition";
import { withLogging } from "@/lib/with-logging";

const fail = (error: string, status: number) =>
  NextResponse.json({ error }, { status });

async function readBody(
  request: Request,
): Promise<BodyRead<VendorDecisionRequest>> {
  const parsed = vendorDecisionRequestSchema.safeParse(
    await request.json().catch(() => null),
  );
  return parsed.success
    ? { ok: true, body: parsed.data }
    : { ok: false, error: "Invalid request body", status: 400 };
}

/** Another vendor's row answers like an unknown id, so a kit cannot probe who
 *  owns it. The database returns uuids in lowercase. */
async function apply({
  supabase,
  kitSlug,
  current,
  body,
}: TransitionContext<VendorDecisionRequest>): Promise<Response> {
  if (current.vendor_id !== body.vendor_id.toLowerCase())
    return fail("Not found", 404);

  const result = await decideTransaction(supabase, current, body.decision, {
    by: "vendor_kit",
    scope: { column: "kit_slug", value: kitSlug },
  });
  switch (result.status) {
    case "ok":
      return NextResponse.json(toStatusResponse(result.row));
    case "not_allowed":
      return fail("The payment's status does not allow this decision", 409);
    case "not_found":
      return fail("Not found", 404);
    case "unavailable":
      return fail("Upstream unavailable", 503);
  }
}

export const POST = withLogging(
  (request, { params }: { params: Promise<{ id: string }> }) =>
    runTransition(request, params, {
      action: "vendor-decision",
      limiter: rateLimit,
      readBody,
      apply,
    }),
);
