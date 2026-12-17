import { test, expect, type Page } from '@playwright/test';

const sunday = Date.parse('2027-01-03T07:00:00Z');
const week = 7 * 86400000;

// Exercise Capacitor's bridge and the real game against a controllable platform account.
async function launch(page: Page, platform: 'ios' | 'android', best = 1550, configured = true) {
  await page.clock.setFixedTime(sunday + 60000);
  await page.addInitScript(
    ({ platform, best, configured }) => {
      const win = window as any;
      if (platform === 'android') win.androidBridge = {};
      else win.webkit = { messageHandlers: { bridge: {} } };
      const calls: unknown[] = [];
      win.calls = calls;
      win.Capacitor = {
        PluginHeaders: configured
          ? [
              {
                name: 'WaxbookLeaderboard',
                methods: ['show', 'submit'].map((name) => ({ name, rtype: 'promise' })),
              },
            ]
          : [],
        async nativePromise(plugin: string, method: string, options: unknown) {
          if (plugin !== 'WaxbookLeaderboard') throw Error('Unavailable');
          calls.push([method, options ?? null]);
          if (win.fail) throw { code: win.fail };
          if (win.hold) await new Promise((resolve) => (win.resume = resolve));
        },
      };
      if (!localStorage.getItem('chromapress_save_v1')) {
        localStorage.setItem(
          'chromapress_save_v1',
          JSON.stringify({
            weeklyScores: { '2026-12-28': 4800, '2027-01-03': best },
            bestRushScore: 4800,
          })
        );
      }
    },
    { platform, best, configured }
  );
  const webRequests: string[] = [];
  page.on('request', (r) => {
    if (new URL(r.url()).pathname === '/rush') webRequests.push(r.url());
  });
  await page.goto('/');
  await page.locator('#btn-rush').tap();
  return webRequests;
}

const calls = (page: Page) => page.evaluate(() => (window as any).calls);

for (const platform of ['ios', 'android'] as const) {
  const provider = platform === 'ios' ? 'Game Center' : 'Google Play Games';
  test(provider + ' only submits the current best after an explicit tap', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    const requests = await launch(page, platform);
    await expect(page.getByText(provider, { exact: true })).toBeVisible();
    await expect(page.getByText('Weekly best 1550 · All time 4800')).toBeVisible();
    await expect(page.getByText('Post score anonymously')).toHaveCount(0);
    expect(await calls(page)).toEqual([]);
    await page.getByText('View leaderboard').tap();
    expect(await calls(page)).toEqual([['show', null]]);
    await page.evaluate(() => ((window as any).hold = true));
    const post = page.getByRole('button', { name: 'Post score', exact: true });
    await post.tap();
    await expect(post).toBeDisabled();
    await expect(page.getByText('View leaderboard')).toBeDisabled();
    await page.evaluate(() => (window as any).resume());
    await expect(page.getByText('Score sent to ' + provider + '.')).toBeVisible();
    expect(await calls(page)).toEqual([
      ['show', null],
      ['submit', { score: 1550, weekStartMs: sunday }],
    ]);
    expect(requests).toEqual([]);
  });
}

test('Sign-in cancellation, platform failure and offline play preserve local scores', async ({
  page,
  context,
}) => {
  const requests = await launch(page, 'ios');
  const post = page.getByText('Post score', { exact: true });
  await page.evaluate(() => ((window as any).fail = 'SIGN_IN_REQUIRED'));
  await post.tap();
  await expect(page.getByText(/Sign in to Game Center/)).toBeVisible();
  await page.evaluate(() => ((window as any).fail = 'UNAVAILABLE'));
  await post.tap();
  await expect(page.getByText(/Game Center is unavailable/)).toBeVisible();
  await context.setOffline(true);
  await post.tap();
  await expect(page.getByText(/You’re offline/)).toBeVisible();
  await context.setOffline(false);
  expect(await calls(page)).toHaveLength(2);
  await page.reload();
  await page.locator('#btn-rush').tap();
  await expect(page.getByText(/Weekly best 1550/)).toBeVisible();
  expect(await calls(page)).toEqual([]);
  expect(requests).toEqual([]);
});

test('A sheet kept open across the Sunday reset cannot post a stale score', async ({ page }) => {
  await launch(page, 'android');
  await page.clock.setFixedTime(sunday + week);
  await page.getByText('Post score', { exact: true }).tap();
  await expect(page.getByText('Weekly best 0 · All time 4800')).toBeVisible();
  await expect(page.getByText('Post score', { exact: true })).toHaveCount(0);
  await expect(page.getByText('View leaderboard')).toBeVisible();
  expect(await calls(page)).toEqual([]);
});

test('Without Play Games IDs, the Android app plays locally even on a leaderboard host', async ({ page }) => {
  const requests = await launch(page, 'android', 1550, false);
  await expect(page.getByText(/Playing locally/)).toBeVisible();
  await expect(page.getByText(/Post score|View leaderboard/)).toHaveCount(0);
  await page.getByText('Start Rush').tap();
  await expect(page.locator('#rush-bar')).toBeVisible();
  expect(requests).toEqual([]);
});
