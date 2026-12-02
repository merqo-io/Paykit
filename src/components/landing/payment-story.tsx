"use client";

import { useRef, useState } from "react";
import {
  DeviceStory,
  PhoneFrame,
  PressButton,
  TabletFrame,
  type DeviceStoryHandle,
  type DeviceStoryStep,
} from "@merqo/ui";

import { PayScreen, VendorScreen } from "./pay-screen";
import type { Status } from "./status";

const PHONE_ID = "story-phone";
const TABLET_ID = "story-tablet";

const CLOCKS = ["12:36", "12:38", "12:41"] as const;
const TABLET_SUBTITLES = ["Waiting", "Marked paid", "Received"] as const;
const STATUS_OF: readonly Status[] = ["pending", "claimed", "confirmed"];

const STEPS: DeviceStoryStep[] = [
  {
    n: 1,
    tab: "Scan",
    who: "Customer",
    heading: "They scan your QR and pay in their bank app.",
    body: "A QKit order opens a PayKit pay page with your PayNow QR. The money goes straight from their bank to yours.",
    try: "Tap I've paid on the phone once you have paid.",
  },
  {
    n: 2,
    tab: "Paid",
    who: "Customer",
    heading: "They tap I've paid.",
    body: "The order moves to Marked paid and appears on your screen. Nothing counts as received yet.",
  },
  {
    n: 3,
    tab: "Confirm",
    who: "You",
    heading: "You check your bank and confirm.",
    body: "Once you see the money land, you confirm. Only then is the order Received and the ledger updated.",
    try: "Tap Confirm payment on the tablet.",
  },
];

const ANNOUNCEMENTS = [
  "Order A82F is awaiting payment.",
  "Order A82F is marked paid. Waiting for the vendor to confirm.",
  "Order A82F is received.",
];

const focusOf = (stage: number) => (stage === 2 ? TABLET_ID : PHONE_ID);

/**
 * One order told on two screens: the customer's iPhone and the vendor's
 * tablet. Stage 0 to 2 is the order's status. Scrolling a step on a wide page
 * and tapping a step on a narrow one both set the stage, and the two screen
 * buttons advance it, so the story reads the same either way.
 */
export function PaymentStory() {
  const [stage, setStage] = useState(0);
  const [focus, setFocus] = useState(PHONE_ID);
  const story = useRef<DeviceStoryHandle>(null);

  const go = (next: number) => {
    setStage(next);
    setFocus(focusOf(next));
  };

  const advance = (next: number) => {
    setStage(next);
    story.current?.followStep(next + 1);
  };

  const status = STATUS_OF[stage];

  const phone = (
    <PhoneFrame
      label="Customer's phone"
      realistic
      browserBar={{ url: "paykit.merqo.io" }}
      statusTime={CLOCKS[stage]}
      className="h-[540px] w-[260px]"
    >
      <PayScreen
        status={status}
        action={
          stage === 0 ? (
            <PressButton onClick={() => advance(1)} className="h-11 text-sm">
              I&apos;ve paid
            </PressButton>
          ) : undefined
        }
      />
    </PhoneFrame>
  );

  const tablet = (
    <TabletFrame
      label="Vendor's tablet"
      title="Orders"
      topBarEnd="Ah Seng Kopi"
      className="h-[420px] w-[min(100%,360px)] min-[960px]:w-[360px]"
    >
      <div className="min-h-0 flex-1 p-3">
        <VendorScreen
          status={status}
          action={
            stage === 1 ? (
              <PressButton onClick={() => advance(2)} className="h-11 text-sm">
                Confirm payment
              </PressButton>
            ) : undefined
          }
        />
      </div>
    </TabletFrame>
  );

  return (
    <DeviceStory
      ref={story}
      id="how"
      eyebrow="One order, two screens"
      heading="What your customer sees. What you see."
      intro="Follow one order from the QR to the ledger. Tap through it on both screens."
      steps={STEPS}
      step={stage + 1}
      devices={[
        {
          id: PHONE_ID,
          label: "Customer's phone",
          lit: stage !== 1,
          cued: stage === 0,
          tabSubtitle: stage === 0 ? "Scan and pay" : "Payment recorded",
          node: phone,
        },
        {
          id: TABLET_ID,
          label: "Your screen",
          lit: stage !== 0,
          cued: stage === 1,
          tabSubtitle: TABLET_SUBTITLES[stage],
          tabFlash: stage === 1,
          node: tablet,
        },
      ]}
      focus={focus}
      announcement={ANNOUNCEMENTS[stage]}
      replay={{ label: "Replay", visible: stage === 2 }}
      onStepSelect={(n) => go(n - 1)}
      onScrollStep={(n) => go(n - 1)}
      onFocusChange={setFocus}
      onReplay={() => go(0)}
    />
  );
}
