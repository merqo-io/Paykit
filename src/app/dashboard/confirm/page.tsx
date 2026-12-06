import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { FormError } from "@merqo/ui";
import { Button, Input, Label } from "@merqo/ui/primitives";
import { getVendorSession } from "@/lib/vendor-session";
import {
  pathWithReturnTo,
  pathWithSearch,
  familyReturnUrl,
} from "@/lib/return-to";
import { PageShell } from "@/components/page-shell";

export const metadata: Metadata = { title: "Find a payment" };

const MAX_KIT = 32;
const MAX_ORDER_REF = 128;

const first = (v: string | string[] | undefined) =>
  (Array.isArray(v) ? v[0] : v)?.trim() ?? "";

type VendorSupabase = Awaited<ReturnType<typeof getVendorSession>>["supabase"];

async function findOwnTransactionId(
  supabase: VendorSupabase,
  vendorId: string,
  kit: string,
  orderRef: string,
): Promise<string | null> {
  if (kit.length > MAX_KIT || orderRef.length > MAX_ORDER_REF) return null;
  const { data, error } = await supabase
    .from("transactions")
    .select("id")
    .eq("vendor_id", vendorId)
    .eq("kit_slug", kit)
    .eq("order_ref", orderRef)
    .maybeSingle();
  if (error) console.error("confirm lookup: read failed", error.message);
  return data?.id ?? null;
}

export default async function ConfirmLookupPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const rawSearch = await searchParams;
  const { supabase, user } = await getVendorSession(
    pathWithSearch("/dashboard/confirm", rawSearch),
  );
  const kit = first(rawSearch.kit);
  const orderRef = first(rawSearch.order_ref);
  const returnTo = familyReturnUrl(rawSearch.return_to);

  let notFound = false;
  if (kit && orderRef) {
    const id = await findOwnTransactionId(supabase, user.id, kit, orderRef);
    if (id) redirect(pathWithReturnTo(`/dashboard/confirm/${id}`, returnTo));
    notFound = true;
  }

  return (
    <PageShell
      title="Find a payment"
      description="Enter the order reference to confirm its payment."
      width="form"
    >
      <form method="get" className="space-y-4">
        {returnTo && <input type="hidden" name="return_to" value={returnTo} />}
        <div className="space-y-2">
          <Label htmlFor="kit">App</Label>
          <Input
            id="kit"
            name="kit"
            defaultValue={kit || "qkit"}
            maxLength={MAX_KIT}
            required
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="order_ref">Order reference</Label>
          <Input
            id="order_ref"
            name="order_ref"
            defaultValue={orderRef}
            maxLength={MAX_ORDER_REF}
            required
          />
        </div>
        {notFound && <FormError message="No payment found for that order." />}
        <Button type="submit" className="h-12 w-full">
          Find payment
        </Button>
      </form>
    </PageShell>
  );
}
