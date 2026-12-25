import { expect, test, type Browser, type Page } from '@playwright/test';

/** Sign in as a guest from the login page. */
async function guest(page: Page, name: string) {
  await page.goto('/login');
  await page.getByRole('tab', { name: 'Play as guest' }).click();
  await page.getByLabel('What should we call you?').fill(`${name}${Math.random().toString(36).slice(2, 7)}`);
  await page.getByRole('checkbox', { name: /18 or older/ }).check();
  await page.getByRole('button', { name: 'Play as guest' }).click();
  await page.waitForURL('**/home');
}

async function twoGuests(browser: Browser, mobileSecond = false) {
  const a = await (await browser.newContext()).newPage();
  const b = await (await browser.newContext(mobileSecond ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : {})).newPage();
  await guest(a, `Asha${Date.now().toString(36).slice(-6)}`);
  await guest(b, `Rohan${Date.now().toString(36).slice(-6)}`);
  return { a, b };
}

/** Host creates a room for `gameId`; guest joins via the invite link and readies up. */
async function roomFor(a: Page, b: Page, gameId: string) {
  await a.goto(`/games/${gameId}`);
  await a.getByRole('button', { name: 'Create a room' }).click();
  await a.waitForURL('**/r/*');
  const code = a.url().split('/r/')[1]!;
  await b.goto(`/r/${code}`);
  await b.getByRole('button', { name: 'I’m ready' }).click();
  await expect(a.getByText('Everyone’s ready!')).toBeVisible();
  return code;
}

const cell = (p: Page, i: number, size = 3) => p.getByRole('gridcell', { name: new RegExp(`^Row ${Math.floor(i / size) + 1}, column ${(i % size) + 1}:`) });

test('landing page renders and the warm-up board is playable', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Your childhood.');
  await cell(page, 4).click();
  await expect(cell(page, 4)).toHaveAccessibleName(/X$/);
  await expect(page.getByRole('heading', { name: 'The full deck' })).toBeVisible();
  await expect(page.getByText('Hand Cricket', { exact: true }).first()).toBeVisible();
});

test('invalid room codes are handled', async ({ page }) => {
  await guest(page, 'Tester');
  await page.goto('/r/ZZZZZZ');
  await expect(page.getByText(/No room with that code/)).toBeVisible();
  await page.goto('/r/nope');
  await expect(page.getByText(/doesn’t look right/)).toBeVisible();
});

test('two players play Tic Tac Toe to a result, chat, and rematch', async ({ browser }) => {
  const { a, b } = await twoGuests(browser, true);
  await roomFor(a, b, 'tic-tac-toe');
  await a.getByRole('button', { name: 'Start game' }).click();

  // Work out who is X from the turn banner (exactly one player sees "Your move").
  await expect(a.getByRole('grid')).toBeVisible();
  await expect(b.getByRole('grid')).toBeVisible();
  await expect.poll(async () => (await a.getByText(/Your move/).isVisible()) || (await b.getByText(/Your move/).isVisible())).toBe(true);
  const aIsX = await a.getByText(/Your move/).isVisible();
  const X = aIsX ? a : b;
  const O = aIsX ? b : a;
  for (const [p, i] of [[X, 0], [O, 3], [X, 1], [O, 4], [X, 2]] as const) {
    await expect(cell(p, i)).toBeEnabled();
    await cell(p, i).click();
  }
  await expect(X.getByText('You won!')).toBeVisible();
  await expect(O.getByText('Good game!')).toBeVisible();

  // Chat
  await a.getByLabel('Chat message').first().fill('gg!');
  await a.getByLabel('Chat message').first().press('Enter');
  await b.getByLabel(/^Open chat/).click();
  await expect(b.getByRole('dialog', { name: 'Room chat' }).getByText('gg!')).toBeVisible();
  await b.keyboard.press('Escape');

  // Rematch needs both votes.
  await a.getByRole('button', { name: 'Rematch' }).click();
  await b.getByRole('dialog', { name: 'Rematch?' }).getByRole('button', { name: 'Accept' }).click();
  await expect(a.getByRole('grid')).toBeVisible();
  await expect(a.getByText(/0 moves played/)).toBeVisible();
});

test('hand cricket: toss, choice, and a ball resolve through the UI', async ({ browser }) => {
  const { a, b } = await twoGuests(browser);
  await roomFor(a, b, 'hand-cricket');
  await a.getByRole('button', { name: 'Start game' }).click();
  await expect.poll(async () => (await a.getByRole('button', { name: 'Odd' }).isVisible()) || (await b.getByRole('button', { name: 'Odd' }).isVisible())).toBe(true);
  const caller = (await a.getByRole('button', { name: 'Odd' }).isVisible()) ? a : b;
  await expect(caller.getByRole('button', { name: 'Odd' })).toBeVisible();
  await caller.getByRole('button', { name: 'Even' }).click();
  for (const p of [a, b]) await p.getByRole('button', { name: 'Throw 2' }).click(); // 4 = even → caller wins
  await caller.getByRole('button', { name: /Bat first/ }).click();
  await expect(caller.getByText('You’re batting — pick your shot')).toBeVisible();
  const other = caller === a ? b : a;
  await caller.getByRole('button', { name: 'Throw 6' }).click();
  await other.getByRole('button', { name: 'Throw 1' }).click();
  await expect(caller.getByText('SIX!')).toBeVisible();
  await expect(other.getByText('6/0')).toBeVisible();
});

