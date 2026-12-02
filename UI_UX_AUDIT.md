# Comet 2.0 — UI / UX & Accessibility Audit

> **"The Speed of Light Comic Reader."**
> Evidence-based review of interaction design, visual system, and WCAG 2.2 conformance.
> Generated: 2026-12-01 · Scope: `src/app`, `src/components`, `src/app/globals.css`, CI config.
>
> **Status:** The scorecard and findings describe the pre-remediation baseline. The
> remediation notes below record fixes completed on 2026-12-01 and 2026-12-02. Automated
> axe checks now include contrast without an allow-list; manual assistive-technology
> testing is still outstanding.
>
> **Verification update (2026-12-02):** `npm run test:e2e -- e2e/a11y.spec.ts
> --project=chromium --workers=1` passed all 5 Chromium accessibility checks after
> removing the `color-contrast` allow-list. The suite uses reduced motion to avoid scanning
> transient entry animations. The dev server logged a Prisma connection error because no
> local database was available; this does not replace the outstanding manual pass.

---

## Method

Findings below come from reading the source, not from opinion:

- **Contrast** computed from the literal token values in `src/app/globals.css` and the hardcoded
  Tailwind palette used in components (relative-luminance formula, WCAG 2.1 §1.4.3).
- **Semantics** counted by search across the 59 `.tsx` files in `src/components` and 13 route
  pages in `src/app`.
- **Coverage** checked against `lighthouserc.json` and the unit-test suite.

Where a number is quoted it is reproducible (pair, ratio, file counts). This audit does **not**
replace a manual screen-reader / keyboard pass; it establishes the baseline and the gaps.

---

## Baseline scorecard (before remediation)

| Area | Grade | Notes |
|---|---|---|
| Colour & contrast | **D** | Core muted text fails AA in every theme except light |
| Keyboard operability | **C+** | Reader is strong; dialogs and drag-drop have gaps |
| Screen-reader semantics | **D+** | 1 live region total; zero error/field associations |
| Focus management | **C** | 1 of 6 overlays traps focus correctly |
| Motion / vestibular safety | **B+** | Global + Framer `reducedMotion` honoured; 2 dead code paths |
| Discoverability / help | **C** | Shortcut sheet buried in Settings; no in-reader `?` |
| Automated a11y coverage | **D** | Lighthouse asserts 0.9 on landing page only; no axe in tests |
| Visual consistency | **C−** | Dashboard hardcodes a light palette that ignores the dark theme |

---

## 1. Colour & contrast (WCAG 1.4.3)

Computed ratios for the tokens actually shipped:

### Dark theme (`:root`, `.theme-dark`) — the default

| Foreground | Background | Ratio | AA normal | AA large |
|---|---|---|---|---|
| `--color-text` `#e8e8f0` | `#0a0a0f` | **16.21** | ✅ | ✅ |
| `--color-accent` `#8b7cf6` | `#0a0a0f` | **5.94** | ✅ | ✅ |
| `--color-success` `#4caf82` | `#0a0a0f` | **7.30** | ✅ | ✅ |
| `--color-warning` `#f5a623` | `#0a0a0f` | **9.75** | ✅ | ✅ |
| `--color-error` `#e05c5c` | `#0a0a0f` | **5.51** | ✅ | ✅ |
| **`--color-text-muted` `#6b6b8a`** | `#0a0a0f` | **3.85** | ❌ | ✅ |
| **`--color-text-muted` `#6b6b8a`** | `--color-surface` `#12121a` | **3.63** | ❌ | ✅ |
| **`--color-text-muted` `#6b6b8a`** | `--color-surface-2` `#1c1c2a` | **3.28** | ❌ | ✅ |

### Light theme (`.theme-light`)

| Foreground | Background | Ratio | AA normal |
|---|---|---|---|
| `--color-text` `#18181b` | `#ffffff` | **17.72** | ✅ |
| `--color-text-muted` `#71717a` | `#ffffff` | **4.83** | ✅ |
| `--color-accent` `#6d5ce8` | `#ffffff` | **4.83** | ✅ |

