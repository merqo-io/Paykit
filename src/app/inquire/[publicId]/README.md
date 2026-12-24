# inquire/[publicId]

## Purpose

`/inquire/{public_id}`: where a client asks a vendor about booking them. The
`public_id` is a random 16-hex value from `inquiry_forms`, so the URL never
shows the vendor id. An unknown id and a form the vendor turned off both
answer 404. A failed read of the form is not a 404: the page asks to try again,
and the action answers its retry message. The route carries `noindex` and `no-referrer` (metadata and the
`next.config.ts` header rule).

## Contents

- `page.tsx`: reads the enabled form with `loadPublicForm` and renders
  `InquiryForm` with the business name, the vendor's terms (if set) and the
  render time from `formRenderedAt()`.
- `inquiry-form.tsx`: client form: inputs are 44px tall with 16px text; the terms checkbox links the booking terms without showing the version number; name, phone, optional event date and a
  message, the terms tick box (only when the vendor set terms) and
  `@merqo/ui`'s `DataCollectionNotice`. It has no marketing consent box.
  Also renders the hidden `started_at` and the off-screen `website`
  honeypot.
- `actions.ts`: `submitInquiryAction(publicId, prev, formData)`. In order: a
  malformed id is refused; a filled honeypot or a submit under
  `MIN_FILL_MS` (3 s) after render answers "sent" and stores nothing; Zod
  validation; `inquiryAllowed` (5 per address per 10 minutes, then 30 per
  form per hour); the form is read again, so turning it off takes effect at
  once; `submitInquiry` stores it and alerts the vendor.
- `not-found.tsx`: the 404 body for an unknown or disabled form, with the next step (check the link or contact the business). Action errors also say to contact the business directly where retrying will not help.

## Verification

`actions.test.ts` covers each refusal and the bot paths. `inquiry-form.dom.test.tsx`
covers the notice wording, the terms box and the hidden fields.
`page.dom.test.tsx` covers the 404 and the noindex metadata.

## Parent

[inquire](../README.md)

Buttons, inputs, dialogs, badges and the other shared primitives here are imported from `@merqo/ui/primitives`, not from a local `components/ui` copy.

The submit error renders through the shared `FormError`.

The form keeps what the client typed after a server error: it submits through `submitKeepingValues` (`@/components/submit-keeping-values`) and keeps its `action`, so it still submits before JavaScript loads.
