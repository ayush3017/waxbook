// Capture the built game using real taps, the actual puzzle solutions and its Web Audio mix.
import { chromium } from '@playwright/test';
import { mkdir, writeFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { app } from '../server/serve.mjs';
import { database } from '../server/db.mjs';
import { readChallenge } from '../src/game/challenge.ts';
import { getRotatedOffsets } from '../src/game/levels.ts';

const output = 'marketing-output';
await mkdir(output, { recursive: true });
const temp = await mkdtemp(join(tmpdir(), 'waxbook-'));
const browser = await chromium.launch();
const db = database(':memory:');
const server = app(db);
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const base = 'http://127.0.0.1:' + server.address().port + '/';
const variants = [
  ['green', 'i0', 'Can you make green without a green stamp?'],
  ['three', 'i2', 'Only three stamps. Can you solve it?'],
  ['color', 'p2', 'Which color makes the center orange?'],
  ['tape', 'p13', 'Wait until the tape peels off…'],
];

function captureAudio() {
  const mix = new AudioContext();
  const output = mix.createMediaStreamDestination();
  // Keep the recorder clock going during the silent opening before the first tap.
  const tone = mix.createConstantSource();
  tone.offset.value = 0.00001;
  tone.connect(output);
  tone.start();
  const recorder = new MediaRecorder(output.stream);
  const parts = [];
  recorder.ondataavailable = (e) => parts.push(e.data);
  const connect = AudioNode.prototype.connect;
  const inputs = new WeakMap();
  AudioNode.prototype.connect = function (dest, ...options) {
    if (dest === this.context.destination && this.context !== mix) {
      let input = inputs.get(this.context);
      if (!input) {
        input = this.context.createMediaStreamDestination();
        inputs.set(this.context, input);
        mix.createMediaStreamSource(input.stream).connect(output);
      }
      connect.call(this, input);
    }
    return connect.call(this, dest, ...options);
  };
  window.startMix = async () => {
    await mix.resume();
    recorder.start();
  };
  window.finalMix = () =>
    new Promise((resolve) => {
      recorder.onstop = async () => {
        const data = new Uint8Array(await new Blob(parts).arrayBuffer());
        let text = '';
        for (let i = 0; i < data.length; i += 8192) text += String.fromCharCode(...data.slice(i, i + 8192));
        resolve(btoa(text));
      };
      recorder.stop();
    });
}
async function play([clip, id, hook]) {
  const viewport = { width: 432, height: 768 };
  const context = await browser.newContext({
    viewport,
    hasTouch: true,
    recordVideo: { dir: temp, size: viewport },
  });
  const page = await context.newPage();
  const video = page.video();
  const start = Date.now();
  await page.addInitScript(captureAudio);
  const code = 'WB1-' + id;
  const level = readChallenge(code, 'auto');
  await page.goto(base + '#' + code);
  await page.addStyleTag({
    content: `
    body{background:#174c45;padding:110px 14px 0}
    #app{height:635px;padding-top:12px;padding-bottom:10px;gap:4px}
    #app .sticker{width:41px}
    #app #target-thumb{width:59px}
    #app .edition-name,#app.hook .studio-note{font-size:23px}
    #app .stamp-mini-canvas{width:32px;height:32px}
    #promo{position:absolute;top:12px;left:30px;right:30px;text-align:center;color:#fff9df;font:bold 26px/1.05 Georgia}
    #promo small{display:block;color:#ffda77;font:800 12px system-ui;letter-spacing:4px;margin-bottom:6px}
    #touch{pointer-events:none;position:absolute;z-index:15;width:31px;height:31px;border-radius:50%;border:3px solid white;box-shadow:0 0 2px 2px #2c2b2a88;background:#fff4;transform:translate(-50%,-50%);display:none}
  `,
  });
  await page.evaluate((hook) => {
    const header = document.createElement('div');
    header.id = 'promo';
    header.innerHTML = '<small>WAXBOOK</small>';
    header.append(hook);
    const touch = document.createElement('div');
    touch.id = 'touch';
    document.body.append(header, touch);
  }, hook);
  await page.evaluate(() => window.startMix());
  const offset = Date.now() - start;
  await page.waitForTimeout(1250);
  for (const step of level.solution) {
    const button = page.locator('.stamp-card').nth(step.toolIndex);
    if ((await button.getAttribute('aria-pressed')) !== 'true') await button.tap();
    for (let r = 0; r < step.rot; r++) await page.locator('#btn-rotate').tap();
    const rect = await page.locator('#game').boundingBox();
    const size = Math.floor(Math.min(448, rect.width - 14, rect.height - 26));
    const pad = Math.round(0.028 * size);
    const cell = (size - 2 * pad - 8) / level.gridSize;
    const offsets = getRotatedOffsets(level.tools[step.toolIndex].shape, step.rot);
    function anchor(axis) {
      const min = Math.min(...offsets.map((o) => o[axis])),
        max = Math.max(...offsets.map((o) => o[axis]));
      return (max - min + 1) % 2 ? Math.floor((min + max) / 2) : min;
    }
    const x = rect.x + (rect.width - size) / 2 + pad + (step.col + anchor('dc') + 0.5) * cell;
    const y = rect.y + (rect.height - size) / 2 + pad + 5 + (step.row + anchor('dr') + 0.5) * cell;
    await page.evaluate(
      ([x, y]) =>
        Object.assign(document.querySelector('#touch').style, {
          display: 'block',
          left: x + 'px',
          top: y + 'px',
        }),
      [x, y]
    );
    await page.waitForTimeout(320);
    await page.touchscreen.tap(x, y);
    await page.waitForTimeout(105);
    await page.evaluate(() => (document.querySelector('#touch').style.display = 'none'));
    await page.waitForTimeout(720);
  }
  await page.locator('#victory-overlay').waitFor({ timeout: 3000 });
  await page.evaluate(() => {
    document.getElementById('promo').innerHTML = '<small>WAXBOOK</small>Can you beat my print?';
  });
  await page.waitForTimeout(1500);
  const audio = join(temp, clip + '.webm');
  await writeFile(audio, Buffer.from(await page.evaluate(() => window.finalMix()), 'base64'));
  await context.close();
  execFileSync('ffmpeg', [
    '-hide_banner',
    '-loglevel',
    'error',
    '-y',
    '-i',
    await video.path(),
    '-i',
    audio,
    '-af',
    'adelay=' + offset + ':all=1,volume=1.5,apad',
    '-shortest',
    '-vf',
    'scale=1080:1920:flags=lanczos',
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-crf',
    '17',
    '-pix_fmt',
    'yuv420p',
    '-c:a',
    'aac',
    '-movflags',
    '+faststart',
    join(output, clip + '.mp4'),
  ]);
  console.log('Captured', clip);
}
try {
  for (const variant of variants) await play(variant);
  for (const [platform, width, height] of [
    ['iphone', 440, 956],
    ['android', 360, 640],
  ]) {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 3, hasTouch: true });
    await page.goto(base);
    await page.screenshot({ path: join(output, platform + '-mix.png') });
    const rect = await page.locator('#game').boundingBox();
    const size = Math.min(rect.width - 14, rect.height - 26, 448);
    await page.touchscreen.tap(rect.x + rect.width / 2 - 4, rect.y + rect.height / 2 + size * 0.18);
    await page.locator('#reward').getByText('Sketchbook').tap();
    await page
      .getByText('My sticker page', { exact: true })
      .evaluate((e) => e.scrollIntoView({ block: 'start' }));
    await page.screenshot({ path: join(output, platform + '-collect.png') });
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
  db.close();
  await rm(temp, { recursive: true, force: true });
}
