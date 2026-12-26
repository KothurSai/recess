import { expect, test, type Browser, type Locator, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';

/**
 * Smoke-plays every game added after the MVP: two (or three) real browser sessions create a
 * room, start, and make at least one meaningful move through the UI. Screenshots land in
 * e2e-shots/ for visual review.
 */
const SHOTS = process.env.SHOT_DIR ?? 'e2e-shots';
mkdirSync(SHOTS, { recursive: true });

async function guest(page: Page, name: string) {
  await page.goto('/login');
  await page.getByRole('tab', { name: 'Play as guest' }).click();
  await page.getByLabel('What should we call you?').fill(`${name}${Math.random().toString(36).slice(2, 7)}`);
  await page.getByRole('checkbox', { name: /18 or older/ }).check();
  await page.getByRole('button', { name: 'Play as guest' }).click();
  await page.waitForURL('**/home');
}

const contexts: { close(): Promise<void> }[] = [];
test.afterEach(async () => {
  await Promise.all(contexts.splice(0).map((c) => c.close().catch(() => undefined)));
});

async function players(browser: Browser, n: number) {
  const pages: Page[] = [];
  const names = ['Asha', 'Rohan', 'Meera', 'Kabir'];
  for (let i = 0; i < n; i++) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    contexts.push(ctx);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => console.log(`[pageerror ${names[i]}] ${e.message}`));
    await guest(p, `${names[i]}${Date.now().toString(36).slice(-6)}`);
    pages.push(p);
  }
  return pages;
}

async function start(browser: Browser, gameId: string, n = 2) {
  const ps = await players(browser, n);
  const [a, ...rest] = ps as [Page, ...Page[]];
  await a.goto(`/games/${gameId}`);
  await a.getByRole('button', { name: 'Create a room' }).click();
  await a.waitForURL('**/r/*');
  const code = a.url().split('/r/')[1]!;
  for (const p of rest) {
    await p.goto(`/r/${code}`);
    await p.getByRole('button', { name: 'I’m ready' }).click();
  }
  await expect(a.getByText('Everyone’s ready!')).toBeVisible();
  await a.getByRole('button', { name: 'Start game' }).click();
  return ps;
}

/** The page on which `pick(page)` is visible and enabled (the player whose turn it is). */
async function whoever(ps: Page[], pick: (p: Page) => Locator, timeout = 15_000): Promise<Page> {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    for (const p of ps) {
      const l = pick(p).first();
      if ((await l.isVisible().catch(() => false)) && (await l.isEnabled().catch(() => false))) return p;
    }
    await ps[0]!.waitForTimeout(150);
  }
  for (const [i, p] of ps.entries()) await p.screenshot({ path: `${SHOTS}/fail-${i}.png` });
  throw new Error('No player had that control');
}

const shot = (p: Page, name: string) => p.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
/** No crash screen and no validation-error toast (a sign the UI sent a malformed action). */
const noErrors = async (ps: Page[]) => {
  for (const p of ps) {
    await expect(p.getByText(/Something went wrong/i)).toHaveCount(0);
    await expect(p.getByText(/^Invalid /)).toHaveCount(0);
  }
};

test('snake and ladder: roll moves a token', async ({ browser }) => {
  const ps = await start(browser, 'snake-and-ladder');
  const p = await whoever(ps, (x) => x.getByRole('button', { name: 'Roll the die' }));
  await p.getByRole('button', { name: 'Roll the die' }).click();
  await expect(ps[0]!.getByText(/rolled \d/)).toBeVisible();
  await shot(ps[0]!, 'snake-and-ladder');
  await noErrors(ps);
});

test('memory cards: flipping two cards', async ({ browser }) => {
  const ps = await start(browser, 'memory-cards');
  const p = await whoever(ps, (x) => x.getByRole('button', { name: /face down/ }));
  await p.getByRole('button', { name: /Card 1, face down/ }).click();
  await p.getByRole('button', { name: /Card 2, face down/ }).click();
  await expect(ps[0]!.getByRole('button', { name: /^Card 1: / })).toBeVisible();
  await shot(ps[0]!, 'memory-cards');
  await noErrors(ps);
});

