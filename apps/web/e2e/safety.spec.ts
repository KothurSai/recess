import { createHmac } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { expect, test, type Browser, type Page } from '@playwright/test';

const PW = 'correct horse battery';
const uid = (p: string) => `${p.slice(0, 11)}${Date.now().toString(36).slice(-5)}${Math.random().toString(36).slice(2, 5)}`;

/** The daily reward opens by itself on Home. */
const closeReward = async (page: Page) => {
  const d = page.getByRole('dialog', { name: 'Your daily reward' });
  await d.waitFor({ timeout: 4000 }).then(() => d.getByRole('button', { name: 'Close' }).click(), () => undefined);
  await expect(d).toBeHidden();
};
async function account(browser: Browser, name: string, phone = false) {
  const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : {});
  const page = await ctx.newPage();
  const username = uid(name);
  const r = await page.request.post('/api/auth/register', { data: { username, email: `${username}@example.com`, password: PW, displayName: username, ageConfirmed: true } });
  expect(r.ok(), await r.text()).toBe(true);
  const { user } = await r.json();
  await page.goto('/home');
  return { page, username, id: user.id as string };
}
/** Same code an authenticator app would show. */
function totp(secret: string, step = Math.floor(Date.now() / 30_000)) {
  const bits = [...secret].map((c) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5, '0')).join('');
  const key = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)));
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(step));
  const h = createHmac('sha1', key).update(msg).digest();
  const o = h[19]! & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}
/** Give staff roles the way an operator does: from the server's command line. */
const staff = (username: string, role: string) =>
  execFileSync('npm', ['run', 'staff', '-w', '@recess/server', '--', username, role], { cwd: '../..', env: { ...process.env, DATABASE_URL: process.env.E2E_DATABASE_URL ?? process.env.DATABASE_URL ?? '' } });
const befriend = async (a: { page: Page; username: string }, b: { page: Page; username: string }) => {
  await a.page.request.post('/api/friends/requests', { data: { username: b.username } });
  const { incoming } = await (await b.page.request.get('/api/friends/requests')).json();
  await b.page.request.post(`/api/friends/requests/${incoming[0].id}/accept`, { data: {} });
};
async function turnOnTwoStep(page: Page) {
  await page.goto('/settings');
  await page.getByRole('button', { name: 'Turn on' }).click();
  await page.getByLabel('Your password').fill(PW);
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('img', { name: /QR code/ })).toBeVisible();
  const secret = (await page.locator('.select-all.break-all').innerText()).replace(/\s/g, '');
  await page.getByLabel(/6-digit code it shows/).fill(totp(secret, Math.floor(Date.now() / 30_000) - 1));
  await page.getByRole('dialog').getByRole('button', { name: 'Turn on' }).click();
  await expect(page.getByRole('dialog', { name: 'Save your recovery codes' })).toBeVisible();
  const codes = await page.getByRole('dialog').getByRole('listitem').allInnerTexts();
  await page.getByRole('button', { name: 'I’ve saved them' }).click();
  await expect(page.getByText('Two-step sign-in is on')).toBeVisible();
  return { secret, codes };
}

test('two-step sign-in: set up, sign in with a code, then with a recovery code', async ({ browser }) => {
  const u = await account(browser, 'twostep', true);
  const { secret, codes } = await turnOnTwoStep(u.page);
  expect(codes).toHaveLength(8);
  for (const how of ['app', 'recovery']) {
    await u.page.getByRole('button', { name: 'Sign out', exact: true }).last().click();
    await u.page.goto('/login');
    await u.page.getByLabel('Username or email').fill(u.username);
    await u.page.getByLabel('Password').fill(PW);
    await u.page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(u.page.getByRole('heading', { name: 'Enter your code' })).toBeVisible();
    if (how === 'app') {
      await u.page.getByLabel('6-digit code').fill('000000');
      await u.page.getByRole('button', { name: 'Sign in' }).click();
      await expect(u.page.getByText(/isn’t right/)).toBeVisible();
      await u.page.getByLabel('6-digit code').fill(totp(secret));
    } else {
      await u.page.getByRole('button', { name: 'Lost your phone?' }).click();
      await u.page.getByLabel('Recovery code').fill(codes[0]!);
    }
    await u.page.getByRole('button', { name: 'Sign in' }).click();
    await u.page.waitForURL('**/home');
    await u.page.goto('/settings');
  }
});

