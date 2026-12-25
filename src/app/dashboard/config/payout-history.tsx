import { FormError, Section, Timestamp } from "@merqo/ui";
import {
  payoutMethodText,
  type PayoutChangeEntry,
  type PayoutRead,
} from "@/lib/payout-history";

function changeText(entry: PayoutChangeEntry): string {
  const now = payoutMethodText(entry.new_kind, entry.new_hint);
  if (!entry.old_kind) return `Set up: ${now}`;
  const before = payoutMethodText(entry.old_kind, entry.old_hint);
  // Same masked text: the payee name, button label, image or link path changed.
  if (before === now) return `Updated: ${now}`;
  return `Changed from ${before} to ${now}`;
}

export function PayoutHistory({
  history,
}: {
  history: PayoutRead<PayoutChangeEntry[]>;
}) {
  if (!history.ok) {
    return (
      <Section title="Changes to payment details" className="mt-8">
        <FormError message="We couldn't load the change history. Refresh to try again." />
      </Section>
    );
  }
  const [latest] = history.value;
  if (!latest) return null;
  return (
    <Section title="Changes to payment details" className="mt-8">
      <p className="text-sm font-medium">
        Last changed <Timestamp value={latest.changed_at} variant="datetime" />
      </p>
      <ul className="space-y-2">
        {history.value.map((entry) => (
          <li key={entry.changed_at} className="text-sm">
            <p className="wrap-anywhere">{changeText(entry)}</p>
            <p className="text-xs text-muted-foreground">
              <Timestamp value={entry.changed_at} variant="datetime" />
            </p>
          </li>
        ))}
      </ul>
    </Section>
  );
}
