import { merqoBaseUrl } from "@merqo/ui/kit-api";

/**
 * Sends plain text through merqo's vendor Telegram bot. Never throws: whatever
 * it reports has already happened, and a vendor with no linked Telegram simply
 * gets no message. merqo sends with no parse mode; keep links out of messages.
 */
export async function sendVendorAlert(
  vendorId: string,
  message: string,
): Promise<void> {
  const secret = process.env.MERQO_CUSTOMER_SECRET;
  if (!secret) return;
  try {
    const res = await fetch(`${merqoBaseUrl()}/api/merqo/notify-vendor`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secret}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ vendor_id: vendorId, message }),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) console.error("sendVendorAlert: merqo answered", res.status);
  } catch {
    console.error("sendVendorAlert unavailable");
  }
}
