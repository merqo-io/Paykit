import { formatDate } from "@merqo/ui";
import { sendVendorAlert } from "@/lib/vendor-alert";

/** Plain text: merqo sends it with no parse mode. No link, so a forged inquiry cannot carry one. */
export function inquiryAlertText(
  customerName: string,
  eventDate: string | undefined,
): string {
  const when = eventDate ? `, event ${formatDate(eventDate)}` : "";
  return `New PayKit inquiry from ${customerName}${when}. Open Bookings in PayKit to reply.`;
}

/** The inquiry is already stored, so a lost alert never fails the submit. */
export async function sendInquiryAlert(
  vendorId: string,
  customerName: string,
  eventDate: string | undefined,
): Promise<void> {
  await sendVendorAlert(vendorId, inquiryAlertText(customerName, eventDate));
}
