import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chapters, chapterFor, PAGES_PER_CHAPTER, TOTAL_HANDCRAFTED_POSTERS } from '../src/game/chapters.ts';
import { getChromaPosterLevel, applyStampToSheet, clampAnchorToSheet } from '../src/game/levels.ts';
import { puzzleCode, readChallenge } from '../src/game/challenge.ts';
import { chapterProgress, migrate, recordWin } from '../src/game/storage.ts';

test('20 chapters have 200 distinct puzzles, 20 unique badges and stable invites', () => {
  assert.equal(PAGES_PER_CHAPTER, 10);
  assert.equal(TOTAL_HANDCRAFTED_POSTERS, 200);
  assert.equal(new Set(chapters.map((c) => c.name)).size, 20);
  assert.equal(new Set(chapters.map((c) => c.badge)).size, 20);
  chapters.forEach(({ badge, pages }, index) => {
    assert.match(badge, /^[0-7]{25}$/);
    if (index >= 3) assert.equal(pages.length, PAGES_PER_CHAPTER);
  });
  const titles = new Set();
  const targets = new Set();
  for (let i = 1; i <= TOTAL_HANDCRAFTED_POSTERS; i++) {
    const level = getChromaPosterLevel(i);
    assert.equal(level.levelNumber, i);
    assert.ok(level.hintText.length);
    titles.add(level.title);
    targets.add(level.target.join(''));
    const challenge = readChallenge(puzzleCode(level), 'auto');
    assert.deepEqual(challenge.target, level.target);
    assert.deepEqual(challenge.solution, level.solution);
  }
  assert.equal(titles.size, 200);
  assert.equal(targets.size, 200);
  for (const chapter of chapters) assert.ok(!targets.has(chapter.badge), chapter.name);
  assert.equal(chapterFor(201), undefined);
  assert.equal(getChromaPosterLevel(201).target.join(''), '0244422604124441000010000');
  assert.throws(() => readChallenge('WB1-c201', 'auto'));
  assert.throws(() => readChallenge('WB1-c30', 'auto'));
});

test('Every new solution fits the board, mixes colors and needs every authored move', () => {
  for (let i = 31; i <= 200; i++) {
    const level = getChromaPosterLevel(i);
    const { tools, solution, gridSize, fixedMask, mirror, target } = level;
    const label = i + ' ' + level.title;
    assert.ok(
      target.some((c) => [3, 5, 6, 7].includes(c)),
      label
    );
    assert.ok(level.maxPresses <= 8 && tools.length <= 6, label);
    for (const step of solution) {
      const { col, row, rot, toolIndex } = step;
      assert.deepEqual(
        clampAnchorToSheet(tools[toolIndex].shape, col, row, rot, gridSize),
        { col, row },
        label
      );
    }
    // Try every proper subsequence, including paired tape and eraser omissions.
    for (let skip = 1; skip < 1 << solution.length; skip++) {
      let grid = Array(gridSize ** 2).fill(0);
      let tape = grid.slice();
      solution.forEach(({ toolIndex, col, row, rot }, index) => {
        if (skip & (1 << index)) return;
        const next = applyStampToSheet(
          grid,
          tape,
          fixedMask,
          gridSize,
          tools[toolIndex],
          col,
          row,
          rot,
          mirror
        );
        grid = next.nextGrid;
        tape = next.nextTape;
      });
      assert.notDeepEqual(grid, target, label + ' can omit moves ' + skip.toString(2));
    }
  }
});

test('Older campaign progress, collected art and seeded links survive the new chapters', () => {
  const day = '2027-03-08';
  const old = readChallenge('WB1-p31', 'auto');
  const oldArt = old.target.join('');
  assert.equal(oldArt, '0120212000000420');
  const current = getChromaPosterLevel(31);
  assert.notDeepEqual(old.target, current.target);
  const save = migrate(
    { currentLevel: 31, highestUnlocked: 32, records: { 31: { stars: 3, bestPresses: 2 } } },
    day
  );
  assert.equal(save.records[31].legacyArt, oldArt);
  assert.equal(save.currentLevel, 31);
  assert.equal(chapterProgress(save, 3), 1);
  recordWin(save, current, 5, 2, day);
  assert.equal(save.records[31].stars, 3);
  assert.equal(save.records[31].bestPresses, 5);
  assert.ok(save.guestArt.includes(oldArt));
  assert.equal(migrate(save, day).records[31].legacyArt, undefined);
  recordWin(save, readChallenge('WB1-c200', 'auto'), 7, 3, day);
  assert.equal(save.highestUnlocked, 32);
  assert.equal(chapterProgress(save, 19), 0);
});
