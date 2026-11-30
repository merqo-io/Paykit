# Competitor gaps, paykit share (2026-11-30)

paykit's part of the 2026-11-30 Merqo competitor gap analysis, filed here so later paykit sessions find it. This doc records gaps. It does not schedule work: a kit freeze and a "sell before build" rule are in force.

Source: `Merqo Business/docs/business/2026-11-30-competitor-gaps-and-kit-handoff.md` (outside this repo; sections 3 to 6 and "Handoff: paykit"). Rival facts were verified 2026-11-30 from the rivals' own sites unless marked.

## What paykit ships today

- Renders a PayNow QR or the vendor's own link and never touches funds. The customer taps "I've paid" and the vendor confirms. No payment SDK and no automatic verification, by design (`PRODUCT.md:33-38, 58-66, 91-93`).
- No cards or GrabPay. No transaction fee.
- An optional payment screenshot can be attached to a claim. paykit reads the amount from it as a hint for the vendor. It never confirms anything (see the reconciliation check below).

## Competitors in scope

Dinggo, Tabao Us, HitPay, Take.app and Cococart. GrabFood (30% service fee plus GST) and foodpanda (unpublished, unofficial 15% to 40%) are price anchors, not like-for-like rivals. HitPay is the one rival with automatic PayNow confirmation at the booth.

## Gaps

| Gap                            | Who has it                                                                           | Evidence or fee                                                                          | Note                                                                                     |
| ------------------------------ | ------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Automatic PayNow confirmation  | HitPay, Cococart (Stripe), Tabao Us (Stripe tier), Take.app (via HitPay on Business) | HitPay in-person 0.4% (min S$0.10); Cococart PayNow 1.65% + S$0.30; Tabao Us PayNow 1.3% | Conflicts with the "never touches funds" design. A fee-based path would need a decision. |
| Cards and GrabPay              | HitPay, Tabao Us (card 3.4% + S$0.50, GrabPay 3.3%), Cococart (card 3.4% + S$0.50)   | Own sites                                                                                | Same design conflict.                                                                    |
| Customer payment-proof upload  | Take.app                                                                             | Own site                                                                                 | Smaller step than automatic confirmation. See the reconciliation check for what exists.  |
| Unpaid-order auto-cancel timer | Cococart (about 30 minutes)                                                          | Own site                                                                                 | Cheap gap.                                                                               |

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

## After this

Record only. Raise an item when a paying vendor asks.

## Parent

[meta](README.md)
