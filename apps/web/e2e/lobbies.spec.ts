import { expect, test, type Browser, type Page } from '@playwright/test';

/** Finding people, public tables, rematches, and what a player sees in the last seconds of a game. */
const stamp = () => Math.random().toString(36).slice(2, 8);
async function player(browser: Browser, name: string, phone = false) {
  const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  const u = `${name.toLowerCase().replace(/[^a-z]/g, '').slice(0, 10)}${stamp()}`;
  expect((await page.request.post('/api/auth/register', { data: { username: u, displayName: name, email: `${u}@example.com`, password: 'correct horse battery', ageConfirmed: true } })).ok()).toBe(true);
  await page.goto('/home');
  return page;
}
/** `a` drops in column 1 and `b` in column 2 until someone has four. Returns [winner, loser]. */
async function connectFour(a: Page, b: Page): Promise<[Page, Page]> {
  for (let i = 0; i < 12; i++) {
    for (const [p, key] of [[a, '1'], [b, '2']] as const) {
      if (await p.getByText('Your move — drop a disc').isVisible().catch(() => false)) await p.keyboard.press(key);
      if (await p.locator('[data-finale]').count()) return (await finished(a, b));
    }
    await a.waitForTimeout(350);
  }
  return finished(a, b);
}
async function finished(a: Page, b: Page): Promise<[Page, Page]> {
  await expect(a.getByText(/You won!|Good game!/).first()).toBeVisible({ timeout: 15_000 });
  return (await a.getByText('You won!').count()) ? [a, b] : [b, a];
}

test('typing in a report never loses your place, and the box stays open', async ({ browser }) => {
  const [a, b] = [await player(browser, 'Asha'), await player(browser, 'Rohan', true)];
  await a.goto('/games/ludo');
  await a.getByRole('button', { name: 'Create a room' }).click();
  await a.waitForURL('**/r/*');
  await b.goto(new URL(a.url()).pathname);
  await b.getByRole('button', { name: 'Report Asha' }).click();
  await b.getByLabel('Details').click();
  await b.keyboard.type('He said mean things. Twice!', { delay: 25 });
  await expect(b.getByLabel('Details')).toHaveValue('He said mean things. Twice!');
  await expect(b.getByLabel('Details')).toBeFocused();
  // The bug form too, with chat arriving behind it.
  await b.getByRole('button', { name: 'Cancel' }).click();
  await a.getByRole('button', { name: 'Report a bug' }).first().click();
  const box = a.getByRole('dialog').getByRole('textbox').first();
  await box.click();
  await a.keyboard.type('It broke when I did this', { delay: 25 });
  await expect(box).toHaveValue('It broke when I did this');
});

test('1v1 search, the last move, no fireworks for losing, and a rematch pop-up', async ({ browser }) => {
  const [a, b] = [await player(browser, 'Asha'), await player(browser, 'Rohan', true)];
  for (const p of [a, b]) {
    await p.goto('/games/connect-four');
    await p.getByRole('button', { name: 'Find an opponent' }).click();
  }
  await Promise.all([a.waitForURL('**/r/*'), b.waitForURL('**/r/*')]);
  await expect(a.getByText('1v1 match')).toBeVisible();
  await a.waitForTimeout(3000);
  // Watch each page for a full-screen celebration.
  for (const p of [a, b]) await p.evaluate(() => { const w = window as never as { fired: number }; w.fired = 0; setInterval(() => { if ([...document.querySelectorAll('body > canvas')].some((c) => (c as HTMLElement).style.display !== 'none')) w.fired++; }, 50); });
  const [won, lost] = await connectFour(a, b);
  await won.waitForTimeout(1500);
  const fired = (p: Page) => p.evaluate(() => (window as never as { fired: number }).fired);
  expect(await fired(won)).toBeGreaterThan(0);
  expect(await fired(lost)).toBe(0);

  await won.mouse.click(5, 5); // skip the rest of the celebration
  await won.getByRole('button', { name: 'Rematch', exact: true }).click();
  const ask = lost.getByRole('dialog', { name: 'Rematch?' });
  await expect(ask).toBeVisible();
  await lost.screenshot({ path: `${process.env.SHOT_DIR ?? 'e2e-shots'}/rematch-ask.png` });
  await ask.getByRole('button', { name: 'Decline' }).click();
  await expect(won.getByText(/passed on a rematch/)).toBeVisible();
  // They can change their mind, and the other side is asked again even from another page.
  await won.getByRole('button', { name: 'Cancel rematch' }).click();
  await won.getByRole('link', { name: 'Home' }).first().click();
  await lost.getByRole('button', { name: 'Rematch', exact: true }).click();
  const back = won.getByRole('dialog', { name: 'Rematch?' });
  await expect(back).toBeVisible();
  await back.getByRole('button', { name: 'Accept' }).click();
  await won.waitForURL('**/r/*');
  await expect(won.getByText(/Your move|Waiting for/).first()).toBeVisible();
});

