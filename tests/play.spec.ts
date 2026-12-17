import { test, expect, type Page } from '@playwright/test';
async function stamp(page: Page, x: number, y: number, n = 5) {
  const box = (await page.locator('#game').boundingBox())!;
  const size = Math.min(box.width - 14, box.height - 26, 448);
  const cell = (size - 2 * Math.round(size * 0.028) - 8) / n;
  await page.touchscreen.tap(
    box.x + box.width / 2 + cell * (x - (n - 1) / 2) - 4,
    box.y + box.height / 2 + cell * (y - (n - 1) / 2) + 1
  );
}
test.beforeEach(async ({ page }) => {
  page.on('pageerror', (err) => {
    throw err;
  });
  await page.goto('/');
  await expect(page.locator('.stamp-card.selected')).toContainText('Blue');
});
test('Garden, failure, undo, rescue, reward and campaign', async ({ page }) => {
  await stamp(page, 1, 1);
  await page.getByRole('button', { name: '↶ Undo', exact: true }).last().click();
  await stamp(page, 1, 1);
  await page.getByText('Free rescue hint').click();
  await stamp(page, 2, 3);
  await expect(page.locator('#victory-title')).toHaveText('Blue + yellow = green!');
  await page.locator('#reward').getByText('Sketchbook').click();
  await expect(page.locator('#sheet-title')).toHaveText('My sketchbook');
  await page.locator('#btn-sheet-close').click();
  await page.locator('#btn-next').click();
  await expect(page.locator('#match-label')).toHaveText('0%');
  await stamp(page, 0, 1, 4);
  await page.locator('.stamp-card').nth(1).click();
  await stamp(page, 1, 1, 4);
  await expect(page.locator('#victory-title')).toHaveText('First Overprint');
  await page.locator('#btn-next').click();
  await page.reload();
  await expect(page.locator('#level-badge')).toHaveText('PAGE 02');
});
test('Doodle invitation works in a fresh browser, with a different fold per stamp', async ({
  page,
  browser,
}) => {
  await page.locator('#btn-sandbox').click();
  await stamp(page, 0, 0);
  await page.locator('#btn-sb-mirror').click();
  await page.locator('.stamp-card').nth(1).click();
  await stamp(page, 1, 3);
  await page.locator('#btn-undo').click();
  await stamp(page, 1, 4);
  await page.locator('#btn-create').click();
  const text = await page.locator('textarea').inputValue();
  const friend = await browser.newPage({ hasTouch: true });
  await friend.goto(text.split('\n')[1]);
  await expect(friend.locator('#level-subtitle')).toHaveText('Friend challenge');
  await stamp(friend, 0, 0);
  await friend.locator('.stamp-card').nth(1).click();
  await stamp(friend, 1, 4);
  await expect(friend.locator('#victory-kicker')).toHaveText('Challenge complete');
  await friend.close();
});
test('iOS keeps Doodle local and accepts only built-in invites from links and pasted messages', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const win = window as any;
    win.webkit = { messageHandlers: { bridge: {} } };
    win.Capacitor = { PluginHeaders: [] };
  });
  await page.goto('/?ios#WB1-d000');
  await expect(page.locator('#instruction')).toContainText('Doodle codes');
  await expect(page.locator('#level-badge')).not.toHaveText('FRIEND');
  await page.locator('#btn-sandbox').tap();
  await expect(page.locator('#btn-create')).toHaveCount(0);
  await page.locator('#btn-sb-mirror').tap();
  await page.locator('#btn-sb-shape').tap();
  await stamp(page, 2, 2);
  await expect(page.locator('#btn-undo')).toBeEnabled();
  await expect(page.locator('#instruction')).toHaveText('Doodles stay on this device.');
  await page.evaluate(() => (location.hash = '#WB1-d001'));
  await expect(page.locator('#instruction')).toContainText('Doodle codes');
  await expect(page.locator('#level-badge')).toHaveText('DOODLE');
  await page.locator('#btn-studio-menu').tap();
  await page.getByText('Enter invite').tap();
  await page.locator('#sheet-body input').fill('Try my drawing! https://example.com/#WB1-d000');
  await page.getByText('Play challenge').tap();
  await expect(page.locator('#sheet-body')).toContainText('Doodle codes');
  await page.locator('#sheet-body input').fill('WB1-p1');
  await page.getByText('Play challenge').tap();
  await expect(page.locator('#level-subtitle')).toHaveText('First Overprint');
  await stamp(page, 0, 1, 4);
  await page.locator('.stamp-card').nth(1).tap();
  await stamp(page, 1, 1, 4);
  await page.locator('#reward').getByText('Invite a friend').tap();
  await expect(page.locator('textarea')).toHaveValue(/WB1-p1$/);
  await page.getByText('Try it', { exact: true }).tap();
  await expect(page.locator('#level-badge')).toHaveText('FRIEND');
  await page.evaluate(() => (location.hash = '#WB1-i0'));
  await expect(page.locator('#level-subtitle')).toHaveText(/First Bloom/i);
});

