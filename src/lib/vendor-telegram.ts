import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { rateLimit, rateLimitStrict } from "@/lib/rate-limit";
import { createServiceClient } from "@/lib/supabase/server";
import { postToMerqo } from "@/lib/vendor-alert";

const statusSchema = z.object({ ok: z.literal(true), linked: z.boolean() });
const tokenSchema = z.object({ deep_link: z.url() });
const sendSchema = z.object({
  sent: z.boolean(),
  reason: z.string().optional(),
});

const TEST_MESSAGE =
  "PayKit test message. Inquiry and booking payment alerts will arrive in this chat.";

export type TelegramLinkStatus = "linked" | "unlinked" | "unknown";
export type TelegramTestResult = "sent" | "not_linked" | "failed";

/** Null on any failure: merqo is optional to the page that asks. */
async function askMerqo(
  path: string,
  body: Record<string, unknown>,
): Promise<unknown> {
  try {
    const res = await postToMerqo(path, body);
    if (!res?.ok) {
      console.error("vendor telegram: merqo call failed", path, res?.status);
      return null;
    }
    return await res.json();
  } catch {
    console.error("vendor telegram: merqo unavailable", path);
    return null;
  }
}

/** Anything short of a clear answer is "unknown", never "linked". */
export async function getTelegramLinkStatus(
  vendorId: string,
): Promise<TelegramLinkStatus> {
  const parsed = statusSchema.safeParse(
    await askMerqo("/api/merqo/vendor-connect-status", {
      vendor_id: vendorId,
    }),
  );
  if (!parsed.success) return "unknown";
  return parsed.data.linked ? "linked" : "unlinked";
}

export async function mintTelegramDeepLink(
  vendorId: string,
): Promise<string | null> {
  const parsed = tokenSchema.safeParse(
    await askMerqo("/api/merqo/vendor-connect-token", {
      vendor_id: vendorId,
      kit_slug: "paykit",
    }),
  );
  return parsed.success ? parsed.data.deep_link : null;
}

export async function allowTelegramLink(vendorId: string): Promise<boolean> {
  const service = await createServiceClient();
  return rateLimit(service, `telegram-link:${vendorId}`, 5, 60);
}

/** merqo also answers `sent: false` to a linked vendor, so only its "not_linked" means disconnected. */
export async function sendTelegramTest(
  vendorId: string,
): Promise<TelegramTestResult> {
  const parsed = sendSchema.safeParse(
    await askMerqo("/api/merqo/notify-vendor", {
      vendor_id: vendorId,
      message: TEST_MESSAGE,
    }),
  );
  if (!parsed.success) return "failed";
  if (parsed.data.sent) return "sent";
  return parsed.data.reason === "not_linked" ? "not_linked" : "failed";
}

/** Fails closed: each allowed call puts a message on the vendor's phone. */
export async function allowTelegramTest(vendorId: string): Promise<boolean> {
  const service = await createServiceClient();
  return rateLimitStrict(service, `telegram-test:${vendorId}`, 5, 3600);
}

type MerqoTelegramSchema = {
  merqo: {
    Tables: {
      vendor_telegram: {
        Row: { vendor_id: string };
        Insert: { vendor_id: string };
        Update: { vendor_id?: string };
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
  };
};

// merqo has no unlink route for kits. The service client bypasses RLS: pass only the signed-in vendor's id.
export async function unlinkTelegram(vendorId: string): Promise<boolean> {
  const service =
    (await createServiceClient()) as unknown as SupabaseClient<MerqoTelegramSchema>;
  const { error } = await service
    .schema("merqo")
    .from("vendor_telegram")
    .delete()
    .eq("vendor_id", vendorId);
  if (error) console.error("unlinkTelegram failed", error.message);
  return !error;
}
