import { execSync } from 'node:child_process';
import { expect, test, type Browser, type Page } from '@playwright/test';

/** Packets, shop, pop-ups, bug reports: the things around the games. */
const DB = process.env.E2E_DATABASE_URL;
const sql = (q: string) => execSync(`psql -qtA "${DB}" -c "${q}"`).toString().trim();

async function account(browser: Browser, name: string, phone = false) {
  const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : {});
  await ctx.addInitScript(() => localStorage.setItem(`recess:daily-popup:${new Date().toISOString().slice(0, 10)}`, '1'));
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const username = `${name}${Date.now().toString(36).slice(-5)}${Math.random().toString(36).slice(2, 5)}`;
  expect((await page.request.post('/api/auth/register', { data: { username, email: `${username}@example.com`, password: 'correct horse battery', displayName: username, ageConfirmed: true } })).ok()).toBe(true);
  await page.request.get('/api/wallet');
  return { page, username, errors };
}
const rich = (username: string, coins: number) => sql(`update wallets set balance = ${coins} where user_id = (select id from users where username = '${username}')`);

async function playBot(page: Page, game: string) {
  await page.goto(`/games/${game}`);
  await page.getByRole('button', { name: 'Find an opponent' }).first().click();
  await page.getByRole('button', { name: 'Play a bot' }).click({ timeout: 20_000 });
  await page.getByRole('button', { name: /^Easy/ }).click();
  await page.waitForURL('**/r/*');
}

