"use server";

import { qrSvg } from "@merqo/ui";
import type { ActionResult } from "@merqo/ui/kit-api";
import { getVendorSession } from "@/lib/vendor-session";
import {
  allowTelegramLink,
  allowTelegramTest,
  mintTelegramDeepLink,
  sendTelegramTest,
  type TelegramTestResult,
  unlinkTelegram,
} from "@/lib/vendor-telegram";

// The vendor id comes only from the session: unlinking bypasses RLS.
export async function connectTelegram(): Promise<
  ActionResult<{ deepLink: string; qrSvgMarkup: string }>
> {
  const { user } = await getVendorSession();
  if (!(await allowTelegramLink(user.id))) {
    return {
      success: false,
      error: "Too many tries. Wait a minute and try again.",
    };
  }
  const deepLink = await mintTelegramDeepLink(user.id);
  if (!deepLink) {
    return {
      success: false,
      error: "Could not create a Telegram link. Try again.",
    };
  }
  return { success: true, deepLink, qrSvgMarkup: await qrSvg(deepLink) };
}

export async function disconnectTelegram(): Promise<ActionResult> {
  const { user } = await getVendorSession();
  if (!(await unlinkTelegram(user.id))) {
    return {
      success: false,
      error: "Could not disconnect Telegram. Try again.",
    };
  }
  return { success: true };
}

export async function sendTestTelegram(): Promise<
  ActionResult<{ result: TelegramTestResult }>
> {
  const { user } = await getVendorSession();
  if (!(await allowTelegramTest(user.id))) {
    return {
      success: false,
      error: "Too many test messages. Try again in an hour.",
    };
  }
  return { success: true, result: await sendTelegramTest(user.id) };
}
