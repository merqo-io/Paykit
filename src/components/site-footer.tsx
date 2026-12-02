import Link from "next/link";
import { Footer } from "@merqo/ui";
import { Wordmark } from "@/components/landing/wordmark";

/**
 * paykit's copy of the family footer: `@merqo/ui`'s shared compact `Footer`
 * with the paykit wordmark, matching qkit. The dashboard leaves the sign-in link
 * off, since everyone there is already signed in.
 */
export function SiteFooter({ showSignIn = false }: { showSignIn?: boolean }) {
  return (
    <Footer
      kitName="paykit"
      tagline="a merqo kit"
      copyright="© 2026 merqo"
      layout="compact"
      showSignIn={showSignIn}
      faqHref="/faq"
      wordmark={
        <Link
          href="/"
          aria-label="PayKit home"
          className="transition-opacity hover:opacity-80"
        >
          <Wordmark className="text-xl" />
        </Link>
      }
    />
  );
}
