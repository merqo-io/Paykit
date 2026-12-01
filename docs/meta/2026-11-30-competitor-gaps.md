# Competitor gaps, paykit share (2026-11-30)

paykit's part of the 2026-11-30 Merqo competitor gap analysis, filed here so later paykit sessions find it. This doc records gaps. It does not schedule work: a kit freeze and a "sell before build" rule are in force.

Source: `Merqo Business/docs/business/2026-11-30-competitor-gaps-and-kit-handoff.md` (outside this repo; sections 3 to 6 and "Handoff: paykit"). Rival facts were verified 2026-11-30 from the rivals' own sites unless marked.

## What paykit ships today

- Renders a PayNow QR or the vendor's own link and never touches funds. The customer taps "I've paid" and the vendor confirms. No payment SDK and no automatic verification, by design (`PRODUCT.md:33-38, 58-66, 91-93`).
- No cards or GrabPay. No transaction fee.
- An optional payment screenshot can be attached to a claim. paykit reads the amount from it as a hint for the vendor. It never confirms anything (see the reconciliation check below).
- The Payments ledger shows each claimed screenshot and its amount hint (Paykit#298).
- The hosted pay page refuses expired unclaimed orders. The calling kit owns the timer (Paykit#295).

## Competitors in scope

Dinggo, Tabao Us, HitPay, Take.app and Cococart. GrabFood (30% service fee plus GST) and foodpanda (unpublished, unofficial 15% to 40%) are price anchors, not like-for-like rivals. HitPay is the one rival with automatic PayNow confirmation at the booth.

## Gaps

| Gap                            | Who has it                                                                           | Evidence or fee                                                                          | Note                                                                                     |
| ------------------------------ | ------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Automatic PayNow confirmation  | HitPay, Cococart (Stripe), Tabao Us (Stripe tier), Take.app (via HitPay on Business) | HitPay in-person 0.4% (min S$0.10); Cococart PayNow 1.65% + S$0.30; Tabao Us PayNow 1.3% | Conflicts with the "never touches funds" design. A fee-based path would need a decision. |
| Cards and GrabPay              | HitPay, Tabao Us (card 3.4% + S$0.50, GrabPay 3.3%), Cococart (card 3.4% + S$0.50)   | Own sites                                                                                | Same design conflict.                                                                    |
| Customer payment-proof upload  | Take.app                                                                             | Own site                                                                                 | Closed: Payments ledger shows the screenshot and amount hint (Paykit#298).               |
| Unpaid-order auto-cancel timer | Cococart (about 30 minutes)                                                          | Own site                                                                                 | Closed: hosted pay page refuses expired unclaimed orders (Paykit#295).                   |

## Where paykit leads

No transaction fee, and no funds held. Rivals with automatic confirmation charge a fee. Tabao Us's manual tier (S$9.90 a month) does the same job paykit does for free.

## Open questions

- Which HitPay rate applies to QR scan-order-pay (in-person 0.4% or an online rate)? Unverified.
- Is Dinggo's "$29" a month in SGD? Unconfirmed.

## Reconciliation check (2026-11-30)

Question: do business notes describing paykit as "PayNow reconciliation from bank notifications" match shipped code?

Searches (case-insensitive, excluding `node_modules`, `.next`, `.git`):

- Bank notifications: no hits in `src/` for bank notification, bank alert, SMS or email parsing. There is no inbound email service or notification reader. The only `src/` matches for "notification" are booking badge and status files, unrelated to banks.
- OCR: shipped, but it reads a customer's payment screenshot, not a bank notification. `src/lib/proof-ocr.ts:11` and `:70` load `tesseract.js`; `src/lib/proof-ocr.ts:35-43` uses `sharp` to check size and prepare the image. `package.json:36-39` pins `sharp`, `tesseract.js` and `tesseract.js-core`. Callers: `src/lib/claim.ts`, `src/lib/proof-amount-check.ts`.
- Screenshot: `payment_evidence` (migration `0022_payment_evidence.sql`) stores the screenshot. `docs/DATA-MODEL.md:77-85` says the amount read from it is a hint and "never changes a transaction's status".
- Reconcil: no shipped reconciliation of bank or payment data. The one hit in code history is booking deposit status repair (migration 0016, `docs/paykit-audit-2026-10-08.md:35`), which is internal and unrelated.
- P6 bank auto-detect: specced in `docs/superpowers/specs/2026-10-13-bank-auto-detect-design.md` (status line, lines 3-6: "Nothing from P6.3 on has started"). Only P6.2, `expires_at` (migration `0023_transactions_expires_at.sql`), shipped. The 2026-10-20 roadmap (`Merqo Business/docs/business/2026-10-20-merqo-roadmap.md:32`) lists P6 as "Spec written, P6.2 shipped, P6.3 onward not started". The spec's bank-email-alert option (Option D, lines 241-270) is not built, and the spec rules out treating a screenshot as proof (line 274).

Result:

- Nothing in shipped paykit parses bank notifications or reconciles PayNow from them. The business notes that describe paykit as "PayNow reconciliation from bank notifications" are wrong and are flagged here.
- The likely sources of that wording are the P6 bank auto-detect spec (planned, mostly unbuilt, and centred on a HitPay webhook, with a forwarded bank email alert only as a considered option) and the shipped P3 screenshot amount hint. Neither is bank-notification reconciliation.
- The "unresolved" note in the parent handoff is therefore resolved: no bank-notification or OCR reconciliation of that kind is shipped. What is shipped is a screenshot amount hint, which the "What paykit ships today" list above now includes.

## Addition 2026-12-01: Hawker POS, Rewardly, EPOS

Three more rivals were added to the parent analysis on 2026-12-01. Facts below are from the parent doc (rivals' own sites, 2026-12-01). No independent reviews were found for any of them, and no UEN is stated on any of their sites. This section records gaps only and schedules nothing: the kit freeze and "sell before build" still apply.

- Hawker POS (direct for hawkers): sells the HOPPY PayNow Soundbox, a SIM-connected voice alert for confirmed PayNow payments. Software (POS, customer display, self-ordering) is S$0 with no subscription. Soundbox, payment processing and payouts have their own terms and fees, amounts not published.
- Rewardly (direct for hawkers): payments are cash, PayNow, card and Tap to Pay. Automatic PayNow confirmation is not stated. Pricing is by quotation via a contact form, with a banner "Apply 1.8% MDR"; subscription prices are not published.
- EPOS (adjacent, SME retail and F&B): lists a Soundbox among its products. Fees are not published. Hawkers and carts are not specifically targeted.

### Gaps

- Automatic PayNow confirmation for hawkers: Hawker POS announces confirmed PayNow payments on its soundbox, while paykit relies on the customer tapping "I've paid" and the vendor confirming. This is the same gap as "Automatic PayNow confirmation" above, now with a rival that pairs it with free software. EPOS also lists a Soundbox.
- Rewardly lists PayNow, but whether it confirms PayNow payments automatically is not stated. That is unverified, so Rewardly is not counted as a rival with automatic confirmation.
- Cards: Rewardly lists card and Tap to Pay payments, which extends the "Cards and GrabPay" gap above.

### Where paykit still leads

No transaction fee and no funds held. Hawker POS's software is free, but its soundbox and payment fees are unpublished, and Rewardly is priced by quotation. Merqo's differentiators against both are published prices, a start with no sales call and no hardware (parent doc, section 6, point 7).

### Not verified

- Whether Rewardly confirms PayNow payments automatically.
- Hawker POS soundbox, payment processing and payout fees; Rewardly and EPOS subscription prices.
- Whether Hawker POS or Rewardly serves event carts (not stated, absence not confirmed).
- UENs: none stated for any of the three. EPOS's GoBusiness listing URL contains "201529028W", which looks like a UEN but is unconfirmed as EPOS's own.

## After this

Record only. Raise an item when a paying vendor asks.

## Parent

[meta](README.md)