### Sepia theme (`.theme-sepia`)

| Foreground | Background | Ratio | AA normal |
|---|---|---|---|
| `--color-text` `#433422` | `#f4ecd8` | **10.18** | ✅ |
| **`--color-text-muted` `#7b6a58`** | `#f4ecd8` | **4.41** | ❌ (marginal) |

### Hardcoded palette leaking in

The dark dashboard mixes theme tokens with fixed Tailwind neutrals on **white** surfaces:

| Foreground | Background | Ratio | AA normal | Uses |
|---|---|---|---|---|
| **`text-neutral-400` `#a1a1aa`** | `#ffffff` | **2.56** | ❌ | **88 occurrences / 20 files** |
| **`text-neutral-400`** | `neutral-50` `#fafafa` | **2.46** | ❌ | — |
| `text-neutral-700` `#404040` | `#ffffff` | 10.37 | ✅ | — |

**Impact.** `text-comet-muted` is used **150 times across 21 files** — it is the de-facto
secondary-text colour, and it fails AA normal text on every dark surface. `text-neutral-400`
(add another 88 uses) is below AA on white. Placeholder text, section captions, and metadata
subtitles are systematically hard to read for low-vision users.

**Fixes**
1. Raise dark `--color-text-muted` to ≥ `#8f8fae` (≈4.6:1 on `#12121a`); adjust sepia muted to
   ≥ 4.5:1 against `#f4ecd8`.
2. Replace `text-neutral-400` on light surfaces with `text-neutral-500` (`#737373`, 4.74:1) or
   `text-neutral-600`.
3. Add a token-contrast unit test (cheap, pure function) so this cannot regress silently.

---

## 2. Overlays & focus management (WCAG 2.4.3, 2.1.2)

There are six overlay surfaces. Only one is a correct modal:

| Overlay | `role="dialog"` | `aria-modal` | `aria-labelledby` | Focus trap | Escape | Focus restore |
|---|---|---|---|---|---|---|
| `atoms/PremiumModal` | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| `ReaderControls` Jump-to-page | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ |
| `Dashboard/views/MetadataModal` | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| `collections/CreateCollectionModal` | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| `BookmarkPanel` add/edit | ❌ | ❌ | ❌ | ❌ | Esc only | ❌ |
| `friends/{ClubChat,DirectMessage,Profile}Drawer` | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |

`PremiumModal` (`src/components/atoms/PremiumModal.tsx:30-70`) is the reference implementation —
it saves `document.activeElement`, focuses the dialog, wraps Tab/Shift+Tab, closes on Escape, and
restores focus on unmount. The other five should reuse it.

**Fixes**
1. Extract `PremiumModal`'s logic into a shared `useFocusTrap(ref, isOpen)` hook + `<Modal>` shell.
2. Migrate MetadataModal, CreateCollectionModal, BookmarkPanel, and the three drawers to it.
3. Add `aria-labelledby` to each (they all already have a visible title).

---

## 3. Screen-reader semantics

Counts across 59 components:

| Pattern | Count | Verdict |
|---|---|---|
| `aria-label` | 51 (16 files) | 🟡 Cover is decent but concentrated |
| `alt=` literals | 4 | 🟡 Images centralised in `next/image` / `BlobImage` (ok) |
| `role="dialog"` / `aria-modal` | 2 | ❌ See §2 |
| **`aria-live` / `role="status"` / `role="alert"`** | **1** (`SandboxDemo`) | ❌ No announcement of async results |
| **`aria-invalid` / `aria-describedby`** | **0** | ❌ Form errors are visual-only |
| `aria-current` | 3 (sidebar + bottom nav) | ✅ Good |
| `aria-expanded` | 2 (sidebar, filter toggle) | 🟡 Hooks, but no `aria-controls` |
| Skip-to-content link | **0** | ❌ Keyboard users must tab the whole header |
| `<main>` landmark | present on landing/pricing/settings/admin | 🟡 Not on dashboard layout wrapper |

Notable specifics:

- **Toasts are invisible to assistive tech.** `atoms/Toast/Toast.tsx:111-140` renders a fixed
  stack with **no** `role="status"` / `aria-live`. Success/error confirmations are silent to
  screen-reader users.
- **The toast dismiss button has no label.** `Toast.tsx:134-139` is an icon-only `<button>` with
  `<X size={16}/>` and no `aria-label` — an unlabeled control.
- **Toasts auto-dismiss in 3s with no pause** (`Toast.tsx:51`) — WCAG 2.2.1 (timing adjustable)
  and a usability problem for anyone reading slowly.
- **Form errors are purely visual.** No `aria-invalid`, no `aria-describedby` linking an error
  `<p>` to its input anywhere in the codebase (auth, settings, metadata, collections).
- **Labels are not associated.** `SearchFilterBar` renders “Sort By” / “Read Status” as bare
  `<label>` siblings of a `<select>` with **no `htmlFor`/`id`** (`SearchFilterBar.tsx:71-100`,
  plus 9 more labels in that file). Same pattern in `MetadataModal` (16 labels) and
  `CollectionsToolbar`. The visible text is not programmatically tied to the control.

**Fixes**
1. Toast container: `role="status" aria-live="polite"` (and `role="alert"` for `type==='error'`).
2. Give the toast close button `aria-label="Dismiss"`; pause the timer on hover/focus.
3. Add `htmlFor`/`id` (or `aria-labelledby`) to every labelled control; add `aria-invalid` +
   `aria-describedby` to form fields on error.
4. Add a skip link to `RootLayout`.
5. Add `aria-controls` to the filter toggle and sidebar collapse.

---

## 4. Touch targets & mobile ergonomics (WCAG 2.5.8 — 24×24 minimum)

- Icon buttons use `p-1` / `p-1.5` (≈24–28px). Meets the bare 24px minimum, but several are
  below the comfortable 44px for thumb use:
  `ReaderControls.tsx:683` (modal close, `p-1`), `DashboardComicCard.tsx:405-454` (`p-1.5`),
  `ReaderControls.tsx:597` (page number `p-1`).
- Mobile bottom nav is `h-20` with safe-area padding — ✅ (`MobileBottomNav.tsx:27`).
- Viewport is zoom-friendly (`maximumScale: 5, userScalable: true`) — ✅ (`layout.tsx:59-65`).
- `overscroll-behavior-y: none` + tap-highlight suppression → app-like feel; ensure no
  unintended loss of scroll affordance (acceptable for a full-screen reader).

---

## 5. Motion & vestibular safety (WCAG 2.3.3)

Strong foundation:

- Global `@media (prefers-reduced-motion: reduce)` neutralises animation/transition durations
  (`globals.css:313-322`).
- Framer is wrapped in `<MotionConfig reducedMotion="user">` (`providers.tsx:37`).
- `LandingFeatures` threads `isReduced` through variants.

Two defects:

- **Dead reduced-motion computation.** `src/app/(auth)/login/page.tsx:30` and
  `register/page.tsx:58` compute `isReduced` and never use it (eslint confirms). Motion on auth
  pages is therefore **not** actually reduced.
- The global rule targets `animation-duration`, but `translateX(-1200px)` tickers and
  `transform`-based blob keyframes still shift layout under reduced motion if duration is not
  zeroed everywhere — verify the ticker (`globals.css:277-296`).

---

## 6. Discoverability & help

- A rich **interactive keyboard cheat sheet** exists (`KeyboardShortcutsSettings.tsx`) — good
  content — but it lives only in Settings. The reader's own shortcuts (space/arrows/`f`/`b`/`+`/
  `-`/`0`, PageUp/Down) are undocumented **in the reader**, where they are needed.
- No global `?` / `Shift+/` cheat-sheet hotkey (already flagged as P0 in `IMPROVEMENTS.md` §1.2).
- Shortcut list in the sheet omits `ArrowUp/ArrowDown/Home/End/PageUp/PageDown`, which the reader
  actually handles (`ComicReader.tsx:466-551`) — the sheet is incomplete.

---

## 7. Visual-system consistency

The dashboard hardcodes a **light** palette while the app default theme is **dark**:

- `DashboardLayout.tsx:317` → `<main className="... bg-white ...">`
- `MobileBottomNav.tsx:27` → `bg-white/90`
- `SearchFilterBar.tsx:65` → `bg-white/95`
- Dashboard headers/cards use `text-neutral-900` / `border-neutral-100` throughout.

Consequence: the `ThemeManager` dark/sepia themes do **not** apply to the dashboard — a user who
picks “Dark” still gets a white library screen. This is both a consistency and an eye-strain
issue, and it is why the hardcoded neutrals in §1 exist at all.

**Fix.** Convert dashboard surfaces to the theme tokens (`bg-comet-bg`, `bg-comet-surface`,
`text-comet-text`, `text-comet-muted`, `border-comet-border`) so one theme switch drives every
screen.

---

## 8. Automated coverage gaps

- **Lighthouse** asserts `categories:accessibility ≥ 0.9`, but only for `http://localhost:3100/`
  (the public landing page) — `lighthouserc.json:5`. The **authenticated dashboard, reader,
  settings, and checkout are never measured**.
- `axe-core` is only present transitively (Lighthouse); **no `jest-axe` / `@axe-core/playwright`
  assertions** in the 60-file Vitest suite or `e2e/`.
- No visual-regression baselines for dark/sepia themes.

**Fixes**
1. Add `@axe-core/playwright` to `e2e/` and fail on violations for dashboard + reader flows.
2. Add Lighthouse URLs for `/library` and `/reader/[id]` (seeded fixture) or a Pa11y run.
3. Add a pure-function token-contrast test (§1) to the unit suite.

---

## Priority matrix

| # | Finding | Impact | Effort | Priority | Status |
|---|---|---|---|---|---|
| 1 | Muted text fails AA in dark + sepia themes (150 + 88 uses) | High | Low | **P0** | ✅ Fixed |
| 2 | Toasts have no live region; close button unlabeled; 3s no-pause | High | Low | **P0** | ✅ Fixed |
| 3 | Form errors/field labels not programmatically associated | High | Medium | **P0** | ✅ Fixed |
| 4 | Five overlays lack dialog semantics & focus trap | High | Medium | **P1** | ✅ Fixed |
| 5 | Dashboard ignores the theme (hardcoded white) | High | Medium | **P1** | ✅ Fixed |
| 6 | No skip link; no `aria-live` beyond toasts | Medium | Low | **P1** | ✅ Fixed |
| 7 | No axe/E2E a11y gate beyond landing page | High | Medium | **P1** | ✅ Fixed |
| 8 | `isReduced` computed but unused on auth pages | Medium | Low | **P2** | ✅ Fixed |
| 9 | Icon touch targets < 44px in reader/cards | Medium | Low | **P2** | ✅ Fixed |
| 10 | In-reader keyboard cheat sheet (`?`) missing; sheet incomplete | Medium | Low | **P2** | ✅ Fixed |
| 11 | Spinner loading states lack `aria-busy`/`role="status"` | Low | Low | **P3** | ✅ Fixed |

### P0 remediation notes (2026-12-01)

- **Contrast.** Dark `--color-text-muted` `#6b6b8a` → `#8f8fae` (3.28 → **5.37** on
  `--color-surface-2`); sepia muted → `#6b5a48` (4.41 → **5.61**); light muted → `#63636b`
  (4.40 → **4.69** on the darkest light surface — the light theme failed on `--color-surface`,
  not just in theory). All `text-neutral-400` on light surfaces were swapped to
  `text-neutral-600` (2.56 → **7.81**). Dark-surface uses (reader, landing, modals, dark cards)
  were left at `text-neutral-400` where it already passes at 7.76:1.
- **Guard.** `src/lib/__tests__/design-tokens.test.ts` parses `globals.css` and asserts AA for
  every token × surface pair, so a palette regression now fails the unit suite.
- **Toasts.** Each toast message is its own live region (`role="status"`, `role="alert"` for
  errors); dismiss button is labelled; auto-dismiss pauses on hover and focus (WCAG 2.2.1).