test('a packet: shake, tear, and the chakri is in the album', async ({ browser }) => {
  const { page, errors } = await account(browser, 'packet', true);
  await page.goto('/home');
  await expect(page.getByRole('img', { name: '2 of 4 crunches' })).toBeVisible();
  await page.getByRole('button', { name: 'Tear one open' }).click();
  await expect(page.getByText('Classic 62%, Midnight 25%, Prism 10%, Golden 3%')).toBeVisible();
  await page.getByRole('button', { name: 'Shake the packet' }).click();
  await page.getByRole('button', { name: 'Tear it open' }).click();
  await page.getByRole('button', { name: 'Tear it open' }).click();
  await page.getByRole('link', { name: 'See my collection' }).click();
  await expect(page.getByText('1 of 128 found')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Next packet' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('shop: try a table on, buy it, wear it, and it’s there in a real game', async ({ browser }) => {
  test.skip(!DB, 'needs the database to add coins');
  test.setTimeout(90_000);
  const { page, username, errors } = await account(browser, 'shopper');
  rich(username, 1500);
  await page.goto('/shop');
  await page.getByRole('button', { name: 'Try Blackboard' }).last().click();
  const room = page.getByRole('complementary', { name: 'Fitting room' });
  await expect(room.locator('.tt-blackboard')).toBeVisible();
  await room.getByRole('button', { name: 'Try a move in square 4' }).click();
  await room.getByRole('button', { name: /Buy Blackboard for/ }).click();
  await page.getByRole('button', { name: 'Buy it' }).click();
  await expect(page.getByRole('dialog', { name: 'It’s yours!' })).toBeVisible();
  await page.getByRole('button', { name: 'Put it on' }).click();
  await expect(page.locator('[data-item="table-blackboard"]').getByText('On', { exact: true })).toBeVisible();
  // Too dear: save for it instead, and it follows you home.
  rich(username, 100);
  await page.reload();
  await page.locator('[data-item="table-arcade"]').getByRole('button', { name: 'Save for it' }).click();
  await playBot(page, 'tic-tac-toe');
  await expect(page.getByRole('region', { name: 'Game' })).toHaveClass(/tt-blackboard/);
  expect(errors).toEqual([]);
});

test('already in a game: go back, or leave from the pop-up and start the new one', async ({ browser }) => {
  test.setTimeout(90_000);
  const { page } = await account(browser, 'busy');
  await playBot(page, 'ludo');
  const first = page.url();
  await page.goto('/games/sos');
  await page.getByRole('button', { name: 'Create a room' }).first().click();
  const ask = page.getByRole('dialog', { name: 'You’re already in a game' });
  await expect(ask.getByText('Ludo')).toBeVisible();
  await ask.getByRole('button', { name: 'Back to my game' }).click();
  await expect(page).toHaveURL(first);
  await page.goto('/games/sos');
  await page.getByRole('button', { name: 'Create a room' }).first().click();
  await ask.getByRole('button', { name: 'Leave it and start this' }).click();
  await page.waitForURL((u) => u.pathname.startsWith('/r/') && u.href !== first);
  await expect(page.getByRole('heading', { name: 'SOS' })).toBeVisible();
});

test('wandering off mid-game: a reminder after 30 seconds, with stay or leave', async ({ browser }) => {
  test.setTimeout(120_000);
  const { page } = await account(browser, 'away');
  await playBot(page, 'ludo');
  await page.getByRole('link', { name: 'Shop' }).first().click();
  const ask = page.getByRole('dialog', { name: 'Your game is still on' });
  await page.waitForTimeout(24_000);
  await expect(ask).toBeHidden();
  await expect(ask).toBeVisible({ timeout: 12_000 });
  await ask.getByRole('button', { name: 'Leave the game' }).click();
  await expect(ask).toBeHidden();
  await expect(page.getByText('Your room is still open')).toBeHidden();
});

test('bug report and the maker’s links: in the footer and About, not at the top', async ({ browser }) => {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto('/');
  const insta = page.getByRole('link', { name: /Instagram/ });
  expect((await insta.boundingBox())!.y).toBeGreaterThan(1500);
  await expect(insta).toHaveAttribute('href', 'https://www.instagram.com/kothursaireddy/');
  await page.goto('/about');
  await expect(page.getByRole('main').getByRole('link', { name: /LinkedIn/ }).first()).toHaveAttribute('href', 'https://www.linkedin.com/in/kothur-sai-reddy/');
  await page.getByRole('main').getByRole('button', { name: 'Report a bug' }).first().click();
  await page.getByLabel('What went wrong').fill('The kite avatar is upside down on my phone');
  await page.getByRole('button', { name: 'Send report' }).click();
  await expect(page.getByText('Got it, thank you!')).toBeVisible();
});

test('a video call link shows up for the whole room', async ({ browser }) => {
  const a = await account(browser, 'caller');
  const b = await account(browser, 'callee');
  await a.page.goto('/games/dumb-charades');
  await a.page.getByRole('button', { name: 'Create a room' }).first().click();
  await a.page.waitForURL('**/r/*');
  await b.page.goto(new URL(a.page.url()).pathname);
  await a.page.getByRole('button', { name: 'Start a video call' }).click();
  await a.page.getByLabel('Call link').fill('https://evil.example/abc-defg-hij');
  await expect(a.page.getByRole('button', { name: 'Share with the room' })).toBeDisabled();
  await a.page.getByLabel('Call link').fill('meet.google.com/abc-defg-hij');
  await a.page.getByRole('button', { name: 'Share with the room' }).click();
  await expect(b.page.getByRole('link', { name: 'Join call' })).toHaveAttribute('href', 'https://meet.google.com/abc-defg-hij');
});

test('winning: the game’s own celebration, the packet fills, and the win can be shared', async ({ browser }) => {
  test.setTimeout(120_000);
  const a = await account(browser, 'winner');
  const b = await account(browser, 'loser');
  await a.page.goto('/games/tic-tac-toe');
  await a.page.getByRole('button', { name: 'Create a room' }).first().click();
  await a.page.waitForURL('**/r/*');
  await b.page.goto(new URL(a.page.url()).pathname);
  await b.page.getByRole('button', { name: 'I’m ready' }).click();
  await a.page.getByRole('button', { name: 'Start game' }).click();
  await a.page.getByLabel(/^Row 1, column 1/).waitFor();
  const wins = [[1, 1], [1, 2], [1, 3]];
  const other = [[2, 1], [2, 2], [3, 3]];
  const cell = (p: Page, [r, c]: number[]) => p.getByLabel(new RegExp(`^Row ${r}, column ${c}:`));
  const mine = async (p: Page) => p.getByText(/Your move/).isVisible();
  await a.page.waitForTimeout(2500);
  let [i, j] = [0, 0];
  while (i < 3) {
    if (await mine(a.page)) await cell(a.page, wins[i++]!).click();
    else if (await mine(b.page)) await cell(b.page, other[j++]!).click();
    await a.page.waitForTimeout(350);
  }
  await expect(a.page.locator('canvas.fixed')).toBeVisible();
  await expect(a.page.getByText('You won!')).toBeVisible();
  // The celebration ends by itself and gives the screen back.
  await expect(a.page.locator('canvas.fixed')).toBeHidden({ timeout: 8000 });
  const download = a.page.waitForEvent('download');
  await a.page.getByRole('button', { name: 'Share this win' }).click();
  expect((await download).suggestedFilename()).toBe('recess-tic-tac-toe-win.png');
  await (await download).saveAs('e2e-shots/share-win.png');
  expect([...a.errors, ...b.errors]).toEqual([]);
});

test('a stranger from a shared win plays without signing up', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Play now, no sign-up' }).click();
  await expect(page.getByLabel('What should we call you?')).toBeVisible();
  await page.goto('/games/tic-tac-toe');
  await page.getByRole('button', { name: 'Find an opponent' }).first().click();
  await page.getByLabel('What should we call you?').fill(`stranger${Date.now().toString(36).slice(-5)}`);
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Play as guest' }).click();
  await expect(page).toHaveURL(/\/games\/tic-tac-toe/);
  await expect(page.getByRole('button', { name: 'Find an opponent' }).first()).toBeVisible();
});