test('Android can still send and receive a custom Doodle', async ({ page }) => {
  await page.addInitScript(() => {
    const win = window as any;
    win.androidBridge = {};
    win.Capacitor = { PluginHeaders: [] };
  });
  await page.goto('/?android');
  await page.locator('#btn-sandbox').tap();
  await stamp(page, 0, 0);
  await page.locator('#btn-create').tap();
  await expect(page.locator('textarea')).toHaveValue(/WB1-d/);
  await page.getByText('Try it', { exact: true }).tap();
  await expect(page.locator('#level-subtitle')).toHaveText('Friend challenge');
});

test('offline Daily, hints, and Rush', async ({ page, context }) => {
  await context.setOffline(true);
  await page.locator('#btn-daily').click();
  await expect(page.locator('#btn-daily')).toHaveClass(/active/);
  await page.locator('#btn-hint').click();
  await expect(page.locator('#instruction')).toContainText('outlined');
  await page.locator('#btn-rush').click();
  await page.getByText('Start Rush').click();
  await expect(page.locator('#rush-bar')).toBeVisible();
  await page.locator('#btn-rush-skip').click();
  await expect(page.locator('#level-subtitle')).toContainText('#2');
});
test('responsive notebook', async ({ page }) => {
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [768, 1024],
    [1080, 720],
    [667, 375],
  ]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(160);
    const box = (await page.locator('#game').boundingBox())!;
    expect(box.height, String(width)).toBeGreaterThan(160);
    const goal = (await page.locator('#target-strip').boundingBox())!;
    const sketches = (await page.locator('#album').boundingBox())!;
    expect(goal.y + goal.height, String(width)).toBeLessThanOrEqual(sketches.y);
    const desk = (await page.locator('.print-desk').boundingBox())!;
    expect(sketches.y + sketches.height, String(width)).toBeLessThanOrEqual(desk.y);
    expect(desk.y + desk.height).toBeLessThanOrEqual(height + 1);
    if (process.env.CAPTURE) await page.screenshot({ path: 'marketing-output/play-' + width + '.png' });
  }
});

test('Three different Daily wins unlock and persist the Meadow cover, even with a gap', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-06T12:00:00'));
  await page.evaluate(() => {
    const key = 'chromapress_save_v1';
    const save = JSON.parse(localStorage.getItem(key)!);
    save.dailyCompletedDates = ['2026-12-01', '2026-12-03'];
    localStorage.setItem(key, JSON.stringify(save));
  });
  await page.reload();
  await page.locator('#btn-daily').click();
  await stamp(page, 2, 1);
  await stamp(page, 2, 3);
  await stamp(page, 2, 3);
  await page.getByText('Use Meadow', { exact: true }).click();
  await expect(page.locator('#sheet-title')).toHaveText('My sketchbook');
  await page.reload();
  await expect(page.locator('#app')).toHaveClass(/decorated/);
  await page.locator('#album').click();
  await expect(page.getByText('My sticker page')).toBeVisible();
  await page.locator('.book-grid button').first().click();
  await page.locator('.book-grid button').last().click();
  await expect(page.getByText('Pick a sticker')).toHaveCount(0);
});
test('A friend cannot unlock arbitrary campaign pages, and the full garden unlocks crayons', async ({
  page,
}) => {
  await page.goto('/#WB1-p28');
  await expect(page.locator('#level-badge')).toHaveText('FRIEND');
  expect(
    await page.evaluate(() => JSON.parse(localStorage.getItem('chromapress_save_v1')!).highestUnlocked)
  ).toEqual(1);
  await page.evaluate(() => {
    const key = 'chromapress_save_v1';
    const save = JSON.parse(localStorage.getItem(key)!);
    save.pictures = [1, 2];
    localStorage.setItem(key, JSON.stringify(save));
  });
  await page.goto('/?from=album#WB1-i0');
  await stamp(page, 2, 1);
  await stamp(page, 2, 3);
  await stamp(page, 2, 3);
  await expect(page.getByText('Use Rosewood')).toBeVisible();
  await page.locator('#btn-next').click();
  await page.locator('#btn-studio-menu').click();
  await page.getByText('Wildflower crayons').click();
  await expect(page.locator('.theme-row.selected')).toContainText('Wildflower');
});

test('An old stats preference cannot enable gameplay tracking', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() === 'POST') uploads.push(request.url());
  });
  await page.evaluate(() => localStorage.setItem('waxbook_metrics', 'yes'));
  await page.reload();
  await page.locator('#btn-studio-menu').click();
  await expect(page.getByText(/gameplay stats|sharing stats|gameplay counts/i)).toHaveCount(0);
  await page.locator('#btn-sheet-close').click();
  await page.locator('#btn-daily').click();
  await stamp(page, 1, 1);
  expect(uploads).toEqual([]);
  expect(
    await page.evaluate(() => [localStorage.getItem('waxbook_counts'), localStorage.getItem('waxbook_id')])
  ).toEqual([null, null]);
});
test('Weekly leaderboard accepts a saved score only after a manual post', async ({ page }) => {
  await page.clock.setFixedTime(new Date());
  await page.evaluate(() => {
    const d = new Date();
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    const week = [
      d.getFullYear(),
      String(d.getMonth() + 1).padStart(2, '0'),
      String(d.getDate()).padStart(2, '0'),
    ].join('-');
    const key = 'chromapress_save_v1';
    const save = JSON.parse(localStorage.getItem(key)!);
    save.weeklyScores[week] = 1200;
    localStorage.setItem(key, JSON.stringify(save));
  });
  await page.reload();
  await page.locator('#btn-rush').click();
  await expect(page.getByText('No scores posted yet.')).toBeVisible();
  await page.getByText('Post score anonymously').click();
  await expect(page.getByText(/1\. Artist .*1200/)).toBeVisible();
});

