import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { AcceptTermsPage, AuthShell } from "@merqo/ui";
import { Button } from "@merqo/ui/primitives";
import { Wordmark } from "@/components/landing/wordmark";
import { safeNextPath } from "@/lib/return-to";
import { acceptLegalTerms } from "./actions";

export const metadata: Metadata = {
  title: "Accept the updated terms",
};

export const revalidate = 0;

// Anything but the one known reason falls back to the terms-changed copy.
const reasonSchema = z.literal("unavailable").optional().catch(undefined);

// Deliberately does NOT call any legal-gate check (getVendorSession) — this
// page is what that gate redirects TO, so gating it the same way is an
// infinite redirect loop. acceptLegalTerms (actions.ts) re-checks for a
// signed-in user on submit and sends a signed-out visitor to /login.
// AcceptTermsPage is a client component, so only serialisable props cross
// the boundary: no LinkComponent here.
export default async function LegalAcceptPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; reason?: string }>;
}) {
  const { next, reason } = await searchParams;
  const nextPath = safeNextPath(next) ?? "/dashboard";

  if (reasonSchema.parse(reason) === "unavailable") {
    // The vendor is still blocked: this only explains why, and the retry link
    // re-runs the gate against the original page.
    return (
      <AuthShell
        wordmark={<Wordmark className="text-xl" />}
        title="We couldn't check the terms right now"
        subtitle="This is a temporary problem on our side. Try again in a moment."
      >
        <Button asChild size="lg" className="w-full">
          <Link href={nextPath}>Try again</Link>
        </Button>
        <p className="mt-4 text-sm text-muted-foreground">
          If you were asked to review updated terms,{" "}
          <Link
            href={`/legal/accept?next=${encodeURIComponent(nextPath)}`}
            className="underline underline-offset-4"
          >
            review them here
          </Link>
          .
        </p>
      </AuthShell>
    );
  }

  return (
    <AcceptTermsPage
      action={acceptLegalTerms}
      next={nextPath}
      wordmark={<Wordmark className="text-xl" />}
      title="Our terms have changed"
      description="Read and accept them to continue."
    />
  );
}