test('leaving a room from any page, without going back to it', async ({ browser }) => {
  const { page, errors } = await account(browser, 'banner', true);
  await playBot(page, 'tic-tac-toe');
  await page.goto('/home');
  const bar = page.getByRole('region', { name: 'Your open room' });
  await expect(bar.getByText('Your game is still on')).toBeVisible();
  await expect(bar).toHaveCount(1);
  await page.screenshot({ path: 'e2e-shots/open-room-phone.png' });
  await bar.getByRole('button', { name: 'Leave and forfeit' }).click();
  await expect(bar).toBeHidden();
  await page.reload();
  await expect(page.getByRole('heading', { name: /banner/ })).toBeVisible();
  await expect(bar).toBeHidden();
  // A lobby left open shows it too.
  await page.goto('/games/sos');
  await page.getByRole('button', { name: 'Create a room' }).first().click();
  await page.waitForURL('**/r/*');
  await page.goto('/shop');
  await expect(bar.getByText('Your room is still open')).toBeVisible();
  await bar.getByRole('button', { name: 'Back to room' }).click();
  await page.waitForURL('**/r/*');
  expect(errors).toEqual([]);
});

test('chat between a phone and a laptop, mid-game, without covering the board', async ({ browser }) => {
  const [phone, laptop] = [await account(browser, 'pho', true), await account(browser, 'lap')];
  await phone.page.goto('/games/tic-tac-toe');
  await phone.page.getByRole('button', { name: 'Create a room' }).first().click();
  await phone.page.waitForURL('**/r/*');
  await laptop.page.setViewportSize({ width: 1366, height: 768 });
  await laptop.page.goto(phone.page.url());
  await laptop.page.getByRole('button', { name: /ready/i }).first().click();
  await phone.page.getByRole('button', { name: 'Start game' }).click();
  await phone.page.waitForTimeout(3500);
  // The bar is on screen without scrolling, and shows what arrives.
  const bar = phone.page.getByRole('button', { name: /^Open chat/ });
  await expect(bar).toBeInViewport();
  await laptop.page.getByLabel('Chat message').fill('ready to lose?');
  await laptop.page.getByLabel('Chat message').press('Enter');
  await expect(bar).toContainText('ready to lose?');
  await expect(bar).toHaveAccessibleName('Open chat, 1 new');
  await phone.page.screenshot({ path: 'e2e-shots/chat-bar-phone.png' });
  await bar.click();
  const sheet = phone.page.getByRole('dialog', { name: 'Room chat' });
  await sheet.getByLabel('Chat message').fill('never');
  await sheet.getByRole('button', { name: 'Send' }).click();
  await phone.page.waitForTimeout(1000); // the server allows about one message a second
  await sheet.getByRole('button', { name: 'Good luck!' }).click();
  await expect(laptop.page.getByText('never', { exact: true })).toBeVisible();
  await expect(laptop.page.locator('p').filter({ hasText: /^Good luck!$/ })).toBeVisible();
  await phone.page.waitForTimeout(500);
  expect((await sheet.boundingBox())!.y).toBeGreaterThan(330);
  await phone.page.screenshot({ path: 'e2e-shots/chat-open-phone.png' });
  await laptop.page.screenshot({ path: 'e2e-shots/chat-laptop.png' });
  await phone.page.getByRole('button', { name: 'Close chat' }).click();
  await expect(bar).toHaveAccessibleName('Open chat');
  await laptop.page.setViewportSize({ width: 1093, height: 614 });
  await expect(laptop.page.getByRole('button', { name: /^Open chat/ })).toBeInViewport();
  await laptop.page.screenshot({ path: 'e2e-shots/chat-small-laptop.png' });
  expect([...phone.errors, ...laptop.errors]).toEqual([]);
});
