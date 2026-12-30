"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { VendorTelegramSection } from "@merqo/ui";
import type { TelegramLinkStatus } from "@/lib/vendor-telegram";
import { connectTelegram, disconnectTelegram } from "./telegram-actions";

// Marks a message the server wrote for the vendor, unlike a transport error.
class Refused extends Error {}

export function TelegramCard({
  linkStatus,
}: {
  linkStatus: TelegramLinkStatus;
}) {
  const router = useRouter();
  const [checking, startCheck] = useTransition();

  async function connect() {
    const result = await connectTelegram();
    if (!result.success) throw new Refused(result.error);
    return { deepLink: result.deepLink, qrSvgMarkup: result.qrSvgMarkup };
  }

  async function disconnect() {
    const result = await disconnectTelegram();
    if (!result.success) throw new Refused(result.error);
    router.refresh();
  }

  function connectionProps() {
    if (linkStatus === "unknown") return { connected: "unknown" as const };
    if (linkStatus === "linked") {
      return { connected: true as const, onDisconnect: disconnect };
    }
    return { connected: false as const, onConnect: connect };
  }

  return (
    <VendorTelegramSection
      {...connectionProps()}
      description="Get a Telegram message for new inquiries, reported booking payments and changes to your payment details."
      disconnectConsequence="Alerts about new inquiries and reported booking payments stop, and so do warnings that your payment details changed. The connection is shared by all your merqo kits, so their Telegram messages stop too. You can connect again later."
      onCheckConnection={() => startCheck(() => router.refresh())}
      checking={checking}
      onError={(error) =>
        toast.error(
          error instanceof Refused
            ? error.message
            : "Could not reach PayKit. Check your connection and try again.",
        )
      }
    />
  );
}
