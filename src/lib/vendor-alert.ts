import { merqoBaseUrl } from "@merqo/ui/kit-api";

/** Null when no secret is configured; network errors and timeouts throw. */
export async function postToMerqo(
  path: string,
  body: Record<string, unknown>,
): Promise<Response | null> {
  const secret = process.env.MERQO_CUSTOMER_SECRET;
  if (!secret) return null;
  return fetch(`${merqoBaseUrl()}${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secret}`,
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(5000),
  });
}

/**
 * Sends plain text through merqo's vendor Telegram bot. Never throws: whatever
 * it reports has already happened, and a vendor with no linked Telegram simply
 * gets no message. merqo sends with no parse mode; keep links out of messages.
 */
export async function sendVendorAlert(
  vendorId: string,
  message: string,
): Promise<void> {
  try {
    const res = await postToMerqo("/api/merqo/notify-vendor", {
      vendor_id: vendorId,
      message,
    });
    if (res && !res.ok) {
      console.error("sendVendorAlert: merqo answered", res.status);
    }
  } catch {
    console.error("sendVendorAlert unavailable");
  }
}
