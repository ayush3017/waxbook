import {
  buildConstructedPoster,
  clampAnchorToSheet,
  getChromaPosterLevel,
  getFreePressSandbox,
  legacyPoster,
  type ChromaPosterLevel,
  type MirrorMode,
  type SolutionStep,
  type StampShapeId,
  type StampTool,
} from './levels.ts';
import { chapterFor } from './chapters.ts';
import { dailyPage, freeBooks, illustration } from './illustrations.ts';
import { getTodayKey, moveDay } from './calendar.ts';

export const shapes: StampShapeId[] = [
  'block2',
  'bar3',
  'L4',
  'T4',
  'plus',
  'diag3',
  'frame',
  'single',
  'duo2x2',
];
const folds: MirrorMode[] = ['none', 'vertical', 'horizontal'];
export interface DoodleMove extends SolutionStep {
  shape: StampShapeId;
  fold: MirrorMode;
}
export const maxMoves = 64;

// WB1 encodes moves, not a grid supplied by the sender. Each three-digit base-36
// word packs tool, shape, fold, rotation, row and column. No network lookup.
export function encodeDrawing(moves: DoodleMove[]): string {
  if (!moves.length || moves.length > maxMoves) throw Error('Use 1–64 stamps for a challenge.');
  return (
    'WB1-d' +
    moves
      .map((s) => {
        const tool = (s.toolIndex * shapes.length + shapes.indexOf(s.shape)) * 3 + folds.indexOf(s.fold);
        return ((tool * 4 + s.rot) * 25 + s.row * 5 + s.col).toString(36).padStart(3, '0');
      })
      .join('')
  );
}

export function puzzleCode(level: ChromaPosterLevel): string {
  if (level.challenge) return level.challenge;
  if (level.dailyDateKey) return 'WB1-t' + level.dailyDateKey;
  if (level.illustration !== undefined) return 'WB1-i' + level.illustration;
  // Old WB1-p links in the expanded range still describe their seeded puzzle.
  return (chapterFor(level.levelNumber)?.pages ? 'WB1-c' : 'WB1-p') + level.levelNumber;
}

function challengeCode(input: string) {
  return input.match(/WB1-[a-z0-9-]+/)?.[0] ?? '';
}

// On iOS every invite must resolve to a puzzle selected by the game itself.
export function readBuiltInChallenge(input: string, theme: string, today = getTodayKey()): ChromaPosterLevel {
  const code = challengeCode(input);
  const body = code.slice(5);
  const invalid = new Error('Check the Waxbook code and try again.');
  if (code.startsWith('WB1-t') && /^20\d\d-\d\d-\d\d$/.test(body) && moveDay(body, 0) === body) {
    return { ...dailyPage(body, theme), challenge: code, isDaily: body === today };
  }
  if (!/^WB1-[ipc](0|[1-9]\d{0,5})$/.test(code)) throw invalid;
  const id = Number(body);
  if (code.startsWith('WB1-i') && id < freeBooks * 3) {
    return { ...illustration(id, theme), challenge: code };
  }
  if (code.startsWith('WB1-p') && id > 0) {
    const level = chapterFor(id)?.pages ? legacyPoster(id, theme) : getChromaPosterLevel(id, theme);
    return { ...level, challenge: code };
  }
  if (code.startsWith('WB1-c') && chapterFor(id)?.pages) {
    return { ...getChromaPosterLevel(id, theme), challenge: code };
  }
  throw invalid;
}

export function readChallenge(input: string, theme: string, today = getTodayKey()): ChromaPosterLevel {
  const code = challengeCode(input);
  if (!code.startsWith('WB1-d')) return readBuiltInChallenge(code, theme, today);
  const body = code.slice(5);
  const invalid = new Error('Check the Waxbook code and try again.');
  if (body.length > maxMoves * 3 || body.length % 3 || !/^[a-z0-9]+$/.test(body)) throw invalid;
  const original = getFreePressSandbox(theme);
  const tools: StampTool[] = [];
  const solution: SolutionStep[] = [];
  for (let pos = 0; pos < body.length; pos += 3) {
    const n = parseInt(body.slice(pos, pos + 3), 36);
    const col = n % 5,
      row = Math.floor(n / 5) % 5;
    const rot = (Math.floor(n / 25) % 4) as SolutionStep['rot'];
    const key = Math.floor(n / 100);
    const fold = folds[key % 3];
    const shape = shapes[Math.floor(key / 3) % shapes.length];
    const source = original.tools[Math.floor(key / (3 * shapes.length))];
    const anchor = clampAnchorToSheet(shape, col, row, rot, 5);
    if (!source || anchor.col !== col || anchor.row !== row || (shape === 'duo2x2' && !source.secondaryInk))
      throw invalid;
    const name = String(key);
    let toolIndex = tools.findIndex((t) => t.id === name);
    if (toolIndex < 0) {
      toolIndex = tools.length;
      tools.push({
        ...source,
        shape,
        fold,
        id: name,
        label: source.label + (fold === 'none' ? '' : fold === 'vertical' ? ' ∥' : ' ═'),
      });
    }
    solution.push({ toolIndex, col, row, rot });
  }
  const level = buildConstructedPoster({
    levelNumber: 0,
    title: 'Friend challenge',
    hintText: 'Match their doodle. Tap the goal to peek.',
    gridSize: 5,
    tools,
    solution,
    palette: original.palette,
  });
  if (!level.target.some(Boolean)) throw Error('Stamp some color before sharing.');
  return { ...level, challenge: code };
}