test('signing out another device from Settings ends it there at once', async ({ browser }) => {
  const a = await account(browser, 'laptop');
  const phone = await (await browser.newContext()).newPage();
  await phone.request.post('/api/auth/login', { data: { identifier: a.username, password: PW } });
  await phone.goto('/home');
  await expect(phone.getByRole('heading', { name: a.username })).toBeVisible();
  await phone.waitForTimeout(500);
  await a.page.goto('/settings');
  await a.page.getByRole('button', { name: 'Sign out all other devices' }).click();
  await expect(a.page.getByText('Signed out one device')).toBeVisible();
  await phone.waitForURL(/\/login/, { timeout: 5000 });
});

test('a guest who signs up keeps their live connection', async ({ browser }) => {
  const page = await (await browser.newContext()).newPage();
  await page.request.post('/api/auth/guest', { data: { displayName: uid('Guest'), ageConfirmed: true } });
  await page.goto('/home');
  await page.waitForTimeout(500);
  await page.goto('/register');
  const name = uid('grown');
  await page.getByLabel('Username').fill(name);
  await page.getByLabel('Email').fill(`${name}@example.com`);
  await page.getByLabel('Password').fill(PW);
  await page.getByRole('checkbox', { name: /18 or older/ }).check();
  await page.getByRole('button', { name: 'Create account' }).click();
  await page.waitForURL('**/home');
  await closeReward(page);
  await page.getByRole('button', { name: /Create a room/ }).click();
  await page.getByRole('button', { name: /^Create .* room$/ }).click();
  await page.waitForURL('**/r/*', { timeout: 5000 });
});

test('report → suspension → appeal → lifted, from both sides', async ({ browser }) => {
  const [mod, bad, good] = [await account(browser, 'monitor'), await account(browser, 'rowdy', true), await account(browser, 'victim')];
  await mod.page.goto('/mod');
  await expect(mod.page.getByRole('heading', { name: 'Moderation desk' })).toBeHidden();
  await expect(mod.page.getByRole('main')).toContainText('torn out of the notebook');
  staff(mod.username, 'admin');
  if (process.env.E2E_STAFF_TWO_STEP) await turnOnTwoStep(mod.page);
  await good.page.goto(`/u/${bad.username}`);
  await good.page.getByLabel('More options').click();
  await good.page.getByRole('button', { name: 'Report', exact: true }).click();
  await good.page.getByLabel('Details').fill('Kept insulting everyone');
  await good.page.getByRole('button', { name: 'Send report' }).click();
  await expect(good.page.getByText(/Report sent/)).toBeVisible();

  await mod.page.goto('/mod');
  const card = mod.page.getByRole('listitem').filter({ hasText: bad.username }).first();
  await expect(card.getByText('Kept insulting everyone')).toBeVisible();
  await card.getByRole('button', { name: 'Decide' }).click();
  await mod.page.getByLabel('What to do').selectOption({ label: 'Suspend' });
  await mod.page.getByLabel('For how long').selectOption({ label: '3 days' });
  await mod.page.getByLabel('Reason').fill('Insulting other players in chat');
  await mod.page.getByRole('button', { name: 'Suspend', exact: true }).click();
  await expect(mod.page.getByText(`Suspended: ${bad.username}`)).toBeVisible();

  // Their open page changes by itself.
  await expect(bad.page.getByRole('heading', { name: 'Your account is suspended' })).toBeVisible({ timeout: 6000 });
  await expect(bad.page.getByText('Insulting other players in chat')).toBeVisible();
  await bad.page.getByLabel('Tell us what happened').fill('Sorry, I lost my temper. It won’t happen again.');
  await bad.page.getByRole('button', { name: 'Send appeal' }).click();
  await expect(bad.page.getByText(/We have your appeal/)).toBeVisible();

  await mod.page.goto('/mod?tab=appeals');
  const appeal = mod.page.getByRole('listitem').filter({ hasText: bad.username });
  await appeal.getByLabel(/Your answer/).fill('Thanks for owning it. Welcome back.');
  await appeal.getByRole('button', { name: 'Lift the suspension' }).click();
  await expect(mod.page.getByText('Suspension lifted')).toBeVisible();
  await bad.page.goto('/home');
  await expect(bad.page.getByRole('heading', { name: bad.username })).toBeVisible();
});

