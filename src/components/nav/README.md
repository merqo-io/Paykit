# nav

Dashboard navigation components with no PayKit imports, so they can be lifted
into `@merqo/ui` later. They render `NavLinkItem`s (`types.ts`); the PayKit
adapter in `src/app/dashboard/dashboard-nav.tsx` builds those from `src/lib/nav.ts`.

- `bottom-tab-bar.tsx` — phone tab bar, fixed to the bottom, safe-area aware, with a count badge and a More trigger that is marked current on a More-sheet page. Hidden from `lg` and in print. `tab-bar-height.ts` holds the shared tab height and the offset `PageShell` uses to sit above it.
- `more-sheet.tsx` — bottom sheet with setup pages, an optional "Setup guide" row (the caller passes its action) and legal links. Closes itself when the viewport reaches `lg` (via `@merqo/ui`'s `useMediaQuery`).
- `side-rail.tsx` — left rail from `lg`.

Tabs and sheet rows draw the focus ring inside their own box, which the screen edge and the sheet's scroller would otherwise cut off; rail links draw it outside with a gap.

`nav.dom.test.tsx` covers all three.
