import Link from "next/link";
import { loginRedirectPath, pathWithReturnTo } from "@/lib/return-to";

/**
 * A link only, never a sign-out: the session cookie is shared by every Merqo
 * app. The login page does not bounce a signed-in vendor, so signing in there
 * makes a fresh sign-in.
 */
export function SignInAgain({ returnTo }: { returnTo: string | null }) {
  const next = pathWithReturnTo("/dashboard/config", returnTo ?? undefined);
  return (
    <div
      role="status"
      className="space-y-1 rounded-lg border border-warning/40 bg-warning/12 p-4 text-sm"
    >
      <p>To change your payment details, sign in again.</p>
      <Link
        href={loginRedirectPath(next)}
        className="inline-flex min-h-6 items-center font-medium underline underline-offset-4"
      >
        Sign in again
      </Link>
    </div>
  );
}
