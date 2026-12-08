// Functional checks of the integrated SAP ERP module. It is served exactly as
// the protected content route serves it (same <head> bootstrap), inside an
// iframe on a host page, so these tests need no Supabase configuration.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type FrameLocator, type Page } from '@playwright/test';

const ORIGIN = 'http://sap.test';
const SOURCE = readFileSync(join(process.cwd(), 'modules', 'sap-erp', 'index.html'), 'utf8');

function moduleHtml(access: string) {
  const boot = `<script>window.__ACCESS__=${JSON.stringify({ id: access, app: 'sap-erp', api: `/api/access/${access}/erp` })};window.__CLASSROOM__=${JSON.stringify(access)};</script>`;
  return SOURCE.replace(/<head[^>]*>/i, (m) => m + boot);
}

async function serve(page: Page, errors: string[]) {
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('dialog', (d) => d.accept());
  await page.route(`${ORIGIN}/**`, (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === '/host') {
      return route.fulfill({
        contentType: 'text/html',
        body: `<!doctype html><title>host</title><iframe id="f" src="/app/${url.searchParams.get('c')}" style="width:100%;height:95vh;border:0"></iframe>`,
      });
    }
    return route.fulfill({ contentType: 'text/html', body: moduleHtml(url.pathname.split('/')[2] ?? 'x') });
  });
}

async function open(page: Page, access: string): Promise<FrameLocator> {
  await page.goto(`${ORIGIN}/host?c=${access}`);
  const f = page.frameLocator('#f');
  await expect(f.locator('#app')).toBeVisible();
  return f;
}

async function run(f: FrameLocator, code: string) {
  await f.locator('#cmd').fill(code);
  await f.locator('#cmd').press('Enter');
}

test.describe('SAP ERP module', () => {
  test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop', 'desktop layout only'));

  test('opens directly, uses neutral wording and keeps data per access session', async ({ page }) => {
    const errors: string[] = [];
    await serve(page, errors);
    const f = await open(page, 'access-a');
    await expect(f.locator('#login, #pw')).toHaveCount(0);
    await expect(f.locator('#ex')).toHaveText('Tasks');
    await f.locator('#ex').click();
    await expect(f.locator('#scr')).toContainText('500 accounting documents');
    await expect(f.locator('body')).not.toContainText(/training|simulat|practice|demo/i);
    await run(f, 'FB03');
    await expect(f.locator('#ttl')).not.toHaveText('');
    const keys = await page.frames()[1].evaluate(() => Object.keys(localStorage).sort());
    expect(keys.every((k) => k.startsWith('sap3:'))).toBe(true);
    expect(errors).toEqual([]);
  });

  test('every transaction opens without script errors', async ({ page }) => {
    const errors: string[] = [];
    await serve(page, errors);
    const f = await open(page, 'access-tc');
    const codes = await page.frames()[1].evaluate(() => [...document.querySelectorAll('#cl option')].map((o) => (o as HTMLOptionElement).value.split(' ')[0]));
    expect(codes.length).toBeGreaterThan(10);
    for (const code of codes) {
      await run(f, code);
      await expect(f.locator('#msg')).not.toHaveClass('e');
    }
    expect(errors).toEqual([]);
  });

  test('keeps only the current and two most recent access sessions in the browser', async ({ page }) => {
    const errors: string[] = [];
    await serve(page, errors);
    for (const id of ['s1', 's2', 's3', 's4']) {
      const f = await open(page, id);
      await f.locator('#rst').click(); // reset saves the data set for this session
    }
    const keys = await page.frames()[1].evaluate(() => Object.keys(localStorage).sort());
    expect(keys).toEqual(['sap3:__index', 'sap3:s2', 'sap3:s3', 'sap3:s4']);
    expect(errors).toEqual([]);
  });
});
