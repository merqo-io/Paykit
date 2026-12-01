import Link from "next/link";
import { ScanLine } from "lucide-react";
import { ElevatedCard } from "@merqo/ui";
import { Badge, Button } from "@merqo/ui/primitives";

import { CheckoutCard } from "./checkout-card";
import { CONTAINER } from "./rhythm";
import { WAITLIST_URL } from "./waitlist";

export function Hero() {
  return (
    <section className="pt-[clamp(40px,7vw,96px)] pb-[clamp(56px,8vw,112px)]">
      <div className={CONTAINER}>
        <div className="grid items-stretch gap-10 min-[960px]:grid-cols-[1.05fr_1fr] min-[960px]:gap-16">
          <div className="flex min-w-0 flex-col">
            <div className="flex flex-wrap items-center gap-3">
              <Badge variant="outline">In build</Badge>
              <p className="text-[15px] text-muted-foreground">
                For PayNow vendors in Singapore, not yet tried with vendors.
              </p>
            </div>
            <span className="mt-3.5 inline-flex items-center gap-2 self-start rounded-full bg-primary/12 px-3.5 py-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-primary-text">
              <ScanLine className="size-3.5" aria-hidden="true" />
              Scan · pay · confirm
            </span>
            <h1 className="mt-[22px] text-balance font-display text-[clamp(44px,6.4vw,80px)] font-semibold leading-[1.02] tracking-[-0.02em]">
              Get paid by PayNow. <br />
              Know who has paid.
            </h1>
            <p className="mt-6 max-w-[34em] text-[clamp(17px,1.6vw,20px)] leading-[1.55] text-muted-foreground">
              Set up your PayNow once. Every order gets a QR your customer scans
              in their own bank app. You see the payment in your account,
              confirm it, and paykit keeps the record.
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Button
                asChild
                size="lg"
                className="h-12 rounded-lg px-[26px] text-base font-semibold"
              >
                <a href={WAITLIST_URL}>Join the waitlist</a>
              </Button>
              <Button
                asChild
                size="lg"
                variant="outline"
                className="h-12 rounded-lg px-[26px] text-base font-semibold"
              >
                <Link href="#how">See how</Link>
              </Button>
            </div>
            <ElevatedCard className="mt-10 max-w-[34em] p-4">
              <p className="text-sm font-semibold">
                Already behind qkit checkout
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                A customer orders in qkit, paykit renders the PayNow QR, and the
                vendor confirms here. paykit never touches the money.
              </p>
            </ElevatedCard>
          </div>
          <div className="flex min-w-0 justify-center min-[960px]:justify-end">
            <CheckoutCard />
          </div>
        </div>
      </div>
    </section>
  );
}
