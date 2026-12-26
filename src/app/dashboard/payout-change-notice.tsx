import Link from "next/link";
import { ElevatedCard, FormError, Timestamp } from "@merqo/ui";
import type { PayoutChangeEntry, PayoutRead } from "@/lib/payout-history";

export function PayoutChangeNotice({
  change,
}: {
  change: PayoutRead<PayoutChangeEntry | null>;
}) {
  if (!change.ok) {
    return (
      <div className="mb-6">
        <FormError message="We couldn't load recent changes to your payment details." />
      </div>
    );
  }
  if (!change.value) return null;
  return (
    <ElevatedCard className="mb-6 space-y-1 p-4 text-sm">
      <p>
        Your payment details were changed on{" "}
        <Timestamp value={change.value.changed_at} variant="datetime" />. If
        this wasn&apos;t you, check them.
      </p>
      <Link
        href="/dashboard/config"
        className="inline-flex min-h-6 items-center font-medium underline underline-offset-4"
      >
        Check payment details
      </Link>
    </ElevatedCard>
  );
}