test('challenge a friend, play, and watch the replay from the results and by link', async ({ browser }) => {
  const [a, b] = [await account(browser, 'asha'), await account(browser, 'rohan', true)];
  await befriend(a, b);
  await b.page.reload();
  await a.page.goto('/friends');
  await a.page.getByRole('button', { name: 'Challenge' }).click();
  await a.page.getByRole('dialog').getByRole('button', { name: /Tic Tac Toe/ }).click();
  await a.page.waitForURL('**/r/*');
  await b.page.getByRole('link', { name: 'Join' }).click();
  await b.page.getByRole('button', { name: 'I’m ready' }).click();
  await a.page.getByRole('button', { name: 'Start game' }).click();
  await expect(a.page.getByRole('grid')).toBeVisible();
  const cell = (p: Page, i: number) => p.getByRole('gridcell', { name: new RegExp(`^Row ${Math.floor(i / 3) + 1}, column ${(i % 3) + 1}:`) });
  await expect.poll(async () => (await a.page.getByText(/Your move/).isVisible()) || (await b.page.getByText(/Your move/).isVisible())).toBe(true);
  const [x, o] = (await a.page.getByText(/Your move/).isVisible()) ? [a.page, b.page] : [b.page, a.page];
  for (const [i, c] of [0, 3, 1, 4, 2].entries()) {
    await cell(i % 2 ? o : x, c).click();
    await expect(cell(i % 2 ? x : o, c)).not.toHaveAccessibleName(/empty$/);
  }
  await a.page.getByRole('link', { name: 'Watch the replay' }).click();
  await expect(a.page.getByText('0 of 5')).toBeVisible();
  await a.page.getByRole('button', { name: 'Next move' }).click();
  await expect(a.page.getByText('1 of 5')).toBeVisible();
  await a.page.getByLabel('Move', { exact: true }).fill('5');
  await expect(a.page.getByText('5 of 5')).toBeVisible();
  const token = await a.page.evaluate(async () => (await (await fetch(`/api/matches/${location.pathname.split('/').pop()}/replay/share`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"on":true}' })).json()).shareToken);
  const stranger = await (await browser.newContext()).newPage();
  await stranger.goto(`/shared/${token}`);
  await expect(stranger.getByRole('heading', { name: 'Tic Tac Toe replay' })).toBeVisible();
});

test('the longest names fit every page on a phone', async ({ browser }) => {
  const u = await account(browser, 'wide', true);
  expect((await u.page.request.patch('/api/me', { data: { displayName: (u.username + 'WWWWWWWWWWWWWWWWWWWWWWWW').slice(0, 24) } })).ok()).toBe(true);
  for (const path of ['/', '/home', '/album', `/u/${u.username}`, '/settings', '/friends', '/shop', '/shop?tab=avatar', '/shop?tab=gear', '/album?tab=chakris', '/about', '/leaderboards', '/games', '/games/hand-cricket', '/legal']) {
    await u.page.goto(path);
    await u.page.waitForLoadState('networkidle');
    expect([path, await u.page.evaluate(() => document.documentElement.scrollWidth)]).toEqual([path, 390]);
  }
});

test('game roulette opens a room for what it picked', async ({ browser }) => {
  const u = await account(browser, 'spinner', true);
  await closeReward(u.page);
  await u.page.getByRole('button', { name: 'Let us pick for you' }).click();
  await u.page.getByRole('button', { name: 'Spin', exact: true }).click();
  await u.page.getByRole('button', { name: 'Open a room' }).click({ timeout: 10_000 });
  await u.page.waitForURL('**/r/*');
  await expect(u.page.getByText('Share this code with your friends')).toBeVisible();
});

test('downloading data and deleting the account', async ({ browser }) => {
  const u = await account(browser, 'leaver');
  await u.page.goto('/settings');
  const [dl] = await Promise.all([u.page.waitForEvent('download'), u.page.getByRole('link', { name: 'Download my data' }).click()]);
  expect(dl.suggestedFilename()).toBe(`recess-${u.username}.json`);
  await u.page.getByRole('button', { name: 'Delete my account' }).click();
  await u.page.getByLabel('Your password').fill('wrong password');
  await u.page.getByRole('button', { name: 'Delete permanently' }).click();
  await expect(u.page.getByText('Current password is incorrect')).toBeVisible();
  await u.page.getByLabel('Your password').fill(PW);
  await u.page.getByRole('button', { name: 'Delete permanently' }).click();
  await u.page.waitForURL((x) => x.pathname === '/');
});

test('admin desk: live numbers, every player listed, and guests can be deleted', async ({ browser }) => {
  const boss = await account(browser, 'boss', true);
  staff(boss.username, 'admin');
  await turnOnTwoStep(boss.page);
  const guest = await (await browser.newContext()).newPage();
  const name = `Junk ${uid('x')}`.slice(0, 22);
  expect((await guest.request.post('/api/auth/guest', { data: { displayName: name, ageConfirmed: true } })).ok()).toBe(true);
  await guest.goto('/home');
  await boss.page.goto('/mod?tab=players');
  await expect(boss.page.getByLabel('Right now').getByText('Online', { exact: true })).toBeVisible();
  await boss.page.getByRole('radio', { name: 'Guests' }).or(boss.page.getByRole('button', { name: 'Guests' })).first().click();
  await expect(boss.page.getByText(name)).toBeVisible();
  // Their report card opens right here, on a phone too.
  await boss.page.setViewportSize({ width: 390, height: 844 });
  await boss.page.getByRole('button', { name: new RegExp(name) }).click();
  const sheet = boss.page.getByRole('dialog');
  await expect(sheet.getByRole('heading', { name: 'Report card' })).toBeVisible();
  await expect(sheet.getByRole('row', { name: /Against people/ })).toBeVisible();
  await expect(sheet.getByRole('row', { name: /Against bots/ })).toBeVisible();
  expect(await sheet.evaluate((d) => d.scrollWidth - d.clientWidth)).toBeLessThanOrEqual(1);
  await boss.page.keyboard.press('Escape');
  await boss.page.getByRole('tab', { name: 'Devices' }).click();
  await expect(boss.page.getByRole('row', { name: /Total/ })).toBeVisible();
  expect(await boss.page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await boss.page.setViewportSize({ width: 1280, height: 800 });
  await boss.page.getByRole('tab', { name: 'Players' }).click();
  await boss.page.getByRole('radio', { name: 'Guests' }).or(boss.page.getByRole('button', { name: 'Guests' })).first().click();
  await boss.page.getByLabel(`Select ${name}`).check();
  await boss.page.screenshot({ path: `${process.env.SHOT_DIR ?? 'e2e-shots'}/admin-players.png` });
  await boss.page.getByRole('button', { name: 'Delete 1 guest' }).click();
  await boss.page.getByRole('dialog').getByRole('button', { name: 'Delete for good' }).click();
  await expect(boss.page.getByLabel(`Select ${name}`)).toHaveCount(0);
  // Signed out for real.
  await guest.reload();
  await expect.poll(async () => (await (await guest.request.get('/api/auth/me')).json()).user).toBeNull();
});
