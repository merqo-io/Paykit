import type { Metadata } from "next";
import { PageContainer } from "@merqo/ui";
import { getVendorSession } from "@/lib/vendor-session";
import {
  familyReturnUrl,
  pathWithReturnTo,
  pathWithSearch,
} from "@/lib/return-to";
import { requireOwnTransaction } from "@/lib/vendor-transaction";
import { CounterView } from "../counter-view";

export const metadata: Metadata = { title: "Counter payment" };

export default async function CounterPage({
  params,
  searchParams,
}: {
  params: Promise<{ transactionId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ transactionId }, rawSearch] = await Promise.all([
    params,
    searchParams,
  ]);
  const { supabase, user } = await getVendorSession(
    pathWithSearch(`/dashboard/counter/${transactionId}`, rawSearch),
  );
  const tx = await requireOwnTransaction(supabase, user.id, transactionId);

  return (
    <PageContainer width="form">
      <CounterView
        transactionId={tx.id}
        payload={tx.qr_payload}
        amountCents={tx.amount_cents}
        orderRef={tx.order_ref}
        initialStatus={tx.status}
        returnTo={familyReturnUrl(rawSearch.return_to) ?? undefined}
        confirmHref={pathWithReturnTo(
          `/dashboard/confirm/${tx.id}`,
          rawSearch.return_to,
        )}
      />
    </PageContainer>
  );
}