test('hangman: setter picks, guesser plays a letter', async ({ browser }) => {
  const ps = await start(browser, 'hangman');
  const setter = await whoever(ps, (x) => x.getByRole('button', { name: 'Give me a random one' }));
  await setter.getByRole('button', { name: 'Give me a random one' }).click();
  const guesser = ps.find((p) => p !== setter)!;
  await guesser.getByRole('button', { name: 'e', exact: true }).click();
  await expect(guesser.getByRole('button', { name: 'e', exact: true })).toBeDisabled();
  await shot(guesser, 'hangman');
  await shot(setter, 'hangman-setter');
  await noErrors(ps);
});

test('would you rather: both vote and see the reveal', async ({ browser }) => {
  const ps = await start(browser, 'would-you-rather');
  for (const p of ps) {
    await p.locator('button[aria-pressed]').first().click();
    await p.getByRole('button', { name: 'The blue one' }).click();
    await shot(p, 'wyr-voting');
    await p.getByRole('button', { name: 'Lock in my answer' }).click();
  }
  await expect(ps[0]!.getByText('100%')).toBeVisible();
  // No clock ticking over the results.
  await expect(ps[0]!.getByText(/^Next question in \d$/)).toBeVisible();
  await expect(ps[0]!.getByRole('timer')).toHaveCount(0);
  await shot(ps[0]!, 'would-you-rather');
  await noErrors(ps);
});

test('twenty questions: secret, question, answer', async ({ browser }) => {
  const ps = await start(browser, 'twenty-questions');
  const answerer = await whoever(ps, (x) => x.getByRole('button', { name: 'Pick one for me' }));
  await answerer.getByRole('button', { name: 'Pick one for me' }).click();
  const asker = ps.find((p) => p !== answerer)!;
  await asker.getByRole('textbox', { name: 'Question' }).fill('Is it alive?');
  await asker.getByRole('button', { name: 'Ask', exact: true }).click();
  await answerer.getByRole('button', { name: 'Yes', exact: true }).click();
  await expect(asker.getByText('Yes', { exact: true })).toBeVisible();
  await shot(asker, 'twenty-questions');
  // Out of ideas: a quick “are you sure”, then the answer and the countdown.
  await expect(answerer.getByRole('button', { name: 'Give up' })).toHaveCount(0);
  await asker.getByRole('button', { name: 'Give up' }).click();
  await asker.getByRole('button', { name: 'Yes, give up' }).click();
  await expect(asker.getByText('Everyone gave up!')).toBeVisible();
  await expect(asker.getByText(/^It was /)).toBeVisible();
  await expect(asker.getByText(/^Next round in \d$/)).toBeVisible();
  await noErrors(ps);
});

test('twenty questions: three guessers vote on giving up', async ({ browser }) => {
  const ps = await players(browser, 4);
  await ps[0]!.goto('/games/twenty-questions');
  await ps[0]!.getByRole('button', { name: 'Create a room' }).click();
  await ps[0]!.waitForURL('**/r/*');
  const code = ps[0]!.url().split('/r/')[1];
  for (const p of ps.slice(1)) {
    await p.goto(`/r/${code}`);
    await p.getByRole('button', { name: 'I’m ready' }).click();
  }
  await ps[0]!.getByRole('button', { name: 'Start game' }).click();
  const answerer = await whoever(ps, (x) => x.getByRole('button', { name: 'Pick one for me' }));
  await answerer.getByRole('button', { name: 'Pick one for me' }).click();
  const [a, b, c] = ps.filter((p) => p !== answerer) as [Page, Page, Page];
  await a.getByRole('button', { name: 'Give up' }).click();
  await a.getByRole('button', { name: 'Ask them' }).click();
  await expect(answerer.getByText('1 of 3 agree')).toBeVisible();
  await expect(answerer.getByRole('button', { name: 'Give up too' })).toHaveCount(0);
  await b.getByRole('button', { name: 'Give up too' }).click();
  await expect(c.getByText('2 of 3 agree')).toBeVisible();
  await c.setViewportSize({ width: 390, height: 844 });
  await shot(c, 'twenty-questions-vote');
  await c.getByRole('button', { name: 'Give up too' }).click();
  for (const p of ps) await expect(p.getByText('Everyone gave up!')).toBeVisible();
  await noErrors(ps);
});

