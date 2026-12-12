import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const B = '/index-tff/';
const view = (p: Page) => p.locator('body').getAttribute('data-view');

// Every test fails on a console error or warning, or an uncaught exception.
test.beforeEach(async ({ page }) => {
  const errs: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') errs.push(`${m.type()}: ${m.text()}`);
  });
  page.on('pageerror', (e) => errs.push(`pageerror: ${e.message}`));
  await page.route(/youtube/, (r) => r.fulfill({ contentType: 'text/html', body: '<p>yt</p>' }));
  (page as Page & { errs: string[] }).errs = errs;
});
test.afterEach(async ({ page }) => {
  expect((page as Page & { errs: string[] }).errs).toEqual([]);
});

for (const v of ['cube', 'room', 'index', 'books', 'secret']) {
  test(`#${v} loads from its hash`, async ({ page }) => {
    await page.goto(`${B}#${v}`);
    await expect.poll(() => view(page)).toBe(v);
    expect(new URL(page.url()).hash).toBe(`#${v}`);
  });
}

test('an unknown hash gives a landing view', async ({ page }) => {
  await page.goto(`${B}#nonsense`);
  await expect.poll(() => view(page)).toMatch(/^(cube|room|index)$/);
});

test('typing "tff" opens the secret room', async ({ page }) => {
  await page.goto(`${B}#index`);
  await expect.poll(() => view(page)).toBe('index');
  await page.keyboard.type('tff');
  await expect.poll(() => view(page)).toBe('secret');
  expect(new URL(page.url()).hash).toBe('#secret');
});

test('a work opens from the index and closes', async ({ page }) => {
  await page.goto(`${B}#index`);
  const link = page.locator('[data-v=index] [data-id]').first();
  const id = await link.getAttribute('data-id');
  await link.click();
  await expect.poll(() => view(page)).toBe('work');
  expect(new URL(page.url()).hash).toBe(`#work-${id}`);
  await expect(page.locator('[data-v=work] h1')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect.poll(() => view(page)).toBe('index');
  await page.goto(`${B}#work-${id}`);
  await page.locator('[data-v=work] [data-wback]').click();
  await expect.poll(() => view(page)).not.toBe('work');
});

test('the language switch keeps the hash', async ({ page }) => {
  await page.goto(`${B}#work-07`);
  await expect.poll(() => view(page)).toBe('work');
  await page.locator('[data-lang-link=en]').click();
  await expect(page).toHaveURL(/\/index-tff\/en\/#work-07$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await page.goto(`${B}en/#books`);
  await page.locator('[data-lang-link=cs]').click();
  await expect(page).toHaveURL(/\/index-tff\/#books$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'cs');
  // the router swaps the <html> attributes: the view must keep its full height
  expect((await page.locator('.stage').boundingBox())!.height).toBeGreaterThan(600);
});

test('strips: four rows, no work next to itself, no work in two rows', async ({ page }) => {
  await page.goto(`${B}#cube`);
  const btn = page.locator('[data-strips]');
  if ((await btn.getAttribute('aria-pressed')) !== 'true') await btn.click();
  await expect(page.locator('.strips__row')).toHaveCount(4);
  const total = await page.evaluate(
    () => document.querySelectorAll('template[data-work-tpl]').length,
  );
  const r = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('.strips__row')].map((row) =>
      [...row.querySelector('.strips__set')!.children].map((b) => (b as HTMLElement).dataset.work!),
    );
    let next = 0;
    let multi = 0;
    const rowOf: Record<string, number> = {};
    for (const row of rows)
      if (new Set(row).size > 1) row.forEach((id, i) => id === row[(i + 1) % row.length] && next++);
    rows.forEach((row, i) =>
      new Set(row).forEach((id) => {
        if (id in rowOf && rowOf[id] !== i) multi++;
        rowOf[id] = i;
      }),
    );
    return { next, multi, works: Object.keys(rowOf).length };
  });
  expect(r).toEqual({ next: 0, multi: 0, works: total });
});

const AXE_PAGES = [
  '#cube',
  '#room',
  '#index',
  '#books',
  '#secret',
  '#work-09',
  'en/#index',
  'work/04/',
  'en/work/16/',
];
for (const path of AXE_PAGES) {
  test(`axe: ${path}`, async ({ page }) => {
    await page.goto(B + path);
    await page.waitForTimeout(800); // let the view's entry animation finish
    const res = await new AxeBuilder({ page }).analyze();
    const found = res.violations.map(
      (v) => `${v.id} (${v.impact}): ${v.nodes.length} × ${v.nodes[0]?.target.join(' ')}`,
    );
    expect(found).toEqual([]);
  });
}