- **Forms.** Auth inputs gained accessible names; confirm-password gained `aria-invalid` and a
  spoken match/mismatch message; every error block is `role="alert"`; `SearchFilterBar`,
  `MetadataModal`, `CreateCollectionModal`, and the SettingsPanel button groups now associate
  their labels (`htmlFor`/`aria-labelledby`) and expose `aria-pressed`/`role="group"`.

### P1 remediation notes (2026-12-01)

- **Focus management.** `PremiumModal`'s trap was extracted into `src/hooks/useFocusTrap.ts`
  and every overlay now uses it: BookmarkPanel, both dashboard modals, and the three friends
  drawers. All six move focus in, wrap Tab/Shift+Tab, close on Escape, and restore focus to
  the trigger; all carry `role="dialog"` + `aria-modal` + `aria-labelledby`.
- **Dashboard theme.** Chrome and views now use the design tokens instead of a hardcoded light
  palette, so the Dark/Sepia switch drives the library too. Hero cards and the `ComicLibrary`
  "standard" variant stay white-on-artwork by design — those aren't theme surfaces.
- **Skip link.** A visually-hidden "Skip to content" link appears on focus; every `<main>`
  carries `id="main-content"` + `tabIndex={-1}`.
- **Automated gate.** `e2e/a11y.spec.ts` runs axe-core against the landing, login,
  dashboard, settings and reader routes and fails on serious/critical violations. It
  immediately caught a real bug — the settings back-link was icon-only with no accessible
  name (`link-name`), now fixed. The gate now checks all serious/critical findings without
  an allow-list.

### P2/P3 remediation notes (2026-12-01)

- **Reduced motion.** Both auth forms computed `isReduced` and never read it, so the
  entry animation ran regardless of `prefers-reduced-motion`. It now collapses the
  stagger/slide/spring to a plain fade.
- **Touch targets.** Compact icon buttons in the reader and comic cards grow their *hit
  area* to 44px under `@media (pointer: coarse)` via a `touch-target` utility; the
  visual box and desktop density are unchanged.
- **Shortcut discovery.** `?` in the reader opens a grouped cheat sheet
  (`ShortcutsDialog`) covering navigation, view and bookmark keys, using the shared
  focus trap.
- **Loading states.** Full-page spinners (reader, collection, history, parse, profile,
  notifications, bookmarks) are now `role="status"` live regions with `aria-busy`,
  and the decorative SVGs are hidden from the accessibility tree. That closes
  `aria-progressbar-name`.

### Accessibility verification follow-up (2026-12-02)

- Removed the former `color-contrast` allow-list and corrected the observed failures:
  active navigation and orange CTA text now use a high-contrast dark foreground, and muted
  labels on dark surfaces use brighter theme-safe colors.
- The Chromium axe suite passes 5/5 routes with no serious or critical violations. It
  requests reduced motion before navigation to avoid scanning transient animation frames.
- `src/hooks/__tests__/useFocusTrap.test.tsx` verifies backward Tab wrapping from the dialog
  container, forward wrapping, Escape close, and focus restoration. The hook now wraps
  Shift+Tab when focus is on the dialog container. This focused automated check does not
  constitute a full manual keyboard review.
- Manual keyboard and screen-reader reviews have not been performed.


---

## What is already good (keep it)

- Contrast of primary text, accents, and status colours passes AA in all themes.
- `PremiumModal` is a correct, reusable focus-trapped dialog — use it as the template.
- Navigation uses `aria-current="page"` in both sidebar and mobile bottom nav.
- Framer `reducedMotion="user"` + a global CSS reduced-motion block.
- Drag-and-drop registers `KeyboardSensor` with `sortableKeyboardCoordinates`
  (`DashboardLayout.tsx:228`) — collections are reorderable without a mouse.
- Tokens are centralised in one place (`globals.css`), so contrast fixes are one-line changes.
- Lighthouse already gates accessibility on the entry point; the harness exists to extend.

---

## Remaining work

1. Perform manual keyboard and screen-reader passes with assistive technology; the automated
   axe suite and hook-level keyboard test do not replace them.