test('tambola: numbers are called onto private tickets', async ({ browser }) => {
  const ps = await start(browser, 'tambola');
  await expect(ps[0]!.getByRole('table', { name: 'Ticket 1' })).toBeVisible();
  await expect(ps[0]!.getByLabel(/^Number \d+$/)).toBeVisible({ timeout: 12_000 });
  // A number can't be marked before it's called.
  const called = async () => new Set(await ps[0]!.getByLabel('Called numbers board').locator('.font-bold').allTextContents());
  const cells = ps[0]!.getByRole('table', { name: 'Ticket 1' }).getByRole('button');
  const had = await called();
  const i = (await cells.allTextContents()).findIndex((t) => !had.has(t));
  const n = (await cells.nth(i).textContent())!;
  await cells.nth(i).click();
  if (!(await called()).has(n)) {
    await expect(cells.nth(i)).toHaveAttribute('aria-pressed', 'false');
    await expect(ps[0]!.getByText(`${n} hasn’t been called yet`)).toBeVisible();
  }
  await ps[0]!.getByRole('button', { name: /Early Five/ }).click(); // a false claim
  await expect(ps[0]!.getByText(/bogus/)).toBeVisible();
  await shot(ps[0]!, 'tambola');
  await noErrors(ps);
});

test('ludo: a roll resolves', async ({ browser }) => {
  const ps = await start(browser, 'ludo');
  const p = await whoever(ps, (x) => x.getByRole('button', { name: 'Roll', exact: true }));
  await p.getByRole('button', { name: 'Roll', exact: true }).click();
  await expect(ps[0]!.getByText(/rolled \d/)).toBeVisible();
  await shot(ps[0]!, 'ludo');
  await noErrors(ps);
});

test('paper football: a move draws a line', async ({ browser }) => {
  const ps = await start(browser, 'paper-football');
  const p = await whoever(ps, (x) => x.getByRole('button', { name: /^Move to/ }));
  await p.getByRole('button', { name: /^Move to/ }).first().click();
  // The move is drawn as a thick line in the mover's colour.
  await expect(ps[0]!.locator('svg[aria-label="Paper football pitch"] line[stroke-width="4"]').first()).toBeVisible();
  await shot(ps[0]!, 'paper-football');
  await noErrors(ps);
});

test('chinese whispers: three players pass a message', async ({ browser }) => {
  const ps = await start(browser, 'chinese-whispers', 3);
  for (const [i, p] of ps.entries()) {
    await p.getByLabel('Your message').fill(`Message number ${i + 1} about a purple elephant`);
    await p.getByRole('button', { name: 'Pass it on' }).click();
  }
  await expect(ps[1]!.getByText(/purple elephant/)).toBeVisible();
  await shot(ps[1]!, 'chinese-whispers');
  await noErrors(ps);
});

test('truth or dare: choose, perform, judge', async ({ browser }) => {
  const ps = await start(browser, 'truth-or-dare');
  const p = await whoever(ps, (x) => x.getByRole('button', { name: 'Truth', exact: true }));
  await p.getByRole('button', { name: 'Truth', exact: true }).click();
  // The other player makes up the question.
  const judge = ps.find((x) => x !== p)!;
  await expect(p.getByText(/is writing yours/)).toBeVisible();
  await judge.getByLabel(/picked truth/).fill('Whose tiffin did you finish?');
  await judge.getByRole('button', { name: 'Ask it' }).click();
  await expect(p.getByText('Whose tiffin did you finish?')).toBeVisible();
  await p.getByRole('button', { name: 'I did it' }).click();
  await shot(judge, 'truth-or-dare');
  await judge.getByRole('button', { name: /Yes/ }).click();
  await expect(p.getByText(/nailed the truth|Truth or dare\?|is choosing/).first()).toBeVisible();
  await noErrors(ps);
});

test('antakshari: a line is sung and judged', async ({ browser }) => {
  const ps = await start(browser, 'antakshari');
  const singer = await whoever(ps, (x) => x.getByRole('textbox', { name: /A song line starting with/ }));
  const letter = (await singer.getByLabel(/^Letter [A-Z]$/).getAttribute('aria-label'))!.slice(-1);
  await singer.getByRole('textbox', { name: /A song line starting with/ }).fill(`${letter}aao pyaar karein na`);
  await singer.getByRole('button', { name: 'Sing it' }).click();
  const judge = ps.find((x) => x !== singer)!;
  await judge.getByRole('button', { name: /Real song/ }).click();
  await expect(judge.getByText(/aao pyaar karein na/).first()).toBeVisible();
  await shot(judge, 'antakshari');
  await noErrors(ps);
});

