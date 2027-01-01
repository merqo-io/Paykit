# profile

Vendor account settings. `page.tsx` establishes the vendor session, loads the
shared profile and reads auth metadata defensively before rendering
`profile-form.tsx`. The title block is the shared `PageHeader`.

`actions.ts` validates business-name and social-link input and calls the
owner-scoped `patch_vendor_profile` RPC. Each write changes only the submitted
field, preserving concurrent edits to the other column. Missing rows are
provisioned atomically; empty social links explicitly clear links.

The page header has no eyebrow. The client form saves display name, avatar metadata and password through
`supabase.auth.updateUser`. These belong to the shared Supabase account.
The form has two groups, Business (name, links) and Account (picture, display
name, email, password); each field saves on its own. It composes shared sections, social-link fields and image uploader from
`@merqo/ui`; `lib/image-upload-adapter.ts` uploads to the supported public
bucket and contains best-effort cleanup. A successful avatar replacement removes
the previous object; returned save errors restore the visible previous avatar
and attempt unused-upload cleanup. Uncertain network outcomes must not be
interpreted as proof that a metadata write did not commit.

`useAsyncAction` from `@merqo/ui` supplies the per-call pending/error contract.
Action and DOM tests cover validation, field patches, account updates and form
failures; mocked tests do not establish database grants or live shared-session
behavior.

The page header keeps its default bottom margin: this page spaces its sections with `space-y-*`, which a `mb-0` on the header would cancel.

The Telegram alerts card (`telegram-alerts.tsx`, then `telegram-card.tsx` around `VendorTelegramSection` from `@merqo/ui`) sits below the form, streamed behind a skeleton so a slow merqo never holds up the page. A status merqo cannot give is shown as unknown, never as connected. Once connected, the card has a Send test button and announces the result under it. `telegram-actions.ts` takes the vendor id from the session only, rate limits connect links, and allows five test messages an hour per vendor, refusing them if the limiter cannot answer. The connection is shared by all merqo kits, so disconnecting stops their messages too.

`telegram-card.dom.test.tsx` covers connecting, refused links, disconnecting and the Send test states. After a send it waits for the button to leave its pending label and return before it asserts the button is enabled again.

## Tab title

`page.tsx` exports `metadata.title = "Profile"`, which the root layout's `%s | paykit` template turns into "Profile | PayKit". `src/app/page-titles.test.ts` checks it.

## Parent

[dashboard](../README.md)

`profile-form.tsx` renders its inline errors through `@merqo/ui`'s `FormError`, which adds `role="alert"`.

The Links group is described by its inline error (`aria-describedby`); `SocialLinksFields` inputs are owned by `@merqo/ui`, so the error is tied to the group rather than each input.

Page chrome here (PageHeader) comes from `@merqo/ui`; PayKit keeps no local copy.

Buttons, inputs, dialogs, badges and the other shared primitives here are imported from `@merqo/ui/primitives`, not from a local `components/ui` copy.

Signed-out and stale-terms vendors come back here after sign-in or terms acceptance: the page passes its own path and query to `getVendorSession` as `returnTo`.

## Page width

The profile page sits in `PageContainer` from `@merqo/ui` at the `form` width, and carries no `max-w-*` class of its own. Its `loading.tsx` uses `FormLoading`, the same width.
