import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

/**
 * @file Accessibility gates (axe-core).
 *
 * Lighthouse already asserts accessibility, but only against the public landing
 * page — the authenticated app (dashboard, settings) and the reader were never
 * measured, so regressions there were invisible to CI. These specs run axe on
 * those surfaces.
 *
 * The auth bypass cookie is honoured because playwright.config.ts sets
 * E2E_TEST_MODE=true for the web server (see src/lib/test-auth.ts), which lets
 * /library and /settings render instead of 302-ing to /login.
 */

/**
 * Rules that Neurodiversity/WCAG 2.2 "AA" asks for but which this codebase
 * cannot satisfy yet. Each entry must name the tracking item in UI_UX_AUDIT.md
 * — never add a rule here to make a real failure disappear.
 */
const KNOWN_GAPS: Record<string, string> = {
  // P3: loading spinners and skeleton cards have no aria-busy/role="status".
  'aria-progressbar-name': 'P3 — spinner loading states',
  // P1 dashboard theme migration left a few decorative semantic-colour labels.
  'color-contrast': 'P0 fixed; residual hardcoded palettes tracked in UI_UX_AUDIT',
};

const IMPACT_FILTER = ['serious', 'critical'];

const MOCK_COMIC = {
  id: 'comic-e2e-001',
  title: 'Batman: Year One',
  filehash: 'abc123def456',
  pageCount: 2,
  coverUrl: null,
  series: 'Batman',
  issue: 1,
  year: 1987,
  rating: null,
  isFavorite: false,
  syncStatus: null,
  addedAt: new Date().toISOString(),
  lastReadAt: null,
  progress: null,
};

/**
 * The dashboard and reader render client-side from API data, and CI's e2e job
 * has no database — so mirror the mocking convention in
 * e2e/upload-read-progress.spec.ts rather than depending on seeded rows.
 */
async function mockAppData(page: Page) {
  await page.route(/\/api\/auth\/session/, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        user: {
          id: 'user-e2e-001',
          name: 'E2E User',
          email: 'e2e@comet.test',
          plan: 'FREE',
          role: 'USER',
          hasCompletedOnboarding: true,
          defaultReadingMode: 'single-page',
          theme: 'dark',
        },
        expires: new Date(Date.now() + 86_400_000).toISOString(),
      }),
    }),
  );

  await page.route(/\/api\/library/, (route, request) =>
    request.method() === 'GET'
      ? route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            data: [MOCK_COMIC],
            pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
          }),
        })
      : route.continue(),
  );

  await page.route(/\/api\/comics\/comic-e2e-001(?!.*progress)/, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(MOCK_COMIC),
    }),
  );

  await page.route(/\/api\/comics\/comic-e2e-001\/progress/, (route, request) =>
    request.method() === 'GET'
      ? route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ lastPage: 0, totalPages: 2, readStatus: 'UNREAD' }),
        })
      : route.fulfill({ status: 200, contentType: 'application/json', body: '{}' }),
  );

  await page.route(/\/api\/notifications/, (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }),
  );
}

async function analyze(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();

  return results.violations.filter(
    (violation) => IMPACT_FILTER.includes(violation.impact ?? '') && !KNOWN_GAPS[violation.id],
  );
}

function describeViolations(violations: Awaited<ReturnType<typeof analyze>>) {
  return violations
    .map((v) => `${v.id} (${v.impact}): ${v.help} — ${v.nodes.length} node(s)`)

    .join('\n');
}

test.describe('Accessibility gates', () => {
  test.beforeEach(async ({ context }) => {
    await context.addCookies([
      { name: '__COMET_TEST_BYPASS', value: '1', domain: 'localhost', path: '/' },
    ]);
  });

  test('landing page has no serious or critical axe violations', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('main')).toBeVisible();

    const violations = await analyze(page);
    expect(violations, describeViolations(violations)).toEqual([]);
  });

  test('login page has no serious or critical axe violations', async ({ page }) => {
    await page.goto('/login', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('form')).toBeVisible();

    const violations = await analyze(page);
    expect(violations, describeViolations(violations)).toEqual([]);
  });

  test('dashboard has no serious or critical axe violations', async ({ page }) => {
    await mockAppData(page);
    await page.goto('/library', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('main')).toBeVisible();

    const violations = await analyze(page);
    expect(violations, describeViolations(violations)).toEqual([]);
  });

  test('settings has no serious or critical axe violations', async ({ page }) => {
    await page.goto('/settings', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('main')).toBeVisible();

    const violations = await analyze(page);
    expect(violations, describeViolations(violations)).toEqual([]);
  });

  test('reader has no serious or critical axe violations', async ({ page }) => {
    await mockAppData(page);
    await page.goto('/reader/comic-e2e-001', { waitUntil: 'domcontentloaded' });

    // The reader renders its own chrome while page bitmaps load; the `role=main`
    // landmark only appears once pages decode, which needs a real archive blob.
    // Assert on the controls that are always present instead.
    await expect(page.getByRole('button', { name: 'Next page' })).toBeVisible();

    const violations = await analyze(page);
    expect(violations, describeViolations(violations)).toEqual([]);
  });
});
