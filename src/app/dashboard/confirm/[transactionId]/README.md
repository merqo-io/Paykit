# [transactionId]

## Purpose

One payment for the vendor to accept or decline. Free tier.

## Contents

- `page.tsx` - `ConfirmPage`: amount, order reference, status, the customer's screenshot, the amount-match hint and duplicate warning when the evidence has them. Accept shows only for pending or claimed, Decline only for claimed; a confirmed payment shows the done state with a "Back" link when `return_to` is valid, and any other status is read-only. Another vendor's id is a 404.
- `page.dom.test.tsx` - jsdom tests for the states above.