test('guess the drawing: drawer draws, guesser guesses', async ({ browser }) => {
  const ps = await start(browser, 'guess-the-drawing');
  const d = await whoever(ps, (x) => x.getByText('Pick something to draw'));
  // The drawer sees three word buttons.
  const words = d.locator('div.flex.flex-wrap.justify-center.gap-3 button');
  await words.first().click();
  const canvas = d.getByRole('img', { name: 'Drawing canvas' });
  const box = (await canvas.boundingBox())!;
  await d.mouse.move(box.x + 60, box.y + 60);
  await d.mouse.down();
  for (let i = 0; i < 30; i++) await d.mouse.move(box.x + 60 + i * 9, box.y + 60 + Math.sin(i / 3) * 60, { steps: 2 });
  await d.mouse.up();
  const g = ps.find((x) => x !== d)!;
  await g.waitForTimeout(800);
  await g.getByLabel('Your guess').fill('banana');
  await g.getByRole('button', { name: 'Guess' }).click();
  await expect(g.getByText(/banana/)).toBeVisible();
  await shot(g, 'guess-the-drawing');
  await shot(d, 'guess-the-drawing-drawer');
  await noErrors(ps);
});

test('carrom: a strike is simulated and replayed', async ({ browser }) => {
  const ps = await start(browser, 'carrom');
  const p = await whoever(ps, (x) => x.getByRole('button', { name: 'Shoot' }));
  await shot(p, 'carrom-aim');
  await p.getByRole('button', { name: 'Shoot' }).click();
  await ps[0]!.waitForTimeout(300);
  await shot(ps[0]!, 'carrom-mid');
  await expect(ps[0]!.getByText(/no coins|pocketed|Foul/)).toBeVisible({ timeout: 12_000 });
  await shot(ps[0]!, 'carrom');
  await noErrors(ps);
});

test('carrom: the other player sees the striker slide into place, line up and hit', async ({ browser }) => {
  const ps = await start(browser, 'carrom');
  const p = await whoever(ps, (x) => x.getByRole('button', { name: 'Shoot' }));
  const other = ps.find((x) => x !== p)!;
  await p.getByLabel('Striker position').fill('22');
  await other.evaluate(`window.at = []; (function f() { var e = document.querySelector('[data-piece="S"]'); if (e) window.at.push(e.style.transform); requestAnimationFrame(f); })()`);
  await p.getByRole('button', { name: 'Shoot' }).click();
  await expect(other.locator('[data-shot="playing"]')).toHaveCount(1);
  await expect(other.getByText(/no coins|pocketed|Foul/)).toBeVisible({ timeout: 12_000 });
  // Many small steps, not one jump.
  const spots = new Set(await other.evaluate(() => (window as unknown as { at: string[] }).at));
  expect(spots.size).toBeGreaterThan(40);
  await noErrors(ps);
});

test('goli: a shot is taken', async ({ browser }) => {
  const ps = await start(browser, 'goli');
  const p = await whoever(ps, (x) => x.getByRole('button', { name: 'Shoot' }));
  await p.getByRole('button', { name: 'Shoot' }).click();
  await expect(ps[0]!.getByText(/knocked out|missed/)).toBeVisible({ timeout: 12_000 });
  await shot(ps[0]!, 'goli');
  await noErrors(ps);
});

test('stapoo: hold and release throws the stone', async ({ browser }) => {
  const ps = await start(browser, 'stapoo');
  const p = await whoever(ps, (x) => x.getByRole('button', { name: /Hold to swing/ }));
  const btn = p.getByRole('button', { name: /Hold to swing/ });
  const b = (await btn.boundingBox())!;
  await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await p.mouse.down();
  await p.waitForTimeout(260);
  await p.mouse.up();
  await expect(p.getByText(/Hop!|landed|cleared|not \d/).first()).toBeVisible({ timeout: 8000 });
  await shot(p, 'stapoo');
  await noErrors(ps);
});

async function arena(browser: Browser, gameId: string, waitFor: RegExp) {
  const ps = await start(browser, gameId);
  await expect(ps[0]!.getByText(waitFor).first()).toBeVisible({ timeout: 10_000 });
  return ps;
}

