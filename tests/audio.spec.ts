import { test, expect } from '@playwright/test';

declare global {
  interface Window {
    audioProbe: { contexts: AudioContext[]; peaks: number[] };
  }
}

test('A tap starts both audio channels and a later tap recovers suspended audio', async ({ page }) => {
  await page.addInitScript(() => {
    // Simulate a browser where audio is blocked until the touch is released.
    let active = false;
    window.addEventListener(
      'touchend',
      () => {
        active = true;
        window.setTimeout(() => (active = false), 0);
      },
      true
    );
    const probe: Window['audioProbe'] = { contexts: [], peaks: [] };
    window.audioProbe = probe;
    const OriginalContext = window.AudioContext;
    window.AudioContext = class extends OriginalContext {
      constructor() {
        super();
        probe.contexts.push(this);
        if (!active) void this.suspend();
      }
      resume() {
        return active ? super.resume() : new Promise<void>(() => {});
      }
    };
    // Tap the signal just before the speakers. Running contexts alone can be silent.
    const connect = AudioNode.prototype.connect;
    const meters = new Map<BaseAudioContext, AnalyserNode>();
    AudioNode.prototype.connect = function (this: AudioNode, target: AudioNode, ...rest: number[]) {
      const ctx = this.context;
      if (target === ctx.destination) {
        if (!meters.has(ctx)) {
          const meter = ctx.createAnalyser();
          meters.set(ctx, meter);
          const index = probe.peaks.push(0) - 1;
          const data = new Float32Array(meter.fftSize);
          window.setInterval(() => {
            meter.getFloatTimeDomainData(data);
            for (const sample of data) probe.peaks[index] = Math.max(probe.peaks[index], Math.abs(sample));
          }, 16);
        }
        Reflect.apply(connect, this, [meters.get(ctx)]);
      }
      return Reflect.apply(connect, this, [target, ...rest]);
    } as AudioNode['connect'];
  });
  await page.goto('/#WB1-p2');
  await page.locator('#game').tap();
  const hasOutput = () => page.evaluate(() => window.audioProbe.peaks.filter((n) => n > 0.005).length);
  await expect.poll(hasOutput).toBe(2);
  await page.evaluate(async () => {
    await Promise.all(window.audioProbe.contexts.map((ctx) => ctx.suspend()));
    window.audioProbe.peaks.fill(0);
  });
  await page.locator('#game').tap();
  await expect
    .poll(() => page.evaluate(() => window.audioProbe.contexts.map((ctx) => ctx.state)))
    .toEqual(['running', 'running']);
  await expect.poll(hasOutput).toBe(2);
});

test.describe('Apple mobile sound controls', () => {
  test.use({
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1',
  });

  test('Media playback is opt-in and normal sound preferences persist', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'audioSession', { value: { type: 'auto' }, configurable: true });
    });
    const session = () => page.evaluate(() => Reflect.get(navigator, 'audioSession').type);
    await page.goto('/');
    await page.locator('#btn-studio-menu').tap();
    await page.getByRole('button', { name: 'Test sound' }).tap();
    expect(await session()).toBe('auto');
    await page.getByRole('button', { name: 'Play in Silent Mode · Off' }).tap();
    expect(await session()).toBe('playback');
    await page.getByRole('button', { name: 'Play in Silent Mode · On' }).tap();
    expect(await session()).toBe('auto');
    for (const name of ['MUSIC', 'SFX']) await page.locator('.toggle-tile').filter({ hasText: name }).tap();
    await page.reload();
    await page.locator('#btn-studio-menu').tap();
    await expect(page.locator('.toggle-tile.off')).toHaveCount(2);
    await expect(page.getByRole('button', { name: 'Enable SFX to test' })).toBeDisabled();
    await page.locator('.toggle-tile').filter({ hasText: 'SFX' }).tap();
    await expect(page.getByRole('button', { name: 'Test sound' })).toBeEnabled();
  });

  test('Without the Audio Session API the player can still test the chime', async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(navigator, 'audioSession', { value: undefined }));
    await page.goto('/');
    await page.locator('#btn-studio-menu').tap();
    await expect(page.getByText(/turn off Silent Mode/)).toBeVisible();
    await expect(page.getByRole('button', { name: /Play in Silent Mode/ })).toHaveCount(0);
    await page.getByRole('button', { name: 'Test sound' }).tap();
  });
});
