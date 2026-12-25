import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { GAME_MODULES } from '@recess/shared';

const SHOTS = process.env.SHOT_DIR ?? 'e2e-shots';
mkdirSync(SHOTS, { recursive: true });

async function guest(page: Page, name: string) {
  await page.goto('/login');
  await page.getByRole('tab', { name: 'Play as guest' }).click();
  await page.getByLabel('What should we call you?').fill(name);
  await page.getByRole('checkbox', { name: /18 or older/ }).check();
  await page.getByRole('button', { name: 'Play as guest' }).click();
}
const unique = (n: string) => `${n} ${Math.random().toString(36).slice(2, 8)}`;

test('two players can share a display name; a taken username is flagged with a free one to pick', async ({ browser }) => {
  const a = await (await browser.newContext()).newPage();
  const b = await (await browser.newContext()).newPage();
  await guest(a, '🔥 Zoya');
  await guest(b, '🔥 Zoya');
  await b.waitForURL('**/home');
  const username = `zoya${Date.now().toString(36)}`;
  expect((await a.request.post('/api/auth/register', { data: { username, email: `${username}@example.com`, password: 'correct horse battery', displayName: '🔥 Zoya', ageConfirmed: true } })).ok()).toBe(true);
  await b.goto('/register');
  await b.getByLabel('Username').fill(username.toUpperCase());
  await expect(b.getByText('Taken')).toBeVisible();
  await b.locator('p', { hasText: 'Try' }).getByRole('button').first().click();
  await expect(b.getByText('Free', { exact: true })).toBeVisible();
});

test('Quick play from Home: searches, offers a bot, and starts', async ({ page }) => {
  await guest(page, unique('Quick'));
  await page.waitForURL('**/home');
  await page.getByRole('button', { name: /Quick play/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: /Connect 4/ }).click();
  const panel = page.getByRole('dialog', { name: 'Finding an opponent' });
  await expect(panel.getByText('Looking for an opponent')).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/search.png` });
  await expect(panel.getByRole('button', { name: 'Play a bot' })).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/search-offer.png` });
  await panel.getByRole('button', { name: 'Play a bot' }).click();
  await page.getByRole('button', { name: /^Easy/ }).click();
  await page.waitForURL('**/r/*');
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${SHOTS}/versus.png` });
  await expect(page.getByText('Bot', { exact: true }).first()).toBeVisible();
  // The bot answers a real move.
  await expect(page.getByText('Your move — drop a disc')).toBeVisible({ timeout: 15_000 });
  await page.getByRole('button', { name: 'Drop in column 4' }).click();
  await expect(page.getByText('Your move — drop a disc')).toBeHidden();
  await expect(page.getByText('Your move — drop a disc')).toBeVisible({ timeout: 15_000 });
});

test('host can fill a lobby with bots', async ({ page }) => {
  await guest(page, unique('Lobby'));
  await page.waitForURL('**/home');
  await page.goto('/games/chinese-whispers');
  await page.getByRole('button', { name: 'Create a room' }).click();
  await page.waitForURL('**/r/*');
  await page.getByRole('button', { name: 'Add a bot' }).click();
  if (await page.getByRole('button', { name: /^Easy/ }).waitFor({ timeout: 800 }).then(() => true, () => false)) await page.getByRole('button', { name: /^Easy/ }).click();
  await page.getByRole('button', { name: 'Add a bot' }).click();
  await expect(page.getByText('Everyone’s ready!')).toBeVisible();
  await page.getByRole('button', { name: 'Start game' }).click();
  await expect(page.getByLabel('Game', { exact: true }).getByText(/message|whisper/i).first()).toBeVisible();
});

test.describe('every game against a bot', () => {
  for (const id of Object.keys(GAME_MODULES)) {
    test(id, async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(m.text()));
      await guest(page, unique('Solo'));
      await page.waitForURL('**/home');
      await page.goto(`/games/${id}`);
      if (id === 'chinese-whispers') {
        // Needs three: open a public table and fill it with bots.
        await page.getByRole('button', { name: 'Join a public lobby' }).click();
        await page.getByRole('button', { name: 'Add a bot' }).click();
        await page.getByRole('button', { name: /^Easy/ }).click();
        await page.getByRole('button', { name: 'Add a bot' }).click();
        await page.getByRole('button', { name: 'Start game' }).click();
      } else await page.getByRole('button', { name: /Find an opponent|Play with a bot/ }).click();
      if (!['truth-or-dare', 'chinese-whispers'].includes(id)) await page.getByRole('button', { name: 'Play a bot' }).click({ timeout: 20_000 });
      if (id !== 'chinese-whispers') await page.getByRole('button', { name: /^Easy/ }).click();
      await page.waitForURL('**/r/*');
      await expect(page.getByText('Bot', { exact: true }).first()).toBeVisible();
      await page.waitForTimeout(5000);
      await page.screenshot({ path: `${SHOTS}/bot-${id}.png`, fullPage: true });
      await expect(page.getByText(/Something went wrong|can’t be displayed/i)).toHaveCount(0);
      // The same live game on a small phone: nothing may stick out past the edge.
      await page.setViewportSize({ width: 360, height: 740 });
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${SHOTS}/small-${id}.png` });
      const sticking = await page.evaluate(() =>
        [...document.querySelectorAll('section[aria-label="Game"] *')]
          .filter((el) => {
            const r = el.getBoundingClientRect();
            if (!r.width || r.right <= innerWidth + 1) return false;
            for (let p = el.parentElement; p; p = p.parentElement) if (['auto', 'scroll', 'hidden', 'clip'].includes(getComputedStyle(p).overflowX)) return false;
            return true;
          })
          .map((el) => `${el.tagName} ${el.getAttribute('aria-label') ?? el.textContent?.slice(0, 30)}`)
          .slice(0, 5),
      );
      expect(sticking).toEqual([]);
      expect(errors).toEqual([]);
    });
  }
});