test('kabaddi: the raider moves in real time', async ({ browser }) => {
  const ps = await arena(browser, 'kabaddi', /is raiding|You’re raiding/);
  const raider = await whoever(ps, (x) => x.getByText(/You’re raiding/));
  await raider.keyboard.down('ArrowRight');
  await raider.waitForTimeout(500);
  await raider.keyboard.up('ArrowRight');
  await raider.keyboard.down('ArrowLeft');
  await raider.waitForTimeout(500);
  await raider.keyboard.up('ArrowLeft');
  await shot(raider, 'kabaddi');
  await noErrors(ps);
});

test('kho kho: chaser and runner move', async ({ browser }) => {
  const ps = await arena(browser, 'kho-kho', /chaser|Run!/);
  for (const p of ps) await p.keyboard.down('ArrowDown');
  await ps[0]!.waitForTimeout(800);
  for (const p of ps) await p.keyboard.up('ArrowDown');
  await shot(ps[0]!, 'kho-kho');
  await noErrors(ps);
});

test('lagori: the thrower aims at the pile', async ({ browser }) => {
  const ps = await start(browser, 'lagori');
  const p = await whoever(ps, (x) => x.getByText(/Your throw/));
  const field = p.getByRole('img', { name: 'Lagori ground' });
  const b = (await field.boundingBox())!;
  // The pile sits at (520, 320) on a 1000×640 field.
  await p.mouse.move(b.x + (b.width * 520) / 1000, b.y + (b.height * 320) / 640);
  await p.mouse.up().catch(() => undefined);
  await field.click({ position: { x: (b.width * 520) / 1000, y: (b.height * 320) / 640 } });
  await expect(ps[0]!.getByText(/The pile is down|Missed|throws left|Rebuild/).first()).toBeVisible({ timeout: 6000 });
  await ps[0]!.waitForTimeout(1500);
  await shot(ps[0]!, 'lagori');
  await noErrors(ps);
});

test('big boards fit a phone screen', async ({ browser }) => {
  test.setTimeout(180_000); // five games, one after another
  for (const gameId of ['ludo', 'carrom', 'kabaddi', 'guess-the-drawing', 'tambola']) {
    const host = (await players(browser, 1))[0]!;
    const phoneCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    contexts.push(phoneCtx);
    const phone = await phoneCtx.newPage();
    await guest(phone, `Phone${Date.now().toString(36).slice(-6)}`);
    await host.goto(`/games/${gameId}`);
    await host.getByRole('button', { name: 'Create a room' }).click();
    await host.waitForURL('**/r/*');
    await phone.goto(`/r/${host.url().split('/r/')[1]}`);
    await phone.getByRole('button', { name: 'I’m ready' }).click();
    await host.getByRole('button', { name: 'Start game' }).click();
    await phone.waitForTimeout(2500);
    await phone.screenshot({ path: `${SHOTS}/phone-${gameId}.png`, fullPage: true });
    const overflow = await phone.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `${gameId} overflows horizontally`).toBeLessThanOrEqual(1);
    await noErrors([host, phone]);
  }
});

// ── New games and the coin economy ─────────────────────────────────────────

async function account(browser: Browser, name: string) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  contexts.push(ctx);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log(`[pageerror ${name}] ${e.message}`));
  const username = `${name}${Date.now().toString(36).slice(-6)}${Math.floor(Math.random() * 100)}`;
  const r = await page.request.post('/api/auth/register', { data: { username, email: `${username}@example.com`, password: 'correct horse battery', ageConfirmed: true } });
  expect(r.status()).toBe(201);
  await page.goto('/home');
  return page;
}

test('connect 4: a disc drops into a column', async ({ browser }) => {
  const ps = await start(browser, 'connect-four');
  const p = await whoever(ps, (x) => x.getByText('Your move — drop a disc'));
  await p.keyboard.press('4');
  await expect(ps[0]!.locator('svg[aria-label="Connect 4 board"] > g > circle[fill="#ef6461"], svg[aria-label="Connect 4 board"] > g > circle[fill="#f5c842"]').first()).toBeVisible();
  await ps[0]!.waitForTimeout(700);
  await shot(ps[0]!, 'connect-four');
  await noErrors(ps);
});