test('name place animal thing: answers are scored with shared/unique points', async ({ browser }) => {
  const { a, b } = await twoGuests(browser);
  await roomFor(a, b, 'name-place-animal-thing');
  await a.getByRole('button', { name: 'Start game' }).click();
  const letter = (await a.getByLabel(/^Letter [A-Z]$/).getAttribute('aria-label'))!.slice(-1);
  const fill = async (p: Page, answers: string[]) => {
    for (const [i, c] of ['Name', 'Place', 'Animal', 'Thing'].entries()) await p.getByLabel(`${c} starting with ${letter}`).fill(answers[i]!);
  };
  await fill(a, [`${letter}ira`, `${letter}ville`, `${letter}cat`, `${letter}box`]);
  await fill(b, [`${letter}ohan`, `${letter}ville`, '', `${letter}pen`]);
  await a.getByRole('button', { name: /Lock in/ }).click();
  await b.getByRole('button', { name: /Lock in/ }).click();
  await expect(a.getByText('Check everyone’s answers')).toBeVisible();
  for (const p of [a, b]) await p.getByRole('button', { name: 'Looks good' }).click();
  // Shared "ville" scores 5 for both; everything else unique (10) or blank (0).
  await expect(a.getByRole('cell', { name: '35', exact: true })).toBeVisible();
  await expect(a.getByRole('cell', { name: '25', exact: true })).toBeVisible();
});

test('rock paper scissors best of 3 finishes', async ({ browser }) => {
  const { a, b } = await twoGuests(browser);
  await roomFor(a, b, 'rock-paper-scissors');
  await a.getByRole('button', { name: 'Start game' }).click();
  for (let i = 0; i < 2; i++) {
    await a.getByRole('button', { name: 'rock', exact: true }).click();
    await b.getByRole('button', { name: 'scissors', exact: true }).click();
    await expect(a.getByText(i === 1 ? 'You won!' : 'You win')).toBeVisible();
  }
});

test('pages fit a phone screen without horizontal scrolling', async ({ browser }) => {
  const p = await (await browser.newContext({ viewport: { width: 375, height: 812 } })).newPage();
  for (const path of ['/', '/games', '/leaderboards', '/games/hand-cricket']) {
    await p.goto(path);
    await p.waitForLoadState('networkidle');
    const overflow = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `${path} overflows by ${overflow}px`).toBeLessThanOrEqual(1);
  }
});

test('creating a room before the live connection is up waits for it', async ({ page }) => {
  await guest(page, 'Early');
  let release = () => {};
  const gate = new Promise<void>((r) => (release = r));
  // Hold back every way of connecting, as a waking server would.
  await page.routeWebSocket(/socket\.io/, async (ws) => {
    await gate;
    ws.connectToServer();
  });
  await page.route(/\/socket\.io\//, async (route) => {
    await gate;
    await route.continue();
  });
  await page.goto('/games/tic-tac-toe');
  await page.getByRole('button', { name: 'Create a room' }).click();
  await page.waitForTimeout(1500);
  await expect(page.getByText(/You’re offline/)).toHaveCount(0);
  release();
  await page.waitForURL('**/r/*', { timeout: 30_000 });
});

test('dark is the default, even on a phone set to light, and a choice is kept', async ({ browser }) => {
  const page = await (await browser.newContext({ colorScheme: 'light' })).newPage();
  const theme = () => page.evaluate(() => document.documentElement.dataset.theme);
  await page.goto('/');
  expect(await theme()).toBe('dark');
  await page.getByRole('button', { name: /Switch to notebook/ }).first().click();
  expect(await theme()).toBe('light');
  await page.reload();
  expect(await theme()).toBe('light');
});

test('front page warm-up: fast taps still take turns with the pencil', async ({ page }) => {
  await page.goto('/');
  const grid = page.getByRole('grid').first();
  await grid.scrollIntoViewIfNeeded();
  // Tap every square at once, faster than the pencil can answer.
  await grid.evaluate((g) => g.querySelectorAll('button').forEach((b) => (b as HTMLElement).click()));
  await page.waitForTimeout(900);
  const marks = await grid.evaluate((g) => [...g.querySelectorAll('button')].filter((b) => b.querySelector('svg,img')).length);
  expect(marks).toBe(2); // one X, one O
});
