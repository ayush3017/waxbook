import { test, expect, type Page } from '@playwright/test';

const sunday = Date.parse('2027-01-03T07:00:00Z');
const week = 7 * 86400000;

// Exercise Capacitor's bridge and the real game against a controllable platform account.
async function launch(
  page: Page,
  platform: 'ios' | 'android',
  best = 1550,
  configured = true,
  holdLogin = false
) {
  await page.clock.setFixedTime(sunday + 60000);
  await page.addInitScript(
    ({ platform, best, configured, holdLogin }) => {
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
                methods: [
                  ...['show', 'submit', 'signIn'].map((name) => ({ name, rtype: 'promise' })),
                  { name: 'addListener', rtype: 'callback' },
                ],
              },
              {
                name: 'AdMob',
                methods: [
                  ...['initialize', 'trackingAuthorizationStatus', 'requestConsentInfo'].map((name) => ({
                    name,
                    rtype: 'promise',
                  })),
                  { name: 'addListener', rtype: 'callback' },
                ],
              },
            ]
          : [],
        nativeCallback(plugin: string, method: string, options: any, callback: unknown) {
          if (
            plugin === 'WaxbookLeaderboard' &&
            method === 'addListener' &&
            options.eventName === 'authenticationChanged'
          )
            win.accountChanged = callback;
          return 'listener';
        },
        async nativePromise(plugin: string, method: string, options: unknown) {
          if (plugin === 'AdMob') {
            if (method === 'trackingAuthorizationStatus') {
              win.trackingChecked = true;
              return { status: 'denied' };
            }
            return {};
          }
          if (plugin !== 'WaxbookLeaderboard') throw Error('Unavailable');
          calls.push([method, options ?? null]);
          if (win.fail) throw { code: win.fail };
          if (method === 'signIn') {
            if (holdLogin) return new Promise((resolve) => (win.finishLogin = resolve));
            return { authenticated: true };
          }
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
    { platform, best, configured, holdLogin }
  );
  const webRequests: string[] = [];
  page.on('request', (r) => {
    if (new URL(r.url()).pathname === '/rush') webRequests.push(r.url());
  });
  await page.goto('/');
  if (platform === 'ios' && configured) {
    await expect.poll(() => calls(page)).toEqual([['signIn', null]]);
  }
  await page.locator('#btn-rush').tap();
  return webRequests;
}

const calls = (page: Page) => page.evaluate(() => (window as any).calls);

test('Game Center starts once before consent, supports cancellation and follows account changes', async ({
  page,
}) => {
  await launch(page, 'ios', 1550, true, true);
  await expect(page.getByText('Checking Game Center…')).toBeVisible();
  await expect(page.getByText('View leaderboard')).toBeDisabled();
  await expect(page.getByText('Start Rush')).toBeEnabled();
  expect(await page.evaluate(() => (window as any).trackingChecked)).toBeFalsy();
  await page.evaluate(() => (window as any).finishLogin({ authenticated: false }));
  await expect(page.getByText(/Playing locally.*Settings/)).toBeVisible();
  await page.waitForFunction(() => (window as any).trackingChecked);
  await expect(page.getByText('View leaderboard')).toBeEnabled();
  await page.evaluate(() => (window as any).accountChanged({ authenticated: true }));
  await expect(page.getByText('Signed in to Game Center.')).toBeVisible();
  await page.evaluate(() => (window as any).accountChanged({ authenticated: false }));
  await page.locator('#btn-sheet-close').tap();
  await page.locator('#btn-rush').tap();
  await expect(page.getByText(/Playing locally.*Settings/)).toBeVisible();
  await page.getByText('Start Rush').tap();
  await expect(page.locator('#rush-bar')).toBeVisible();
  expect(await calls(page)).toEqual([['signIn', null]]);
});

test('Game Center can sign in before the first Weekly Rush period opens', async ({ page }) => {
  await launch(page, 'ios', 0);
  await page.evaluate(() => ((window as any).fail = 'NO_ACTIVE_WEEK'));
  await page.getByText('View leaderboard').tap();
  await expect(page.getByText('Signed in to Game Center.')).toBeVisible();
  await expect(page.getByText(/No Weekly Rush leaderboard is active/)).toBeVisible();
  await expect(page.getByText('Start Rush')).toBeEnabled();
  expect(await calls(page)).toEqual([
    ['signIn', null],
    ['show', null],
  ]);
});

for (const platform of ['ios', 'android'] as const) {
  const provider = platform === 'ios' ? 'Game Center' : 'Google Play Games';
  const startup = platform === 'ios' ? [['signIn', null]] : [];
  test(provider + ' only submits the current best after an explicit tap', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    const requests = await launch(page, platform);
    await expect(page.getByText(provider, { exact: true })).toBeVisible();
    await expect(page.getByText('Weekly best 1550 · All time 4800')).toBeVisible();
    await expect(page.getByText('Post score anonymously')).toHaveCount(0);
    if (platform === 'ios') await expect(page.getByText('Signed in to Game Center.')).toBeVisible();
    expect(await calls(page)).toEqual(startup);
    await page.getByText('View leaderboard').tap();
    expect(await calls(page)).toEqual([...startup, ['show', null]]);
    await page.evaluate(() => ((window as any).hold = true));
    const post = page.getByRole('button', { name: 'Post score', exact: true });
    await post.tap();
    await expect(post).toBeDisabled();
    await expect(page.getByText('View leaderboard')).toBeDisabled();
    await page.evaluate(() => (window as any).resume());
    await expect(page.getByText('Score sent to ' + provider + '.')).toBeVisible();
    expect(await calls(page)).toEqual([
      ...startup,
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
  expect(await calls(page)).toHaveLength(3);
  await page.reload();
  await page.locator('#btn-rush').tap();
  await expect(page.getByText(/Weekly best 1550/)).toBeVisible();
  expect(await calls(page)).toEqual([['signIn', null]]);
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
