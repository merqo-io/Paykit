import Link from "next/link";
import { Footer } from "@merqo/ui";
import { Wordmark } from "@/components/landing/wordmark";

/**
 * paykit's copy of the family footer: `@merqo/ui`'s shared compact `Footer`
 * with the paykit wordmark, matching qkit. The dashboard leaves the sign-in link
 * off, since everyone there is already signed in. Pages that render
 * `BackToTop` pass `reserveBackToTop` so the fixed button never covers the links.
 */
export function SiteFooter({
  showSignIn = false,
  reserveBackToTop = false,
}: {
  showSignIn?: boolean;
  reserveBackToTop?: boolean;
}) {
  return (
    <Footer
      kitName="paykit"
      tagline="a merqo kit"
      copyright="© 2026 merqo"
      layout="compact"
      showSignIn={showSignIn}
      reserveBackToTop={reserveBackToTop}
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