test('type racer: typing the whole passage finishes the race', async ({ browser }) => {
  const ps = await start(browser, 'type-racer');
  const p = ps[0]!;
  const passage = (await p.getByLabel('Passage').innerText()).replace(/\s+/g, ' ').trim();
  await expect(p.getByPlaceholder('Type here…')).toBeEnabled({ timeout: 8000 });
  // Nobody should have to click the box after the lights go green.
  await expect(p.getByPlaceholder('Type here…')).toBeFocused();
  await shot(p, 'type-racer-start');
  // ~180 WPM: fast, but human. (The server rejects bot-like speeds.)
  for (const w of passage.split(' ')) await p.keyboard.type(`${w} `, { delay: 62 });
  await expect(p.getByText(/Finished 1st/)).toBeVisible({ timeout: 15_000 });
  await shot(p, 'type-racer');
  await noErrors(ps);
});

test('typing test: solo run counts correct words', async ({ browser }) => {
  const ps = await start(browser, 'typing-test', 1);
  const p = ps[0]!;
  await expect(p.getByLabel('Type the highlighted word, then press space')).toBeEnabled({ timeout: 8000 });
  const words = (await p.getByLabel('Words to type').locator('span.relative').allInnerTexts()).slice(0, 8);
  for (const w of words) await p.keyboard.type(`${w.trim()} `, { delay: 30 });
  await expect(p.getByText(/% accuracy/).first()).toBeVisible();
  await shot(p, 'typing-test');
  await noErrors(ps);
});

