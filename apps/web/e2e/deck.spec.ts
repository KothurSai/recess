import { readFileSync } from 'node:fs';
import { expect, test, type Browser } from '@playwright/test';

const PW = 'correct horse battery';
async function account(browser: Browser, name: string, phone = false) {
  const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : {});
  const page = await ctx.newPage();
  const username = `${name}${Date.now().toString(36).slice(-5)}${Math.random().toString(36).slice(2, 5)}`;
  expect((await page.request.post('/api/auth/register', { data: { username, email: `${username}@example.com`, password: PW, displayName: username, ageConfirmed: true } })).ok()).toBe(true);
  return { page, username };
}

test('Trump Cards: two players call and reveal to the end, and the card lands in the album', async ({ browser }) => {
  test.setTimeout(240_000);
  const a = await account(browser, 'dealer', true);
  const b = await account(browser, 'rival');
  await a.page.goto('/album');
  await expect(a.page.getByText('0 of 32 collected')).toBeVisible();
  await a.page.getByRole('button', { name: 'Play Trump Cards' }).click();
  await a.page.waitForURL('**/r/*');
  await a.page.getByRole('radio', { name: '10', exact: true }).last().click();
  await b.page.goto(new URL(a.page.url()).pathname);
  await b.page.getByRole('button', { name: 'I’m ready' }).click();
  await a.page.getByRole('button', { name: 'Start game' }).click();
  const rematch = a.page.getByRole('button', { name: 'Rematch' });
  let calls = 0;
  for (let i = 0; i < 600 && !(await rematch.isVisible()); i++) {
    for (const [me, other] of [[a.page, b.page], [b.page, a.page]] as const) {
      const luck = me.getByRole('button', { name: /^Play Luck, \d+$/ });
      if (!(await luck.isVisible())) continue;
      // Only the leader's own numbers can be pressed; the other player just sees their card.
      expect(await other.getByRole('button', { name: /^Play Luck/ }).count()).toBe(0);
      if (await luck.click({ timeout: 1500 }).then(() => true, () => false)) calls++;
    }
    await a.page.waitForTimeout(200);
  }
  expect(calls).toBeGreaterThanOrEqual(5);
  const got = a.page.getByRole('link', { name: 'New card for your album: Trump Cards' });
  await got.click();
  await expect(a.page.getByText('1 of 32 collected')).toBeVisible();
  await a.page.getByRole('radio', { name: 'Collected' }).click();
  await a.page.getByRole('button', { name: 'Trump Cards, plain edge' }).click();
  await expect(a.page.getByRole('dialog').getByText(/more mastery points to Regular/)).toBeVisible();
});

test('the ID card saves as a real picture', async ({ browser }) => {
  const { page, username } = await account(browser, 'photo');
  await page.goto('/home');
  const d = page.getByRole('dialog', { name: 'Your daily reward' });
  await d.waitFor({ timeout: 4000 }).then(() => d.getByRole('button', { name: 'Close' }).click(), () => undefined);
  await expect(d).toBeHidden();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Share my ID card' }).click()]);
  expect(dl.suggestedFilename()).toBe(`recess-id-${username}.png`);
  const png = readFileSync((await dl.path())!);
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1080, 1080]);
  await dl.saveAs('e2e-shots/id-card.png');
});

test('the front page deals cards you can open, on a phone and a laptop', async ({ browser }) => {
  for (const viewport of [{ width: 390, height: 844 }, { width: 1366, height: 860 }]) {
    const page = await (await browser.newContext({ viewport })).newPage();
    await page.goto('/');
    await expect(page.getByRole('list', { name: 'A few of the games' }).getByRole('link', { name: 'Kabaddi' })).toBeVisible();
    await page.waitForTimeout(1200);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(viewport.width);
    await page.getByRole('list', { name: 'A few of the games' }).getByRole('link', { name: 'Kabaddi' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Kabaddi' })).toBeVisible();
  }
});
