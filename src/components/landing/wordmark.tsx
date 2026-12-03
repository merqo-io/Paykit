import { Wordmark as WordmarkShell } from "@merqo/ui";

/** PayKit wordmark: PascalCase compound with a mint-green accent on "Pay",
 *  distinct from QKit's ember and LoopKit's gold. Kit names are PascalCase
 *  in all prose too; slugs and identifiers stay lowercase. */
export function Wordmark({ className }: { className?: string }) {
  return (
    <WordmarkShell className={className}>
      <span className="text-mint">Pay</span>Kit
    </WordmarkShell>
  );
}