test('wordle race: a guess is coloured and opponents see only colours', async ({ browser }) => {
  const ps = await start(browser, 'wordle-race');
  for (const p of ps) await expect(p.getByLabel('Your guesses')).toBeVisible();
  for (const p of ps) {
    await p.keyboard.type('about');
    await p.keyboard.press('Enter');
  }
  await expect(ps[0]!.getByRole('gridcell').first()).toHaveClass(/bg-\[#/, { timeout: 5000 });
  await ps[0]!.waitForTimeout(900);
  await shot(ps[0]!, 'wordle-race');
  await noErrors(ps);
});

test('sequence memory: tiles flash, then taps are judged', async ({ browser }) => {
  const ps = await start(browser, 'sequence-memory', 1);
  const p = ps[0]!;
  await shot(p, 'sequence-show');
  await expect(p.getByText(/Your turn — repeat all/)).toBeVisible({ timeout: 10_000 });
  await p.getByRole('button', { name: 'Tile 1', exact: true }).click();
  await p.waitForTimeout(400);
  await shot(p, 'sequence-memory');
  await noErrors(ps);
});

test('shop: collect the daily reward, buy and equip a frame that others can see', async ({ browser }) => {
  test.setTimeout(90_000);
  const a = await account(browser, 'Shopper');
  await expect(a.getByRole('dialog')).toBeVisible(); // daily pop-up
  await shot(a, 'daily-popup');
  await a.getByRole('button', { name: /Collect \d+ coins/ }).click();
  await expect(a.getByText(/\+20 coins/).first()).toBeVisible();
  await a.getByRole('button', { name: 'Let’s play' }).click();
  await a.goto('/shop');
  await expect(a.getByRole('heading', { name: 'The Tuck Shop' })).toBeVisible();
  await a.getByRole('tab', { name: 'Avatar frames' }).click();
  await a.getByRole('main').getByRole('button', { name: /^Buy Chalk for/ }).last().click();
  await a.getByRole('button', { name: 'Buy it' }).click();
  await expect(a.getByRole('dialog', { name: 'It’s yours!' })).toBeVisible();
  await a.getByRole('button', { name: 'Put it on' }).click();
  await expect(a.getByText('On', { exact: true }).first()).toBeVisible();
  await shot(a, 'shop');
  await a.getByRole('tab', { name: 'Coin history' }).click();
  await expect(a.getByText('Welcome gift')).toBeVisible();
  await noErrors([a]);
});

test('friendly stakes: both players pay in, the banner shows the pot', async ({ browser }) => {
  test.setTimeout(90_000);
  const a = await account(browser, 'Stakey');
  const b = await account(browser, 'Punter');
  for (const p of [a, b]) {
    const dlg = p.getByRole('dialog');
    if (await dlg.isVisible().catch(() => false)) await p.keyboard.press('Escape');
  }
  await a.goto('/games/connect-four');
  await a.getByRole('button', { name: 'Create a room' }).click();
  await a.waitForURL('**/r/*');
  await b.goto(`/r/${a.url().split('/r/')[1]}`);
  await a.getByRole('radio', { name: '25' }).click();
  await expect(b.getByText('Playing for 25 coins each')).toBeVisible();
  await shot(b, 'stake-lobby');
  await b.getByRole('button', { name: 'I’m ready' }).click();
  await a.getByRole('button', { name: 'Start game' }).click();
  await expect(a.getByText('Playing for 50 coins')).toBeVisible({ timeout: 8000 });
  await expect(a.getByRole('link', { name: /75 coins/ }).first()).toBeVisible();
  // Play it out: A stacks column 1, B stacks column 2, until someone connects four.
  const done = () => a.getByText(/coins, \+\d+ XP/).isVisible().catch(() => false);
  for (let i = 0; i < 40 && !(await done()); i++) {
    for (const [p, col] of [[a, '1'], [b, '2']] as const) {
      if (await p.getByText('Your move — drop a disc').isVisible().catch(() => false)) {
        await p.keyboard.press(col);
        await p.waitForTimeout(150);
      }
    }
    await a.waitForTimeout(100);
  }
  await expect(a.getByText(/coins, \+\d+ XP/)).toBeVisible({ timeout: 10_000 });
  await a.waitForTimeout(600);
  await shot(a, 'stake-results');
  await shot(b, 'stake-results-b');
  await noErrors([a, b]);
});

test('game gear: buy it, see it on the board, beat or lose to a bot, find it on the profile', async ({ browser }) => {
  test.setTimeout(150_000);
  const a = await account(browser, 'Gearhead');
  await a.getByRole('button', { name: /Collect \d+ coins/ }).click();
  await a.getByRole('button', { name: 'Let’s play' }).click();
  await a.goto('/shop?game=connect-four');
  await expect(a.getByRole('heading', { name: 'Connect 4' })).toBeVisible();
  await shot(a, 'gear-shop');
  await a.getByRole('main').getByRole('button', { name: /^Buy Smiley Discs for/ }).last().click();
  await a.getByRole('button', { name: 'Buy it' }).click();
  await a.getByRole('button', { name: 'Put it on' }).click();
  await expect(a.getByText('On', { exact: true }).first()).toBeVisible();
  await a.goto('/games/connect-four');
  await shot(a, 'game-page');
  await a.getByRole('button', { name: 'Find an opponent' }).click();
  await a.getByRole('button', { name: 'Play a bot' }).click({ timeout: 20_000 });
  await a.getByRole('button', { name: /^Easy/ }).click();
  await a.waitForURL('**/r/*');
  const done = () => a.getByText(/\+\d+ XP/).first().isVisible().catch(() => false);
  for (let i = 0; i < 300 && !(await done()); i++) {
    if (await a.getByText('Your move — drop a disc').isVisible().catch(() => false)) await a.keyboard.press(String(1 + ((i * 3) % 7)));
    if (i === 30) await shot(a, 'gear-board');
    await a.waitForTimeout(250);
  }
  await expect(a.getByText(/\+\d+ XP/).first()).toBeVisible();
  await a.waitForTimeout(1200);
  await shot(a, 'bot-results');
  const username = await a.evaluate(async () => (await (await fetch('/api/auth/me', { credentials: 'include' })).json()).user.username);
  await a.goto(`/u/${username}`);
  await expect(a.getByRole('row', { name: /^Against bots 1 [01] / })).toBeVisible();
  await expect(a.getByText(/bot\)/).first()).toBeVisible();
  await shot(a, 'profile-mastery');
  await noErrors([a]);
});

test('two people searching for the same game meet each other, not a bot', async ({ browser }) => {
  const [a, b] = await players(browser, 2);
  await a!.goto('/games/goli');
  await b!.goto('/games/goli');
  await a!.getByRole('button', { name: 'Find an opponent' }).click();
  await expect(a!.getByText('Looking for an opponent')).toBeVisible();
  await b!.getByRole('button', { name: 'Find an opponent' }).click();
  await Promise.all([a!.waitForURL('**/r/*'), b!.waitForURL('**/r/*')]);
  expect(a!.url()).toBe(b!.url());
  await expect(a!.getByText('Bot', { exact: true })).toHaveCount(0);
  await noErrors([a!, b!]);
});
