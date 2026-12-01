# Comet — Colour Scheme Guide

> Why the old palette caused whiplash, and the schemes that fix it.
> Generated: 2026-12-01 · Measured against WCAG 2.1 §1.4.3.

---

## The whiplash, quantified

Before this pass the app mixed **six** accent hues across adjacent surfaces. Counts are
`className` occurrences:

| Surface | Primary accent used | Count |
|---|---|---|
| Marketing (`app/page.tsx`, pricing) | orange `#ff5a00` + lime | 89 |
| Auth (login, register) | orange + **lime** | 36 |
| Dashboard | violet `comet-accent` `#8b7cf6` | 219 |
| Settings | violet + a `blue-600 → purple-600` gradient | — |
| Library, reader, bookmarks | **blue** `#3b82f6` | ~90 |
| Onboarding | blue + **indigo** orbs | — |
| Error / 404 | blue `#3b82f6` | — |

Two distinct primary brands (orange *and* violet), a third primary hiding in the library
screens (blue), and three secondary hues (lime, indigo, purple) competing for the same
"accent" role. That is the whiplash: a user crosses a route boundary and the product
changes identity.

There was also a literal one: the library loading and error screens used
`bg-gradient-to-br from-blue-300 via-purple-200 to-pink-200` — pastel blue into purple
into pink behind otherwise-dark UI.

---

## The constraint that drives every scheme

Saturated accents **cannot** be used as text on light backgrounds. Measured:

| Accent | on `#0a0a0f` (dark) | on `#ffffff` (light) | on sepia `#f4ecd8` |
|---|---|---|---|
| orange `#ff5a00` | 6.32 ✅ | 3.13 ❌ | 2.5 ❌ |
| violet `#8b7cf6` | 5.94 ✅ | 3.33 ❌ | 2.7 ❌ |
| blue `#3b82f6` | 5.37 ✅ | 3.68 ❌ | 1.9 ❌ |
| teal `#2dd4bf` | 10.61 ✅ | 1.86 ❌ | — |
| cyan `#22d3ee` | 10.93 ✅ | 1.81 ❌ | — |
| lime `#a3e635` | 13.10 ✅ | 1.51 ❌ | — |
| green `#5ee08a` | 11.76 ✅ | 1.68 ❌ | — |

So every viable scheme needs **one light-theme-safe variant** of its accent, tuned per
background. That is why the tokens are per-theme, not global.

---

## Scheme 1 — "Deep Space Blue" (recommended, implemented)

One primary hue everywhere; warm orange kept as a secondary marketing accent.

| Role | Dark theme | Light theme | Sepia theme |
|---|---|---|---|
| Primary accent | `#3b82f6` (5.37:1) | `#2563eb` (5.17:1) | `#1e40af` (7.41:1) |
| Accent hover | `#60a5fa` | `#1d4ed8` | `#1d4ed8` |
| Secondary (warm) | `#ff5a00` (6.32:1) | — | — |
| Success / brand green | `#4caf82` (7.30:1) | `#15803d` (5.02:1) | `#15803d` (5.02:1) |
| Body text | `#e8e8f0` (16.2:1) | `#18181b` (17.7:1) | `#433422` (10.2:1) |
| Muted text | `#8f8fae` (5.37:1) | `#63636b` (5.95:1) | `#6b5a48` (5.61:1) |

**Why it works:** blue reads as "navigate/act" on every platform, survives being both a
fill and a text colour in all three themes, and leaves warm orange free to mean
*marketing-only* emphasis. This is what ships in `globals.css` now.

**Trade-off:** blue is the most common SaaS accent — safe, not distinctive.

---

## Scheme 2 — "Comet Orange" (brand-forward alternative)

Make the existing hero orange the single primary, and drop blue entirely.

| Role | Dark | Light | Sepia |
|---|---|---|---|
| Primary accent | `#ff5a00` (6.32:1) | `#c2410c` (5.18:1) | `#9a3412` (6.21:1) |
| Hover | `#e65100` | `#9a3412` | `#7c2d12` |
| Secondary | slate `#94a3b8` | slate `#475569` | slate `#57534e` |

**Why it works:** the orange is already on every marketing and auth surface, so this is
the smallest possible migration — only the dashboard/reader/library blue→orange swaps
change. Highest brand recognition.

**Trade-off:** orange is the worst hue for status semantics; it collides with warning and
error unless those move to amber/red exclusively. Also weaker on sepia (warm on warm).

---

## Scheme 3 — "Comet Violet" (the dashboard's existing identity)

Make violet canonical and remove blue + orange-as-primary.