test('Pages shows all 20 chapters, locks future pages and opens the saved chapter', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.locator('#btn-levels').tap();
  await expect(page.locator('.chapter-header')).toHaveCount(20);
  await expect(page.locator('.level-tile')).toHaveCount(200);
  await expect(page.locator('.level-tile:enabled')).toHaveCount(1);
  await expect(page.locator('.chapter-section[open]')).toContainText('CMY Basics');
  await page.locator('.chapter-header').filter({ hasText: 'Grand Exhibition' }).tap();
  await expect(page.getByRole('button', { name: 'Page 200, Locked' })).toBeDisabled();
  await expect(page.getByText('Clear page 190 to open Grand Exhibition.')).toBeVisible();
  await page.locator('.campaign-progress button').tap();
  await expect(page.locator('#level-badge')).toHaveText('PAGE 01');
  await page.evaluate(() => {
    const key = 'chromapress_save_v1';
    const save = JSON.parse(localStorage.getItem(key)!);
    const records = Object.fromEntries(
      Array.from({ length: 29 }, (_, i) => [i + 1, { stars: 3, bestPresses: 3 }])
    );
    localStorage.setItem(key, JSON.stringify({ ...save, records, currentLevel: 30, highestUnlocked: 30 }));
  });
  await page.reload();
  for (const [x, y] of [
    [0, 1],
    [0, 0],
    [1, 2],
    [1, 2],
  ]) {
    await page.locator('#btn-hint').tap();
    await stamp(page, x, y);
  }
  await expect(page.locator('#victory-kicker')).toHaveText('Chapter complete');
  await expect(page.locator('#reward')).toContainText('Up next · Bauhaus Lab');
  await page.getByRole('button', { name: 'Next chapter →' }).tap();
  await page.reload();
  await expect(page.locator('#album')).toContainText('Bauhaus Lab');
  await page.locator('#btn-levels').tap();
  await expect(page.locator('.chapter-section[open]')).toContainText('Bauhaus Lab');
  const tile = page.getByRole('button', { name: 'Page 31, Play' });
  await expect(tile).toBeInViewport();
  await tile.tap();
  await expect(page.locator('#level-subtitle')).toHaveText('Corner Study');
  for (const [x, y] of [
    [0, 0],
    [2, 2],
    [0, 1],
    [1, 0],
  ]) {
    await page.locator('#btn-hint').tap();
    await stamp(page, x, y, 4);
  }
  await expect(page.locator('#victory-title')).toHaveText('Corner Study');
  await page.locator('#btn-next').tap();
  await expect(page.locator('#level-badge')).toHaveText('PAGE 32');
});

test('Page 200 awards the last sticker and continues to endless play after reload', async ({ page }) => {
  await page.evaluate(() => {
    const key = 'chromapress_save_v1';
    const save = JSON.parse(localStorage.getItem(key)!);
    const records = Object.fromEntries(
      Array.from({ length: 199 }, (_, i) => [i + 1, { stars: 3, bestPresses: 5 }])
    );
    localStorage.setItem(
      key,
      JSON.stringify({ ...save, records, started: true, currentLevel: 200, highestUnlocked: 200 })
    );
  });
  await page.reload();
  await expect(page.locator('#level-subtitle')).toHaveText('Golden Crown');
  for (const [x, y] of [
    [0, 1],
    [2, 1],
    [2, 1],
    [1, 1],
    [0, 2],
    [2, 3],
    [2, 4],
  ]) {
    await page.locator('#btn-hint').tap();
    await stamp(page, x, y);
  }
  await expect(page.locator('#victory-kicker')).toHaveText('Campaign complete');
  await expect(page.locator('#reward')).toContainText('Grand Exhibition sticker earned');
  await expect(page.locator('#reward .sticker')).toHaveCount(2);
  await page.getByRole('button', { name: 'Endless →' }).tap();
  await page.reload();
  await expect(page.locator('#level-badge')).toHaveText('PAGE 201');
  await page.locator('#btn-levels').tap();
  await expect(page.locator('.campaign-progress')).toContainText('20 / 20 chapter stickers');
  await expect(page.locator('.chapter-section[open]')).toContainText('Endless 1');
  await expect(page.locator('.level-tile[aria-current]')).toBeInViewport();
  await page.locator('#btn-sheet-close').tap();
  await page.locator('#album').tap();
  await page.locator('.book-grid button').first().tap();
  await expect(page.getByText('Pin', { exact: true })).toHaveCount(220);
});
