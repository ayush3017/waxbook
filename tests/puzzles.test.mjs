import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyStampToSheet,
  computeMatchPercent,
  getChromaPosterLevel,
  getPressRushPoster,
  clampAnchorToSheet,
} from '../src/game/levels.ts';
import { illustration, prints, dailyPage } from '../src/game/illustrations.ts';
import { encodeDrawing, readBuiltInChallenge, readChallenge, puzzleCode } from '../src/game/challenge.ts';
import { migrate, recordWin, covers, available } from '../src/game/storage.ts';
import { moveDay, nativeRushStart, streakOf, weekOf } from '../src/game/calendar.ts';

test('Native Rush resets on Sunday at 07:00 UTC in winter and summer', () => {
  for (const iso of ['2027-01-03T07:00:00Z', '2027-07-04T07:00:00Z']) {
    const start = Date.parse(iso);
    const week = 7 * 86400000;
    assert.equal(nativeRushStart(start - 1), start - week);
    assert.equal(nativeRushStart(start), start);
    assert.equal(nativeRushStart(start + week - 1), start);
    assert.equal(nativeRushStart(start + week), start + week);
  }
});

function replay(level) {
  const { gridSize: n, target, tools, solution, fixedMask, mirror } = level;
  let grid = Array(n * n).fill(0),
    tape = grid.slice();
  assert.equal(computeMatchPercent(grid, target, fixedMask), 0, level.title);
  for (const s of solution) {
    const tool = tools[s.toolIndex];
    const { col, row } = clampAnchorToSheet(tool.shape, s.col, s.row, s.rot, n);
    const next = applyStampToSheet(grid, tape, fixedMask, n, tool, col, row, s.rot, mirror);
    grid = next.nextGrid;
    tape = next.nextTape;
  }
  assert.deepEqual(grid, target, level.title);
  assert.equal(computeMatchPercent(grid, target, fixedMask), 100);
  assert.ok(solution.length <= level.maxPresses);
}
test('Authored pages, procedural chapters, art, mixed dailies and weekly Rush are reachable', () => {
  for (let i = 1; i <= 250; i++) replay(getChromaPosterLevel(i));
  for (let i = 0; i < prints.length; i++) {
    const level = illustration(i, 'auto');
    replay(level);
    assert.equal(level.target.join(''), prints[i][1].replaceAll(' ', ''));
  }
  const targets = new Set();
  let longest = 0,
    mode,
    run = 0;
  for (let i = 0; i < 365; i++) {
    const day = moveDay('2027-01-01', i);
    const level = dailyPage(day, 'auto');
    targets.add(level.target.join(''));
    replay(level);
    assert.deepEqual(readChallenge(puzzleCode(level), 'auto', day).target, level.target);
    run = level.mirror === mode ? run + 1 : 1;
    mode = level.mirror;
    longest = Math.max(longest, run);
    replay(getPressRushPoster(i, 'auto', 100));
  }
  assert.equal(targets.size, 365);
  assert.ok(longest < 30);
});
test('Match rewards partial layers and penalizes stray ink', () => {
  assert.equal(computeMatchPercent([1, 0], [5, 0], [0, 0]), 50);
  assert.ok(computeMatchPercent([5, 1], [5, 0], [0, 0]) < 100);
});
test('Built-in invites allow game puzzles only and keep premium pictures locked', () => {
  for (const code of ['WB1-p1', 'WB1-p31', 'WB1-c31', 'WB1-c200', 'WB1-p201', 'WB1-i0', 'WB1-t2027-01-01']) {
    const level = readBuiltInChallenge('Try this! https://example.com/#' + code, 'auto');
    assert.equal(puzzleCode(level), code);
    replay(level);
  }
  for (const code of ['WB1-d000', 'WB1-i18', 'WB1-i', 'WB1-p1e2', 'WB1-c0', 'WB1-t2027-02-29']) {
    assert.throws(() => readBuiltInChallenge(code, 'auto'));
  }
});
test('Doodle invitation preserves folds, shape changes and erasing', () => {
  const moves = [
    { toolIndex: 0, col: 0, row: 0, rot: 0, shape: 'block2', fold: 'vertical' },
    { toolIndex: 0, col: 2, row: 1, rot: 1, shape: 'bar3', fold: 'none' },
    { toolIndex: 4, col: 0, row: 0, rot: 0, shape: 'single', fold: 'horizontal' },
    { toolIndex: 3, col: 1, row: 3, rot: 0, shape: 'duo2x2', fold: 'none' },
  ];
  const level = readChallenge(encodeDrawing(moves), 'auto');
  replay(level);
  assert.equal(level.tools.length, 4);
  assert.deepEqual(level.target.slice(0, 5), [0, 1, 1, 1, 1]);
  for (const code of [
    'WB1-dzzz',
    'WB1-d00',
    'WB1-d000-',
    'WB1-t2026-02-31',
    'WB1-i18',
    'WB1-p0',
    'WB1-d' + '000'.repeat(65),
  ])
    assert.throws(() => readChallenge(code, 'auto'));
  assert.throws(() => encodeDrawing([]));
});
test('Old saves, local calendar gaps, Monday rollover, distinct rewards and friend progression', () => {
  const day = '2027-03-08';
  const s = migrate(
    {
      currentLevel: 4,
      highestUnlocked: 6,
      streak: 999,
      records: { 5: { stars: 3, bestPresses: 3 } },
      dailyCompletedDates: ['2027-03-07'],
    },
    day
  );
  assert.equal(s.currentLevel, 4);
  assert.equal(s.streak, 1);
  assert.ok(available(s, 3));
  assert.equal(weekOf(day), day);
  assert.equal(streakOf(['2027-03-11', '2027-03-12', '2027-03-14'], '2027-03-15'), 1);
  const win = (d) => recordWin(s, dailyPage(d, 'auto'), 3, 3, d);
  win(day);
  win(day);
  assert.equal(s.streak, 2);
  assert.equal(s.dailyCompletedDates.length, 2);
  win(moveDay(day, 2));
  assert.equal(s.streak, 1);
  assert.equal(covers(s).length, 1);
  win(moveDay(day, 4));
  assert.ok(covers(s).some((c) => c.id === 'meadow'));
  for (let i = 5; i <= 7; i++) win(moveDay(day, i));
  assert.ok(covers(s).some((c) => c.id === '2027-03'));
  recordWin(s, readChallenge('WB1-p70', 'auto'), 3, 3, day);
  assert.equal(s.highestUnlocked, 6);
});
