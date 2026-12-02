// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * Design-token contrast guard (WCAG 2.1 §1.4.3).
 *
 * Text colours are defined once in `src/app/globals.css`. A token that fails
 * AA is invisible in review — it reads as "a bit dim" on one screen and is
 * unusable on another. These assertions pin the shipped ratios so a palette
 * tweak that regresses accessibility fails the unit suite instead of a user.
 */

const CSS_PATH = path.resolve(process.cwd(), 'src/app/globals.css');

/** Relative luminance per WCAG 2.1. */
function luminance(hex: string): number {
  const channels = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = channels.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Extracts `--color-<name>: #hex;` values from the block whose selector matches. */
function tokensFor(css: string, selector: string): Record<string, string> {
  // Prettier may split a selector list across lines (`:root,\n.theme-dark {`),
  // so match on the first selector fragment and then walk to its opening brace.
  const first = selector.split(',')[0].trim();
  const start = css.indexOf(first);
  if (start === -1) throw new Error(`Selector ${selector} not found in globals.css`);
  const block = css.slice(start, css.indexOf('}', start));
  const tokens: Record<string, string> = {};
  for (const [, name, value] of block.matchAll(/--color-([a-z0-9-]+):\s*(#[0-9a-fA-F]{6})/g)) {
    tokens[name] = value;
  }
  return tokens;
}

const css = readFileSync(CSS_PATH, 'utf8');

describe('design token contrast (WCAG AA, normal text)', () => {
  it('dark theme text and muted text pass on every dark surface', () => {
    const dark = tokensFor(css, ':root, .theme-dark');
    const surfaces = ['bg', 'surface', 'surface-2'];

    for (const surface of surfaces) {
      for (const fg of ['text', 'text-muted']) {
        const ratio = contrastRatio(dark[fg], dark[surface]);
        expect(ratio, `--color-${fg} on --color-${surface}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('light theme text and muted text pass on every light surface', () => {
    const light = tokensFor(css, '.theme-light');
    for (const surface of ['bg', 'surface', 'surface-2']) {
      for (const fg of ['text', 'text-muted']) {
        const ratio = contrastRatio(light[fg], light[surface]);
        expect(ratio, `--color-${fg} on --color-${surface}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('sepia theme text and muted text pass on its background', () => {
    const sepia = tokensFor(css, '.theme-sepia');
    for (const fg of ['text', 'text-muted']) {
      const ratio = contrastRatio(sepia[fg], sepia.bg);
      expect(ratio, `--color-${fg} on --color-bg`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('status colours remain readable on the dark background', () => {
    const dark = tokensFor(css, ':root, .theme-dark');
    for (const status of ['success', 'warning', 'error', 'accent']) {
      const ratio = contrastRatio(dark[status], dark.bg);
      expect(ratio, `--color-${status} on --color-bg`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('the accent is legible on every theme background', () => {
    // One primary accent across the whole app — it must clear AA wherever it
    // is used as text/icon colour, which is why light and sepia darken it.
    for (const [selector, surface] of [
      [':root, .theme-dark', 'bg'],
      ['.theme-light', 'bg'],
      ['.theme-sepia', 'bg'],
    ] as const) {
      const theme = tokensFor(css, selector);
      const ratio = contrastRatio(theme.accent, theme[surface]);
      expect(ratio, `${selector} accent on its background`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('status hues are legible on every theme background', () => {
    // status colours are semantic (success/warning/error), used for badges,
    // toasts and notification icons — they must survive every theme.
    for (const [selector, surface] of [
      [':root, .theme-dark', 'bg'],
      ['.theme-light', 'bg'],
      ['.theme-sepia', 'bg'],
    ] as const) {
      for (const status of ['success', 'warning', 'error']) {
        const ratio = contrastRatio(
          tokensFor(css, selector)[status],
          tokensFor(css, selector)[surface],
        );
        expect(ratio, `${selector} --color-${status} on background`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('every semantic token used in classnames is registered in @theme', () => {
    // A token can exist in :root yet never be registered under `@theme inline`,
    // in which case Tailwind emits NO css for `bg-comet-<token>` and the
    // element silently renders transparent. Assert both halves exist.
    const theme = css.slice(css.indexOf('@theme inline'));
    for (const token of ['success', 'warning', 'error', 'accent']) {
      expect(theme, `@theme must register --color-comet-${token}`).toContain(
        `--color-comet-${token}:`,
      );
    }
  });

  it('the app accent matches the marketing brand accent', () => {
    // These drifted once — the app used violet while marketing used orange, and
    // the product changed identity at the sign-in boundary. Pin them together.
    const dark = tokensFor(css, ':root, .theme-dark');
    expect(dark.accent, 'app --color-accent must equal --color-comet-orange').toBe(
      dark['comet-orange'],
    );
  });

  it('warning is visually distinct from the orange brand accent', () => {
    // Both are warm; if they converge, a warning badge reads as a CTA.
    const dark = tokensFor(css, ':root, .theme-dark');
    expect(dark.warning, 'warning must not equal the brand accent').not.toBe(dark.accent);
  });
});