test('public lobby: open a table, others sit down, host changes who can join, coins shown up front', async ({ browser }) => {
  const [a, b, c] = [await player(browser, 'Asha'), await player(browser, 'Rohan', true), await player(browser, 'Meera')];
  await a.goto('/games/chinese-whispers');
  await expect(a.getByRole('button', { name: 'Find an opponent' })).toHaveCount(0); // needs three
  await a.getByRole('button', { name: 'Join a public lobby' }).click();
  await a.waitForURL('**/r/*');
  await expect(a.getByRole('radio', { name: /^Public/ })).toHaveAttribute('aria-checked', 'true');
  await b.goto('/games/chinese-whispers');
  await b.getByRole('button', { name: /Join a public lobby \(1 waiting\)/ }).click();
  await b.waitForURL('**/r/*');
  expect(b.url()).toBe(a.url());
  await expect(b.getByText('Public: anyone can join.')).toBeVisible();
  await a.screenshot({ path: `${process.env.SHOT_DIR ?? 'e2e-shots'}/lobby-host.png`, fullPage: true });
  await b.screenshot({ path: `${process.env.SHOT_DIR ?? 'e2e-shots'}/lobby-guest.png`, fullPage: true });

  await a.getByRole('radio', { name: '25', exact: true }).click();
  await c.goto('/games/chinese-whispers');
  await expect(c.getByRole('heading', { name: 'Playing for coins' })).toBeVisible();
  await expect(c.getByText('25 to play')).toBeVisible();
  await c.screenshot({ path: `${process.env.SHOT_DIR ?? 'e2e-shots'}/coin-tables.png` });
  await c.getByRole('button', { name: 'Take a seat' }).click();
  await c.waitForURL('**/r/*');

  await a.getByRole('radio', { name: /^Private/ }).click();
  await expect(b.getByText('Private: only people with the code.')).toBeVisible();
});

test('nobody around: the search offers a public lobby or a bot', async ({ browser }) => {
  const a = await player(browser, 'Asha', true);
  await a.getByRole('dialog').getByRole('button', { name: /^Collect/ }).click();
  await a.getByRole('button', { name: 'Let’s play' }).click();
  await a.getByRole('button', { name: /Quick play/ }).click();
  await a.getByRole('dialog').getByRole('button', { name: /Paper Football/ }).click();
  const panel = a.getByRole('dialog', { name: 'Finding an opponent' });
  await expect(panel.getByRole('button', { name: 'Play a bot' })).toBeVisible({ timeout: 20_000 });
  await a.waitForTimeout(700);
  await a.screenshot({ path: `${process.env.SHOT_DIR ?? 'e2e-shots'}/search-offer.png` });
  await panel.getByRole('button', { name: /Public lobby/ }).click();
  await a.waitForURL('**/r/*');
  await expect(a.getByRole('radio', { name: /^Public/ })).toHaveAttribute('aria-checked', 'true');
});