| Role | Dark | Light | Sepia |
|---|---|---|---|
| Primary accent | `#8b7cf6` (5.94:1) | `#6d28d9` (7.1:1) | `#5b21b6` (7.63:1) |
| Hover | `#a08ff8` | `#5b21b6` | `#4c1d95` |
| Warm accent (marketing) | `#ff7830` | — | — |

**Why it works:** violet is the most distinctive of the three and the dashboard is the
highest-time surface for a reader, so it already *feels* like the product. No collision
with warning/error hues.

**Trade-off:** violet-on-orange marketing is a two-hue clash unless orange is demoted to
decoration; violet also has the weakest light-theme headroom of the three.

---

## Scheme 4 — "Monochrome + single signal" (most restrained)

Neutral UI with **one** signal colour reserved for interactivity.

| Role | Dark | Light | Sepia |
|---|---|---|---|
| Primary accent | `#e8e8f0` (16.2:1) on ink buttons | `#18181b` | `#433422` |
| Signal (links, active, progress) | `#3b82f6` | `#2563eb` | `#1e40af` |
| Status success / warn / error | `#4caf82` / `#f5a623` / `#e05c5c` | darkened per theme | darkened per theme |

**Why it works:** nothing competes with the artwork — the right call for a comic reader
where cover art is the content. Status colours remain the only saturated hues.

**Trade-off:** least "branded"; marketing pages lose their orange identity entirely.

---

## Recommendation

Ship **Scheme 1 (Deep Space Blue)** — it is already implemented and every token is
asserted by `src/lib/__tests__/design-tokens.test.ts`. Keep orange only on marketing as a
*secondary*, never as the app's primary, so route changes no longer change the brand.

If you want more product personality than blue allows, **Scheme 3** is the better
long-term bet — it is the only one that is both distinctive and status-safe.

---

## Rules that keep it consistent

1. **One primary.** `--color-accent` is the only "this is interactive" hue. Brand hues
   (orange/green) decorate, they never indicate state.
2. **Never hardcode a palette hue** for primary actions — use `bg-comet-accent`,
   `text-comet-accent`, `border-comet-accent`. The blue/violet split existed purely
   because `#3b82f6` was typed 90 times instead of referenced.
3. **Status hues are reserved**: success = green, warning = amber, error = red. They may
   not double as accents.
4. **Per-theme darkening is mandatory.** Any accent added must have a light and sepia
   variant measured ≥ 4.5:1, or the contrast test will fail the build.
5. **Gradients must be token-based.** Decorative orbs use `bg-comet-accent/10` and
   `bg-comet-orange/10`; no `from-blue-300 via-purple-200 to-pink-200`.
6. **A token in `:root` is not a token.** It must also be registered under
   `@theme inline` or Tailwind emits no CSS and the element renders transparent —
   `--color-success` shipped broken this way until 2026-12-01.

---

## Status semantics

State colour is meaning, not brand. These moved from ad-hoc Tailwind hues
(`green-500`, `amber-500`, `red-500`, `rose-500`, `emerald-400`) to tokens so the same
state reads identically in a badge, a toast and a notification icon:

| State | Token | Dark | Light | Sepia |
|---|---|---|---|---|
| Success / synced / online | `bg-comet-success` | `#4caf82` (7.30:1) | `#166534` (7.13:1) | `#166534` (6.06:1) |
| Warning / pending / near-limit | `bg-comet-warning` | `#f5a623` (9.75:1) | `#92400e` (7.09:1) | `#92400e` (6.02:1) |
| Error / failed / offline | `bg-comet-error` | `#e05c5c` (5.51:1) | `#b91c1c` (6.47:1) | `#b91c1c` (5.50:1) |

The light and sepia values are darkened versions of the same hue — the saturated dark
values are 3.5:1 (green) and 4.3:1 (red) on white, i.e. below AA for text.

Surfaces using status semantics: comic sync badges, collection sync badges, toast
variants, notification type icons, network status indicator, admin health dots, the
pricing/LP "All Systems Operational" pill, onboarding success/error blocks, and auth
form error/match states.

### The "sync" badges

Cards previously used `bg-blue-600/90` for **Pinned** while blue simultaneously meant
*primary action* everywhere else — a semantic/accent collision. Pinned is now
`bg-comet-ink/90 border-comet-accent/40` (neutral with an accent edge), Synced is
`bg-comet-success`, Syncing is `bg-comet-warning`, Error is `bg-comet-error`. The
"Cloud Sync Available" overlay uses the accent, since its action *is* primary navigation.

