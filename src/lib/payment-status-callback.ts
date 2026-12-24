import { after } from "next/server";
import {
  postKitCallback,
  type KitCallbackResult,
  type KitCallbackTarget,
} from "@merqo/ui/kit-api";
import { createServiceClient } from "@/lib/supabase/server";
import {
  paymentStatusCallbackSchema,
  type PaymentStatusCallback,
} from "@/lib/api-schemas";
import { recordOpsEvent } from "@/lib/ops-events";

type ServiceClient = Awaited<ReturnType<typeof createServiceClient>>;

export type CallbackTransaction = {
  id: string;
  vendor_id: string;
  kit_slug: string;
  order_ref: string;
  status: string;
};

const ATTEMPT_TIMEOUT_MS = 5_000;
// The waits before the second and third attempts. With the per-attempt limit
// a run spends at most 19 seconds sending and waiting, which leaves room
// inside the function's lifetime that `after` work shares with its request.
const RETRY_DELAYS_MS = [1_000, 3_000];

/** Whether the same request could succeed if sent again. */
function isTransient(result: KitCallbackResult): boolean {
  if (result.ok) return false;
  if (result.reason === "timeout" || result.reason === "network_error")
    return true;
  const status = result.status ?? 0;
  return status === 408 || status === 429 || status >= 500;
}

/** `gone` when the row no longer exists, null when it cannot be read. */
async function readCurrentStatus(
  supabase: ServiceClient,
  id: string,
): Promise<string | null> {
  try {
    const { data, error } = await supabase
      .from("transactions")
      .select("status")
      .eq("id", id)
      .maybeSingle();
    if (error) {
      console.error("notifyKitPaymentStatus: status read failed", id);
      return null;
    }
    return data ? data.status : "gone";
  } catch {
    console.error("notifyKitPaymentStatus: status read failed", id);
    return null;
  }
}

/** Posts `payload`, retrying while the failure could be passing. */
async function deliver(
  supabase: ServiceClient,
  target: KitCallbackTarget,
  payload: PaymentStatusCallback,
): Promise<KitCallbackResult> {
  const send = (body: PaymentStatusCallback) =>
    postKitCallback(target, body, { timeoutMs: ATTEMPT_TIMEOUT_MS });

  let result = await send(payload);
  for (const delay of RETRY_DELAYS_MS) {
    if (!isTransient(result)) break;
    await new Promise((resolve) => setTimeout(resolve, delay));
    const status = await readCurrentStatus(supabase, payload.transaction_id);
    if (status === "gone") break;
    const current = paymentStatusCallbackSchema.safeParse({
      ...payload,
      status,
    });
    // Without a readable status this attempt is skipped: sending the old one
    // could tell the kit something that is no longer true.
    if (current.success) result = await send(current.data);
  }
  return result;
}

/**
 * Tells the kit that owns a transaction that its status changed. The target
 * is the transaction's own `kit_slug`, not whichever kit made the request, so
 * a change paykit makes by itself reaches the right kit too.
 *
 * Best effort: a kit with no callback configured is skipped silently and every
 * failure is logged and swallowed. A timeout, network error, 408, 429 or 5xx
 * is retried twice; each retry sends the status the transaction has by then,
 * so a late one cannot report an older status. A delivery that still failed,
 * or a kit whose callback settings cannot be used, is recorded once in
 * `ops_events` for Merqo. The receiver treats the body as a hint and reads the
 * status back, so a repeated call is harmless.
 */
export async function notifyKitPaymentStatus(
  tx: CallbackTransaction,
): Promise<void> {
  const body = paymentStatusCallbackSchema.safeParse({
    order_ref: tx.order_ref,
    transaction_id: tx.id,
    status: tx.status,
  });
  if (!body.success) {
    console.error("notifyKitPaymentStatus: transaction is not sendable", tx.id);
    return;
  }

  const recordFailure = (supabase: ServiceClient, code: string) =>
    recordOpsEvent(supabase, {
      vendorId: tx.vendor_id,
      kind: "payment_callback_failed",
      ref: tx.id,
      code,
    });
  try {
    const supabase = await createServiceClient();
    const { data, error } = await supabase
      .from("kit_api_keys")
      .select("callback_url, callback_secret")
      .eq("kit_slug", tx.kit_slug)
      .maybeSingle()
      // A read that throws must be recorded like one that returns an error.
      // Only the name is kept: the message is not known to be safe to log.
      .then(
        (res) => res,
        (err: unknown) => ({
          data: null,
          error: { message: err instanceof Error ? err.name : "unknown error" },
        }),
      );
    if (error) {
      console.error(
        "notifyKitPaymentStatus: kit_api_keys lookup failed",
        error.message,
      );
      await recordFailure(supabase, "callback_lookup_failed");
      return;
    }
    if (!data?.callback_url && !data?.callback_secret) return;
    if (!data.callback_url || !data.callback_secret) {
      console.error(
        `notifyKitPaymentStatus: ${tx.kit_slug} has only one of callback_url and callback_secret set`,
      );
      await recordFailure(supabase, "callback_config_incomplete");
      return;
    }

    const result = await deliver(
      supabase,
      { url: data.callback_url, secret: data.callback_secret },
      body.data,
    );
    if (result.ok) return;
    if (result.reason === "invalid_url") {
      console.error(
        `notifyKitPaymentStatus: ${tx.kit_slug} has an invalid callback_url (transaction ${tx.id})`,
      );
      await recordFailure(supabase, "callback_invalid_url");
      return;
    }
    await recordFailure(
      supabase,
      result.reason === "http_error" ? `http_${result.status}` : result.reason,
    );
  } catch (err) {
    console.error(
      "notifyKitPaymentStatus failed",
      err instanceof Error ? err.name : "unknown error",
    );
  }
}

/**
 * Sends the callback once the response has gone out. `after` keeps the
 * function alive for it, which a detached promise does not guarantee on a
 * serverless host. The route must not await it: the receiving kit calls
 * paykit back from inside its handler.
 */
export function schedulePaymentStatusCallback(tx: CallbackTransaction): void {
  try {
    after(() => notifyKitPaymentStatus(tx));
  } catch {
    // `after` throws where there is no request to outlive. The transition
    // has already committed, so the route must still answer with it.
    console.error("schedulePaymentStatusCallback: could not schedule", tx.id);
  }
}
