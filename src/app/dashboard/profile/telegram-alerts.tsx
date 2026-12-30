import { getTelegramLinkStatus } from "@/lib/vendor-telegram";
import { TelegramCard } from "./telegram-card";

export async function TelegramAlerts({ vendorId }: { vendorId: string }) {
  return <TelegramCard linkStatus={await getTelegramLinkStatus(vendorId)} />;
}
