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
  await page.getByLabel('What should we call you?').fill(name);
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
  const names = ['Asha', 'Rohan', 'Meera'];
  for (let i = 0; i < n; i++) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    contexts.push(ctx);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => console.log(`[pageerror ${names[i]}] ${e.message}`));
    await guest(p, `${names[i]}${Date.now() % 1000}`);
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
  await noErrors(ps);
});

test('tambola: numbers are called onto private tickets', async ({ browser }) => {
  const ps = await start(browser, 'tambola');
  await expect(ps[0]!.getByRole('table', { name: 'Ticket 1' })).toBeVisible();
  await expect(ps[0]!.getByLabel(/^Number \d+$/)).toBeVisible({ timeout: 12_000 });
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
  await p.getByRole('button', { name: 'I did it' }).click();
  const judge = ps.find((x) => x !== p)!;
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
  await expect(ps[0]!.getByText(/no coins|pocketed|Foul/)).toBeVisible({ timeout: 8000 });
  await shot(ps[0]!, 'carrom');
  await noErrors(ps);
});

test('goli: a shot is taken', async ({ browser }) => {
  const ps = await start(browser, 'goli');
  const p = await whoever(ps, (x) => x.getByRole('button', { name: 'Shoot' }));
  await p.getByRole('button', { name: 'Shoot' }).click();
  await expect(ps[0]!.getByText(/knocked out|missed/)).toBeVisible({ timeout: 8000 });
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
    await guest(phone, `Phone${Date.now() % 1000}`);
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
