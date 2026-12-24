import Link from "next/link";

/** The way out of a payment that failed because payment details are not set up. */
export function PaymentSetupLink() {
  return (
    <Link href="/dashboard/config" className="underline underline-offset-4">
      Set up payment details
    </Link>
  );
}
