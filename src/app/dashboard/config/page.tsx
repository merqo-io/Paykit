import type { Metadata } from "next";
import { getVendorSession } from "@/lib/vendor-session";
import { familyReturnUrl, pathWithReturnTo } from "@/lib/return-to";
import { getConfig } from "./actions";
import { PageContainer, PageHeader } from "@merqo/ui";
import { PaymentConfigForm } from "./payment-config-form";
import { PayoutHistory } from "./payout-history";
import { SignInAgain } from "./sign-in-again";
import { hasRecentSignIn } from "@/lib/recent-sign-in";
import { readPayoutHistory } from "@/lib/payout-history";
import { ListError } from "@/components/list/list-error";

export const metadata: Metadata = {
  title: "Payment setup",
};

/**
 * Another Merqo app can send a vendor here with `return_to`, the page to go
 * back to once the payment details are saved. The value is the caller's to
 * choose, so only an address `familyReturnUrl` accepts reaches the form.
 */
export default async function ConfigPage({
  searchParams,
}: {
  searchParams: Promise<{ return_to?: string | string[] }>;
}) {
  const { return_to } = await searchParams;
  const { supabase, user } = await getVendorSession(
    pathWithReturnTo("/dashboard/config", return_to),
  );
  const read = await getConfig();
  const returnTo = familyReturnUrl(return_to);
  // The first set-up needs no recent sign-in.
  const signInNeeded =
    read.ok && read.config !== null && !(await hasRecentSignIn(supabase));
  const history = await readPayoutHistory(supabase, user.id);
  return (
    <PageContainer width="form">
      <PageHeader
        responsive
        title="Payment setup"
        description="Set this up once. It's reused by every kit that uses PayKit for you."
      />
      {signInNeeded && (
        <div className="mb-6">
          <SignInAgain returnTo={returnTo} />
        </div>
      )}
      {read.ok ? (
        <PaymentConfigForm
          initial={read.config}
          vendorId={user.id}
          returnTo={returnTo}
        />
      ) : (
        // No form: saving a blank one would overwrite the details that failed to load.
        <ListError
          retryHref={pathWithReturnTo("/dashboard/config", return_to)}
          message="Could not load your payment details."
        />
      )}
      <PayoutHistory history={history} />
    </PageContainer>
  );
}