test('bots: pick a level first, and see it in a lobby', async ({ browser }) => {
  const a = await player(browser, 'Asha', true);
  await a.goto('/games/tic-tac-toe');
  await a.getByRole('button', { name: 'Find an opponent' }).click();
  await a.getByRole('button', { name: 'Play a bot' }).click({ timeout: 20_000 });
  const ask = a.getByRole('dialog', { name: 'How tough a bot?' });
  await expect(ask.getByRole('button')).toHaveCount(4); // three levels and close
  await a.waitForTimeout(500);
  await a.screenshot({ path: `${process.env.SHOT_DIR ?? 'e2e-shots'}/bot-level.png` });
  await ask.getByRole('button', { name: /Hard/ }).click();
  await a.waitForURL('**/r/*');
  await expect(a.getByText('Bot', { exact: true }).first()).toBeVisible();

  const b = await player(browser, 'Rohan');
  await b.goto('/games/ludo');
  await b.getByRole('button', { name: 'Create a room' }).click();
  await b.getByRole('button', { name: 'Add a bot' }).click();
  await b.getByRole('dialog').getByRole('button', { name: /Easy/ }).click();
  const level = b.getByRole('radiogroup', { name: 'Bot level' });
  await expect(level.getByRole('radio', { name: 'Easy' })).toHaveAttribute('aria-checked', 'true');
  await level.getByRole('radio', { name: 'Medium' }).click();
  await expect(level.getByRole('radio', { name: 'Medium' })).toHaveAttribute('aria-checked', 'true');
});

test('the longest names are shown whole, on phones too', async ({ browser }) => {
  test.setTimeout(150_000); // six games, one after the other
  const [a, b] = [await player(browser, 'Venkata Subrahmanyam R K', true), await player(browser, 'Maximillianalexandrovich', true)];
  const names = ['Venkata Subrahmanyam R K', 'Maximillianalexandrovich'];
  for (const id of ['hand-cricket', 'rock-paper-scissors', 'ludo', 'kabaddi', 'type-racer', 'word-chain']) {
    await a.goto(`/games/${id}`);
    await a.getByRole('button', { name: 'Create a room' }).click();
    await a.waitForURL('**/r/*');
    await b.goto(new URL(a.url()).pathname);
    const whole = () => a.evaluate((ns) => {
      const cut: string[] = [];
      for (const el of document.querySelectorAll<HTMLElement>('main *')) {
        const own = [...el.childNodes].some((n) => n.nodeType === 3 && ns.some((x) => n.textContent!.includes(x.slice(0, 7))));
        if (!own || el.closest('[aria-hidden=true]')) continue;
        for (let n: HTMLElement | null = el; n && n.tagName !== 'MAIN'; n = n.parentElement) { const st = getComputedStyle(n); if (st.overflowX !== 'visible' && !['auto', 'scroll'].includes(st.overflowX) && st.display !== 'inline' && n.scrollWidth > n.clientWidth + 1) cut.push(`${el.textContent} in .${n.className}`); }
        if (el.tagName !== 'text' && el.tagName !== 'tspan' && !ns.some((x) => el.textContent!.includes(x))) cut.push(el.textContent!);
      }
      return [cut, document.documentElement.scrollWidth - innerWidth] as const;
    }, names);
    await b.getByRole('button', { name: 'I’m ready' }).click();
    expect(await whole(), `${id} lobby`).toEqual([[], 0]);
    await a.getByRole('button', { name: 'Start game' }).click();
    await a.waitForTimeout(900);
    if (id === 'hand-cricket') await a.screenshot({ path: `${process.env.SHOT_DIR ?? 'e2e-shots'}/names-versus.png` });
    await a.waitForTimeout(2200);
    expect(await whole(), id).toEqual([[], 0]);
    await a.screenshot({ path: `${process.env.SHOT_DIR ?? 'e2e-shots'}/names-${id}.png` });
    for (const p of [a, b]) {
      await p.getByRole('button', { name: 'Leave', exact: true }).click();
      const sure = p.getByRole('button', { name: 'Forfeit and leave' });
      if (await sure.waitFor({ timeout: 1500 }).then(() => true, () => false)) await sure.click();
      await p.waitForURL('**/home');
    }
  }
});
