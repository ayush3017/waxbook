import { chapterFor, PAGES_PER_CHAPTER } from './chapters.ts';
export { TOTAL_HANDCRAFTED_POSTERS } from './chapters.ts';
import { getRisoPaletteForLevel, type RisoPalette } from './palettes.ts';

// Subtractive CMY overprint ink bitmasks
export const INK_EMPTY = 0;
export const INK_C = 1; // Cyan
export const INK_M = 2; // Magenta
export const INK_Y = 4; // Yellow
export const INK_BLEACH = -1; // Solvent eraser (lifts cell back to paper 0)
export const INK_TAPE = -2; // Peelable masking tape (blocks next ink press)

export type InkChannel = 1 | 2 | 4 | -1 | -2;

export type StampShapeId =
  | 'block2'
  | 'bar3'
  | 'bar4'
  | 'half2x4'
  | 'L3'
  | 'L4'
  | 'T4'
  | 'plus'
  | 'diag3'
  | 'frame'
  | 'duo2x2'
  | 'duoBar'
  | 'single'
  | 'arch'
  | 'peak'
  | 'step'
  | 'cross'
  | 'gem'
  | 'wave'
  | 'seed'
  | `cut:${string}`;

export type MirrorMode = 'none' | 'vertical' | 'horizontal';

export interface StampCellOffset {
  dc: number;
  dr: number;
  /** 0 = primary ink, 1 = secondary ink (for split duo-ink rubber plates) */
  slot?: 0 | 1;
}

export interface StampTool {
  id: string;
  shape: StampShapeId;
  ink: InkChannel;
  secondaryInk?: 1 | 2 | 4;
  label: string;
  /** Optional finite uses (undefined = unlimited within press budget) */
  uses?: number;
  fold?: MirrorMode; // A shared Doodle can change folds between stamps.
}

export interface SolutionStep {
  toolIndex: number;
  col: number;
  row: number;
  rot: 0 | 1 | 2 | 3;
}

export interface ChromaPosterLevel {
  levelNumber: number;
  title: string;
  hintText: string;
  gridSize: 4 | 5;
  parPresses: number;
  maxPresses: number;
  mirror: MirrorMode;
  /** Fixed paper stencil masks (1 = masked cutout that resists ink!) */
  fixedMask: number[];
  /** Target CMY overprint grid (length = gridSize * gridSize, values 0..7) */
  target: number[];
  /** Curated risograph stamp plates in the studio tray */
  tools: StampTool[];
  /** Exact verified par solution steps (powers live hints & guarantees 100% solvability!) */
  solution: SolutionStep[];
  palette: RisoPalette;
  isDaily?: boolean;
  dailyDateKey?: string;
  isRush?: boolean;
  isSandbox?: boolean;
  illustration?: number;
  challenge?: string;
  intro?: boolean;
}

const BASE_SHAPES: Record<Exclude<StampShapeId, `cut:${string}`>, StampCellOffset[]> = {
  single: [{ dc: 0, dr: 0 }],
  arch: [
    { dc: -1, dr: 2 },
    { dc: -1, dr: 1 },
    { dc: -1, dr: 0 },
    { dc: 0, dr: 0 },
    { dc: 1, dr: 0 },
    { dc: 1, dr: 1 },
    { dc: 1, dr: 2 },
  ],
  peak: [
    { dc: -1, dr: 1 },
    { dc: 0, dr: 0 },
    { dc: 1, dr: 1 },
  ],
  step: [
    { dc: -1, dr: 1 },
    { dc: 0, dr: 1 },
    { dc: 0, dr: 0 },
    { dc: 1, dr: 0 },
    { dc: 1, dr: -1 },
  ],
  cross: [
    { dc: -1, dr: -1 },
    { dc: 1, dr: -1 },
    { dc: 0, dr: 0 },
    { dc: -1, dr: 1 },
    { dc: 1, dr: 1 },
  ],
  gem: [
    { dc: 0, dr: -1 },
    { dc: 1, dr: 0 },
    { dc: 0, dr: 1 },
    { dc: -1, dr: 0 },
  ],
  wave: [
    { dc: -2, dr: 0 },
    { dc: -1, dr: -1 },
    { dc: 0, dr: 0 },
    { dc: 1, dr: -1 },
    { dc: 2, dr: 0 },
  ],
  seed: [
    { dc: 0, dr: 0 },
    { dc: 1, dr: 1 },
  ],
  block2: [
    { dc: 0, dr: 0 },
    { dc: 1, dr: 0 },
    { dc: 0, dr: 1 },
    { dc: 1, dr: 1 },
  ],
  bar3: [
    { dc: -1, dr: 0 },
    { dc: 0, dr: 0 },
    { dc: 1, dr: 0 },
  ],
  bar4: [
    { dc: -1, dr: 0 },
    { dc: 0, dr: 0 },
    { dc: 1, dr: 0 },
    { dc: 2, dr: 0 },
  ],
  half2x4: [
    { dc: -1, dr: 0 },
    { dc: 0, dr: 0 },
    { dc: 1, dr: 0 },
    { dc: 2, dr: 0 },
    { dc: -1, dr: 1 },
    { dc: 0, dr: 1 },
    { dc: 1, dr: 1 },
    { dc: 2, dr: 1 },
  ],
  L3: [
    { dc: 0, dr: -1 },
    { dc: 0, dr: 0 },
    { dc: 1, dr: 0 },
  ],
  L4: [
    { dc: 0, dr: -1 },
    { dc: 0, dr: 0 },
    { dc: 0, dr: 1 },
    { dc: 1, dr: 1 },
  ],
  T4: [
    { dc: -1, dr: 0 },
    { dc: 0, dr: 0 },
    { dc: 1, dr: 0 },
    { dc: 0, dr: 1 },
  ],
  plus: [
    { dc: 0, dr: -1 },
    { dc: -1, dr: 0 },
    { dc: 0, dr: 0 },
    { dc: 1, dr: 0 },
    { dc: 0, dr: 1 },
  ],
  diag3: [
    { dc: -1, dr: -1 },
    { dc: 0, dr: 0 },
    { dc: 1, dr: 1 },
  ],
  frame: [
    { dc: -1, dr: -1 },
    { dc: 0, dr: -1 },
    { dc: 1, dr: -1 },
    { dc: -1, dr: 0 },
    { dc: 1, dr: 0 },
    { dc: -1, dr: 1 },
    { dc: 0, dr: 1 },
    { dc: 1, dr: 1 },
  ],
  duo2x2: [
    { dc: 0, dr: 0, slot: 0 },
    { dc: 1, dr: 0, slot: 0 },
    { dc: 0, dr: 1, slot: 1 },
    { dc: 1, dr: 1, slot: 1 },
  ],
  duoBar: [
    { dc: -1, dr: 0, slot: 0 },
    { dc: 0, dr: 0, slot: 0 },
    { dc: 1, dr: 0, slot: 1 },
    { dc: 2, dr: 0, slot: 1 },
  ],
};

export function getRotatedOffsets(shape: StampShapeId, rot: 0 | 1 | 2 | 3): StampCellOffset[] {
  const base: StampCellOffset[] = shape.startsWith('cut:')
    ? [...shape.slice(4)].map((ch) => ({ dc: parseInt(ch, 36) % 5, dr: Math.floor(parseInt(ch, 36) / 5) }))
    : BASE_SHAPES[shape as keyof typeof BASE_SHAPES];
  return base.map(({ dc, dr, slot }) => {
    let c = dc;
    let r = dr;
    for (let k = 0; k < rot; k++) {
      const nc = -r;
      const nr = c;
      c = nc;
      r = nr;
    }
    return { dc: c, dr: r, slot };
  });
}

/**
 * Clamps a stamp's anchor (col, row) so the entire wooden stamp block stays cleanly
 * inside the [0, gridSize - 1] cotton sheet — never clipping half a stamp off the edge!
 */
export function clampAnchorToSheet(
  shape: StampShapeId,
  anchorCol: number,
  anchorRow: number,
  rot: 0 | 1 | 2 | 3,
  gridSize: number
): { col: number; row: number } {
  const offsets = getRotatedOffsets(shape, rot);
  let minDc = Infinity;
  let maxDc = -Infinity;
  let minDr = Infinity;
  let maxDr = -Infinity;
  for (const o of offsets) {
    if (o.dc < minDc) minDc = o.dc;
    if (o.dc > maxDc) maxDc = o.dc;
    if (o.dr < minDr) minDr = o.dr;
    if (o.dr > maxDr) maxDr = o.dr;
  }
  const minCol = Math.max(0, -minDc);
  const maxCol = Math.min(gridSize - 1, gridSize - 1 - maxDc);
  const minRow = Math.max(0, -minDr);
  const maxRow = Math.min(gridSize - 1, gridSize - 1 - maxDr);
  const col = minCol <= maxCol ? Math.max(minCol, Math.min(maxCol, anchorCol)) : anchorCol;
  const row = minRow <= maxRow ? Math.max(minRow, Math.min(maxRow, anchorRow)) : anchorRow;
  return { col, row };
}

export interface StampedCellEffect {
  col: number;
  row: number;
  ink: InkChannel;
}

export function getStampFootprint(
  tool: StampTool,
  anchorCol: number,
  anchorRow: number,
  rot: 0 | 1 | 2 | 3,
  gridSize: number,
  mirror: MirrorMode
): StampedCellEffect[] {
  const offsets = getRotatedOffsets(tool.shape, rot);
  mirror = tool.fold ?? mirror;
  const raw: StampedCellEffect[] = [];

  for (const off of offsets) {
    const col = anchorCol + off.dc;
    const row = anchorRow + off.dr;
    const ink: InkChannel = off.slot === 1 && tool.secondaryInk !== undefined ? tool.secondaryInk : tool.ink;
    if (col >= 0 && col < gridSize && row >= 0 && row < gridSize) {
      raw.push({ col, row, ink });
    }
    if (mirror === 'vertical') {
      const mCol = gridSize - 1 - col;
      if (mCol >= 0 && mCol < gridSize && row >= 0 && row < gridSize) {
        raw.push({ col: mCol, row, ink });
      }
    } else if (mirror === 'horizontal') {
      const mRow = gridSize - 1 - row;
      if (col >= 0 && col < gridSize && mRow >= 0 && mRow < gridSize) {
        raw.push({ col, row: mRow, ink });
      }
    }
  }
  return raw;
}

/**
 * Applies one Risograph press cleanly onto (grid, tapeMask) and returns new arrays!
 * - Fixed stencils always block ink.
 * - Peelable tape blocks ink during an ink press, and automatically peels off after an ink press finishes!
 * - Bleach lifts ink back to raw paper (0) on non-masked cells.
 */
export function applyStampToSheet(
  grid: number[],
  tapeMask: number[],
  fixedMask: number[],
  gridSize: number,
  tool: StampTool,
  anchorCol: number,
  anchorRow: number,
  rot: 0 | 1 | 2 | 3,
  mirror: MirrorMode
): { nextGrid: number[]; nextTape: number[]; touchedCells: number[]; peeledTape: boolean } {
  const nextGrid = grid.slice();
  const nextTape = tapeMask.slice();
  const footprint = getStampFootprint(tool, anchorCol, anchorRow, rot, gridSize, mirror);
  const touchedSet = new Set<number>();
  let peeledTape = false;

  if (tool.ink === INK_TAPE) {
    for (const f of footprint) {
      const idx = f.row * gridSize + f.col;
      if (fixedMask[idx]) continue;
      nextTape[idx] = 1;
      touchedSet.add(idx);
    }
    return { nextGrid, nextTape, touchedCells: Array.from(touchedSet), peeledTape: false };
  }

  for (const f of footprint) {
    const idx = f.row * gridSize + f.col;
    if (fixedMask[idx] || nextTape[idx]) continue;
    if (f.ink === INK_BLEACH) {
      nextGrid[idx] = INK_EMPTY;
    } else if (f.ink > 0) {
      nextGrid[idx] = nextGrid[idx] | f.ink;
    }
    touchedSet.add(idx);
  }

  // After a real ink/bleach press, peel off any temporary masking tape so the cutout shines!
  if (nextTape.some((v) => v === 1)) {
    for (let i = 0; i < nextTape.length; i++) nextTape[i] = 0;
    peeledTape = true;
  }

  return { nextGrid, nextTape, touchedCells: Array.from(touchedSet), peeledTape };
}

export function gridsMatch(a: number[], b: number[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

export function computeMatchPercent(current: number[], target: number[], fixedMask: number[]): number {
  // Credit each correct layer, including a partially mixed cell. Stray ink
  // increases the denominator so a dirty page can never show 100%.
  let filled = 0;
  let total = 0;
  for (let i = 0; i < target.length; i++) {
    if (fixedMask[i]) continue;
    for (const ink of [INK_C, INK_M, INK_Y]) {
      if ((current[i] | target[i]) & ink) total++;
      if (current[i] & target[i] & ink) filled++;
    }
  }
  return total === filled ? 100 : Math.min(99, Math.round((filled / total) * 100));
}

export function computeStars(presses: number, parPresses: number): number {
  if (presses <= parPresses) return 3;
  if (presses <= parPresses + 1) return 2;
  return 1;
}

function makeMask(size: number, coords: Array<[number, number]>): number[] {
  const mask = new Array<number>(size * size).fill(0);
  for (const [c, r] of coords) {
    if (c >= 0 && c < size && r >= 0 && r < size) {
      mask[r * size + c] = 1;
    }
  }
  return mask;
}

export function buildConstructedPoster(cfg: {
  levelNumber: number;
  title: string;
  hintText: string;
  gridSize: 4 | 5;
  mirror?: MirrorMode;
  fixedCoords?: Array<[number, number]>;
  tools: StampTool[];
  solution: SolutionStep[];
  extraBudget?: number;
  palette: RisoPalette;
  isDaily?: boolean;
  dailyDateKey?: string;
  isRush?: boolean;
}): ChromaPosterLevel {
  const mirror = cfg.mirror ?? 'none';
  const fixedMask = makeMask(cfg.gridSize, cfg.fixedCoords ?? []);
  let grid = new Array<number>(cfg.gridSize * cfg.gridSize).fill(0);
  let tape = new Array<number>(cfg.gridSize * cfg.gridSize).fill(0);

  for (const step of cfg.solution) {
    const tool = cfg.tools[step.toolIndex];
    const res = applyStampToSheet(
      grid,
      tape,
      fixedMask,
      cfg.gridSize,
      tool,
      step.col,
      step.row,
      step.rot,
      mirror
    );
    grid = res.nextGrid;
    tape = res.nextTape;
  }

  return {
    levelNumber: cfg.levelNumber,
    title: cfg.title,
    hintText: cfg.hintText,
    gridSize: cfg.gridSize,
    parPresses: cfg.solution.length,
    maxPresses: cfg.solution.length + (cfg.extraBudget ?? 2),
    mirror,
    fixedMask,
    target: grid,
    tools: cfg.tools,
    solution: cfg.solution,
    palette: cfg.palette,
    isDaily: cfg.isDaily,
    dailyDateKey: cfg.dailyDateKey,
    isRush: cfg.isRush,
  };
}

function t(
  id: string,
  shape: StampShapeId,
  ink: InkChannel,
  label: string,
  secondaryInk?: 1 | 2 | 4
): StampTool {
  return { id, shape, ink, label, secondaryInk };
}

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function getChromaPosterLevel(levelNumber: number, preferredThemeId = 'auto'): ChromaPosterLevel {
  const palette = getRisoPaletteForLevel(levelNumber, preferredThemeId);

  switch (levelNumber) {
    // =========================================================
    // CHAPTER 01 · CMY BASICS (01–10)
    // =========================================================
    case 1:
      return buildConstructedPoster({
        levelNumber: 1,
        title: 'First Overprint',
        hintText: 'Press Cyan & Yellow overlapping — Cyan + Yellow = Crayon Green!',
        gridSize: 4,
        palette,
        tools: [t('c2', 'block2', INK_C, 'CYAN 2×2'), t('y2', 'block2', INK_Y, 'YELLOW 2×2')],
        solution: [
          { toolIndex: 0, col: 0, row: 1, rot: 0 },
          { toolIndex: 1, col: 1, row: 1, rot: 0 },
        ],
      });

    case 2:
      return buildConstructedPoster({
        levelNumber: 2,
        title: 'Sunset Cross',
        hintText: 'Tap ↻ ROTATE to turn the Yellow bar vertical & mix Electric Orange!',
        gridSize: 4,
        palette,
        tools: [t('m3', 'bar3', INK_M, 'PINK BAR'), t('y3', 'bar3', INK_Y, 'YELLOW BAR')],
        solution: [
          { toolIndex: 0, col: 1, row: 1, rot: 0 },
          { toolIndex: 1, col: 1, row: 1, rot: 1 },
        ],
      });

    case 3:
      return buildConstructedPoster({
        levelNumber: 3,
        title: 'Indigo Corner',
        hintText: 'Layer pink over the blue L to make violet. No turn needed.',
        gridSize: 4,
        palette,
        tools: [t('cL', 'L3', INK_C, 'CYAN L'), t('m2', 'block2', INK_M, 'PINK 2×2')],
        solution: [
          { toolIndex: 0, col: 1, row: 2, rot: 0 },
          { toolIndex: 1, col: 1, row: 1, rot: 0 },
        ],
      });

    case 4:
      return buildConstructedPoster({
        levelNumber: 4,
        title: 'Tri-Ink Spectrum',
        hintText: 'Stack Cyan + Pink + Yellow in the center to press Rich Charcoal!',
        gridSize: 4,
        palette,
        tools: [
          t('c2', 'block2', INK_C, 'CYAN 2×2'),
          t('m2', 'block2', INK_M, 'PINK 2×2'),
          t('y2', 'block2', INK_Y, 'YELLOW 2×2'),
        ],
        solution: [
          { toolIndex: 0, col: 0, row: 0, rot: 0 },
          { toolIndex: 1, col: 1, row: 1, rot: 0 },
          { toolIndex: 2, col: 1, row: 0, rot: 0 },
        ],
      });

    case 5:
      return buildConstructedPoster({
        levelNumber: 5,
        title: 'Bauhaus Slash',
        hintText: 'Cross a Diagonal Slash over a rotated Cyan Bar!',
        gridSize: 4,
        palette,
        tools: [
          t('c4', 'bar4', INK_C, 'CYAN 4'),
          t('yD', 'diag3', INK_Y, 'YELLOW /'),
          t('m3', 'bar3', INK_M, 'PINK 3'),
        ],
        solution: [
          { toolIndex: 0, col: 1, row: 1, rot: 0 },
          { toolIndex: 1, col: 2, row: 2, rot: 1 },
          { toolIndex: 2, col: 1, row: 2, rot: 1 },
        ],
      });

    case 6:
      return buildConstructedPoster({
        levelNumber: 6,
        title: 'Swiss Window',
        hintText: 'Stamp a hollow Yellow Frame over a Pink Cross!',
        gridSize: 4,
        palette,
        tools: [
          t('mP', 'plus', INK_M, 'PINK +'),
          t('yF', 'frame', INK_Y, 'YELLOW □'),
          t('c2', 'block2', INK_C, 'CYAN 2×2'),
        ],
        solution: [
          { toolIndex: 0, col: 1, row: 1, rot: 0 },
          { toolIndex: 1, col: 2, row: 2, rot: 0 },
          { toolIndex: 2, col: 1, row: 1, rot: 0 },
        ],
      });

    case 7:
      return buildConstructedPoster({
        levelNumber: 7,
        title: 'T-Square Rhythm',
        hintText: 'Rotate two T-Plates nose-to-nose so their centers mix Indigo & Green!',
        gridSize: 4,
        palette,
        tools: [
          t('cT', 'T4', INK_C, 'CYAN T'),
          t('mT', 'T4', INK_M, 'PINK T'),
          t('y3', 'bar3', INK_Y, 'YELLOW 3'),
        ],
        solution: [
          { toolIndex: 0, col: 1, row: 1, rot: 0 },
          { toolIndex: 1, col: 2, row: 2, rot: 2 },
          { toolIndex: 2, col: 2, row: 1, rot: 1 },
        ],
      });

    case 8:
      return buildConstructedPoster({
        levelNumber: 8,
        title: 'Half-Sheet Flood',
        hintText: 'Flood half the sheet in Yellow, then layer Cyan & Pink bars!',
        gridSize: 4,
        palette,
        tools: [
          t('yH', 'half2x4', INK_Y, 'YELLOW ½'),
          t('c4', 'bar4', INK_C, 'CYAN 4'),
          t('mL', 'L4', INK_M, 'PINK L'),
        ],
        solution: [
          { toolIndex: 0, col: 1, row: 0, rot: 0 },
          { toolIndex: 1, col: 1, row: 1, rot: 1 },
          { toolIndex: 2, col: 2, row: 2, rot: 2 },
        ],
      });

    case 9:
      return buildConstructedPoster({
        levelNumber: 9,
        title: 'Diagonal Lattice',
        hintText: 'Crisscross two rotated Diagonal Slashes inside a Pink Frame!',
        gridSize: 4,
        palette,
        tools: [
          t('cD', 'diag3', INK_C, 'CYAN /'),
          t('yD', 'diag3', INK_Y, 'YELLOW /'),
          t('mF', 'frame', INK_M, 'PINK □'),
        ],
        solution: [
          { toolIndex: 0, col: 1, row: 1, rot: 0 },
          { toolIndex: 1, col: 2, row: 2, rot: 1 },
          { toolIndex: 2, col: 2, row: 1, rot: 0 },
        ],
      });

    case 10:
      return buildConstructedPoster({
        levelNumber: 10,
        title: 'Gallery Quartet',
        hintText: 'Chapter 1 Finale: 4 overlapping plates on a 5×5 exhibition poster!',
        gridSize: 5,
        palette,
        tools: [
          t('cF', 'frame', INK_C, 'CYAN □'),
          t('mP', 'plus', INK_M, 'PINK +'),
          t('yH', 'half2x4', INK_Y, 'YELLOW ½'),
          t('c3', 'bar3', INK_C, 'CYAN 3'),
        ],
        solution: [
          { toolIndex: 2, col: 1, row: 1, rot: 0 },
          { toolIndex: 0, col: 2, row: 2, rot: 0 },
          { toolIndex: 1, col: 2, row: 2, rot: 0 },
          { toolIndex: 3, col: 2, row: 4, rot: 0 },
        ],
      });

    // =========================================================
    // CHAPTER 02 · STENCIL STUDIO (11–20) — Masks, Tape & Duo Plates!
    // =========================================================
    case 11:
      return buildConstructedPoster({
        levelNumber: 11,
        title: 'Kraft Stencil Cut',
        hintText: 'NEW: Hatched Kraft Stencils block ink — stamp right across them for crisp cutouts!',
        gridSize: 4,
        fixedCoords: [
          [1, 1],
          [2, 2],
        ],
        palette,
        tools: [
          t('cH', 'half2x4', INK_C, 'CYAN ½'),
          t('yH', 'half2x4', INK_Y, 'YELLOW ½'),
          t('m3', 'bar3', INK_M, 'PINK 3'),
        ],
        solution: [
          { toolIndex: 0, col: 1, row: 1, rot: 0 },
          { toolIndex: 1, col: 1, row: 1, rot: 1 },
          { toolIndex: 2, col: 1, row: 2, rot: 0 },
        ],
      });

    case 12:
      return buildConstructedPoster({
        levelNumber: 12,
        title: 'Split Duo Block',
        hintText: 'NEW: Duo Rubber Plates print TWO colors in 1 slam! Rotate to align Cyan & Pink.',
        gridSize: 4,
        palette,
        tools: [t('duoCM', 'duo2x2', INK_C, 'C|M 2×2', INK_M), t('y2', 'block2', INK_Y, 'YELLOW 2×2')],
        solution: [
          { toolIndex: 0, col: 1, row: 1, rot: 1 },
          { toolIndex: 1, col: 1, row: 1, rot: 0 },
        ],
      });

    case 13:
      return buildConstructedPoster({
        levelNumber: 13,
        title: 'Peelable Tape Trick',
        hintText: 'NEW: Lay Kraft TAPE first to shield cells, press Ink, and watch it peel clean!',
        gridSize: 4,
        palette,
        tools: [
          t('tp', 'block2', INK_TAPE, 'TAPE 2×2'),
          t('mH', 'half2x4', INK_M, 'PINK ½'),
          t('c3', 'bar3', INK_C, 'CYAN 3'),
        ],
        solution: [
          { toolIndex: 0, col: 1, row: 1, rot: 0 },
          { toolIndex: 1, col: 1, row: 1, rot: 0 },
          { toolIndex: 2, col: 1, row: 1, rot: 0 },
        ],
      });

    case 14:
      return buildConstructedPoster({
        levelNumber: 14,
        title: 'Bicolor Ribbon',
        hintText: 'Cross two Duo Bars (C|Y & M|Y) into a 4-color Risograph weave!',
        gridSize: 4,
        palette,
        tools: [t('dCY', 'duoBar', INK_C, 'C|Y BAR', INK_Y), t('dMY', 'duoBar', INK_M, 'M|Y BAR', INK_Y)],
        solution: [
          { toolIndex: 0, col: 1, row: 1, rot: 0 },
          { toolIndex: 1, col: 2, row: 1, rot: 1 },
        ],
      });

    case 15:
      return buildConstructedPoster({
        levelNumber: 15,
        title: 'Stencil Crossroad',
        hintText: 'Corner Stencils keep crisp white margins while 3 plates collide in the core!',
        gridSize: 4,
        fixedCoords: [
          [0, 0],
          [3, 0],
          [0, 3],
          [3, 3],
        ],
        palette,
        tools: [
          t('cF', 'frame', INK_C, 'CYAN □'),
          t('mP', 'plus', INK_M, 'PINK +'),
          t('yH', 'half2x4', INK_Y, 'YELLOW ½'),
        ],
        solution: [
          { toolIndex: 2, col: 1, row: 1, rot: 0 },
          { toolIndex: 0, col: 1, row: 1, rot: 0 },
          { toolIndex: 1, col: 2, row: 2, rot: 0 },
        ],
      });

    case 16:
      return buildConstructedPoster({
        levelNumber: 16,
        title: 'Masked Sunburst',
        hintText: 'Shield the center with Tape before flooding Pink, then add Cyan!',
        gridSize: 5,
        palette,
        tools: [
          t('tp', 'plus', INK_TAPE, 'TAPE +'),
          t('mF', 'frame', INK_M, 'PINK □'),
          t('yH', 'half2x4', INK_Y, 'YELLOW ½'),
          t('cP', 'plus', INK_C, 'CYAN +'),
        ],
        solution: [
          { toolIndex: 2, col: 2, row: 1, rot: 0 },
          { toolIndex: 0, col: 2, row: 2, rot: 0 },
          { toolIndex: 1, col: 2, row: 2, rot: 0 },
          { toolIndex: 3, col: 2, row: 2, rot: 0 },
        ],
      });

    case 17:
      return buildConstructedPoster({
        levelNumber: 17,
        title: 'Twin Duo Pinwheel',
        hintText: 'Rotate the C|M Duo Block twice around a Yellow Plus!',
        gridSize: 5,
        palette,
        tools: [
          t('yP', 'plus', INK_Y, 'YELLOW +'),
          t('dCM', 'duo2x2', INK_C, 'C|M 2×2', INK_M),
          t('dCY', 'duo2x2', INK_C, 'C|Y 2×2', INK_Y),
        ],
        solution: [
          { toolIndex: 0, col: 2, row: 2, rot: 0 },
          { toolIndex: 1, col: 1, row: 1, rot: 0 },
          { toolIndex: 2, col: 2, row: 2, rot: 2 },
        ],
      });

    case 18:
      return buildConstructedPoster({
        levelNumber: 18,
        title: 'Diagonal Masking',
        hintText: 'Tape a diagonal stripe across Yellow, flood Cyan, then stamp Pink!',
        gridSize: 4,
        palette,
        tools: [
          t('yH', 'half2x4', INK_Y, 'YELLOW ½'),
          t('tD', 'diag3', INK_TAPE, 'TAPE /'),
          t('cH', 'half2x4', INK_C, 'CYAN ½'),
          t('mL', 'L3', INK_M, 'PINK L'),
        ],
        solution: [
          { toolIndex: 0, col: 1, row: 1, rot: 0 },
          { toolIndex: 1, col: 1, row: 1, rot: 0 },
          { toolIndex: 2, col: 1, row: 1, rot: 0 },
          { toolIndex: 3, col: 2, row: 2, rot: 3 },
        ],
      });

    case 19:
      return buildConstructedPoster({
        levelNumber: 19,
        title: 'Archway Cutout',
        hintText: 'Fixed Stencils carve an architectural arch through layered Duo Bars!',
        gridSize: 5,
        fixedCoords: [
          [2, 3],
          [2, 4],
        ],
        palette,
        tools: [
          t('dMY', 'duoBar', INK_M, 'M|Y BAR', INK_Y),
          t('cF', 'frame', INK_C, 'CYAN □'),
          t('yT', 'T4', INK_Y, 'YELLOW T'),
        ],
        solution: [
          { toolIndex: 0, col: 2, row: 2, rot: 0 },
          { toolIndex: 1, col: 2, row: 2, rot: 0 },
          { toolIndex: 2, col: 2, row: 3, rot: 2 },
        ],
      });

    case 20:
      return buildConstructedPoster({
        levelNumber: 20,
        title: 'Stencil Exhibition',
        hintText: 'Chapter 2 Finale: Combine Stencils, Tape, and Duo Plates on 5×5 cotton!',
        gridSize: 5,
        fixedCoords: [
          [0, 2],
          [4, 2],
        ],
        palette,
        tools: [
          t('tp', 'bar3', INK_TAPE, 'TAPE 3'),
          t('dCM', 'duoBar', INK_C, 'C|M BAR', INK_M),
          t('yH', 'half2x4', INK_Y, 'YELLOW ½'),
          t('mP', 'plus', INK_M, 'PINK +'),
        ],
        solution: [
          { toolIndex: 2, col: 2, row: 1, rot: 0 },
          { toolIndex: 0, col: 2, row: 2, rot: 1 },
          { toolIndex: 1, col: 2, row: 2, rot: 0 },
          { toolIndex: 3, col: 2, row: 2, rot: 0 },
        ],
      });

    // =========================================================
    // CHAPTER 03 · MASTER PRESS (21–30) — Bleach Solvent & Mirror Fold!
    // =========================================================
    case 21:
      return buildConstructedPoster({
        levelNumber: 21,
        title: 'Solvent Carve',
        hintText: 'NEW: ✧ BLEACH erases ink cleanly back to raw cotton paper! Flood first, carve second.',
        gridSize: 4,
        palette,
        tools: [
          t('cH', 'half2x4', INK_C, 'CYAN ½'),
          t('mH', 'half2x4', INK_M, 'PINK ½'),
          t('bl', 'block2', INK_BLEACH, '✧ BLEACH'),
        ],
        solution: [
          { toolIndex: 0, col: 1, row: 1, rot: 0 },
          { toolIndex: 1, col: 1, row: 1, rot: 1 },
          { toolIndex: 2, col: 1, row: 1, rot: 0 },
        ],
      });

    case 22:
      return buildConstructedPoster({
        levelNumber: 22,
        title: 'Vertical Fold Print',
        hintText: 'NEW: ∥ MIRROR V! Every stamp automatically double-prints across the center fold!',
        gridSize: 4,
        mirror: 'vertical',
        palette,
        tools: [
          t('cL', 'L4', INK_C, 'CYAN L'),
          t('m3', 'bar3', INK_M, 'PINK 3'),
          t('y2', 'block2', INK_Y, 'YELLOW 2×2'),
        ],
        solution: [
          { toolIndex: 0, col: 0, row: 1, rot: 0 },
          { toolIndex: 1, col: 1, row: 2, rot: 1 },
          { toolIndex: 2, col: 0, row: 0, rot: 0 },
        ],
      });

    case 23:
      return buildConstructedPoster({
        levelNumber: 23,
        title: 'Bleached Window',
        hintText: 'Layer Green & Orange across the sheet, then carve a sharp Diagonal Bleach slash!',
        gridSize: 4,
        palette,
        tools: [
          t('yH', 'half2x4', INK_Y, 'YELLOW ½'),
          t('cF', 'frame', INK_C, 'CYAN □'),
          t('m3', 'bar3', INK_M, 'PINK 3'),
          t('bD', 'diag3', INK_BLEACH, '✧ BLEACH /'),
        ],
        solution: [
          { toolIndex: 0, col: 1, row: 1, rot: 0 },
          { toolIndex: 1, col: 1, row: 1, rot: 0 },
          { toolIndex: 2, col: 2, row: 2, rot: 0 },
          { toolIndex: 3, col: 1, row: 1, rot: 0 },
        ],
      });

    case 24:
      return buildConstructedPoster({
        levelNumber: 24,
        title: 'Horizon Mirror',
        hintText: '═ MIRROR H folds top-to-bottom! Watch Cyan & Yellow mirror into twin Emeralds!',
        gridSize: 5,
        mirror: 'horizontal',
        palette,
        tools: [
          t('cT', 'T4', INK_C, 'CYAN T'),
          t('y3', 'bar3', INK_Y, 'YELLOW 3'),
          t('m2', 'block2', INK_M, 'PINK 2×2'),
        ],
        solution: [
          { toolIndex: 0, col: 2, row: 0, rot: 0 },
          { toolIndex: 1, col: 2, row: 1, rot: 0 },
          { toolIndex: 2, col: 1, row: 0, rot: 0 },
        ],
      });

    case 25:
      return buildConstructedPoster({
        levelNumber: 25,
        title: 'Rorschach Inkblot',
        hintText: '∥ MIRROR V + Duo Block + Bleach Cross = instant symmetrical zine art!',
        gridSize: 5,
        mirror: 'vertical',
        palette,
        tools: [
          t('dCM', 'duo2x2', INK_C, 'C|M 2×2', INK_M),
          t('yL', 'L4', INK_Y, 'YELLOW L'),
          t('bP', 'plus', INK_BLEACH, '✧ BLEACH +'),
        ],
        solution: [
          { toolIndex: 0, col: 1, row: 1, rot: 0 },
          { toolIndex: 1, col: 1, row: 2, rot: 1 },
          { toolIndex: 2, col: 2, row: 2, rot: 0 },
        ],
      });

    case 26:
      return buildConstructedPoster({
        levelNumber: 26,
        title: 'Negative Space Emblem',
        hintText: 'Carve a crisp Bleach Plus out of a rich 3-ink Charcoal medallion!',
        gridSize: 5,
        palette,
        tools: [
          t('cF', 'frame', INK_C, 'CYAN □'),
          t('mF', 'frame', INK_M, 'PINK □'),
          t('yH', 'half2x4', INK_Y, 'YELLOW ½'),
          t('bP', 'plus', INK_BLEACH, '✧ BLEACH +'),
        ],
        solution: [
          { toolIndex: 2, col: 2, row: 1, rot: 0 },
          { toolIndex: 0, col: 2, row: 2, rot: 0 },
          { toolIndex: 1, col: 2, row: 2, rot: 0 },
          { toolIndex: 3, col: 2, row: 2, rot: 0 },
        ],
      });

    case 27:
      return buildConstructedPoster({
        levelNumber: 27,
        title: 'Folded Stencil',
        hintText: '∥ MIRROR V + Fixed Stencils: mirror a Duo Bar around the center cutout!',
        gridSize: 5,
        mirror: 'vertical',
        fixedCoords: [
          [2, 1],
          [2, 3],
        ],
        palette,
        tools: [
          t('dMY', 'duoBar', INK_M, 'M|Y BAR', INK_Y),
          t('cL', 'L4', INK_C, 'CYAN L'),
          t('y2', 'block2', INK_Y, 'YELLOW 2×2'),
        ],
        solution: [
          { toolIndex: 0, col: 1, row: 2, rot: 0 },
          { toolIndex: 1, col: 1, row: 2, rot: 0 },
          { toolIndex: 2, col: 0, row: 0, rot: 0 },
        ],
      });

    case 28:
      return buildConstructedPoster({
        levelNumber: 28,
        title: 'Tape & Solvent',
        hintText: 'Lay Tape, flood two colors, then finish with a precision Bleach bar!',
        gridSize: 5,
        palette,
        tools: [
          t('tp', 'block2', INK_TAPE, 'TAPE 2×2'),
          t('cH', 'half2x4', INK_C, 'CYAN ½'),
          t('yH', 'half2x4', INK_Y, 'YELLOW ½'),
          t('b3', 'bar3', INK_BLEACH, '✧ BLEACH 3'),
        ],
        solution: [
          { toolIndex: 1, col: 2, row: 1, rot: 0 },
          { toolIndex: 0, col: 1, row: 2, rot: 0 },
          { toolIndex: 2, col: 2, row: 2, rot: 0 },
          { toolIndex: 3, col: 2, row: 1, rot: 0 },
        ],
      });

    case 29:
      return buildConstructedPoster({
        levelNumber: 29,
        title: 'Butterfly Press',
        hintText: '═ MIRROR H + Duo Block + Diagonal Slash + Bleach — pure Risograph symmetry!',
        gridSize: 5,
        mirror: 'horizontal',
        palette,
        tools: [
          t('dCY', 'duo2x2', INK_C, 'C|Y 2×2', INK_Y),
          t('mD', 'diag3', INK_M, 'PINK /'),
          t('bS', 'single', INK_BLEACH, '✧ DOT'),
        ],
        solution: [
          { toolIndex: 0, col: 1, row: 1, rot: 1 },
          { toolIndex: 1, col: 3, row: 1, rot: 0 },
          { toolIndex: 2, col: 3, row: 1, rot: 0 },
        ],
      });

    case 30:
      return buildConstructedPoster({
        levelNumber: 30,
        title: 'Master Monograph',
        hintText: 'Chapter 3 Finale: Mirror Fold, Duo Ink, Stencil & Bleach in 4 master presses!',
        gridSize: 5,
        mirror: 'vertical',
        fixedCoords: [[2, 2]],
        palette,
        tools: [
          t('yH', 'half2x4', INK_Y, 'YELLOW ½'),
          t('dCM', 'duo2x2', INK_C, 'C|M 2×2', INK_M),
          t('mT', 'T4', INK_M, 'PINK T'),
          t('b3', 'bar3', INK_BLEACH, '✧ BLEACH 3'),
        ],
        solution: [
          { toolIndex: 0, col: 1, row: 1, rot: 0 },
          { toolIndex: 1, col: 0, row: 0, rot: 0 },
          { toolIndex: 2, col: 1, row: 3, rot: 2 },
          { toolIndex: 3, col: 1, row: 2, rot: 1 },
        ],
      });

    default: {
      const page = chapterFor(levelNumber)?.pages?.[(levelNumber - 1) % PAGES_PER_CHAPTER];
      if (!page) return buildProceduralPoster(levelNumber, palette, false);
      const [title, presses, hintText, layout] = page;
      const { tools, solution } = readPresses(presses);
      return buildConstructedPoster({
        levelNumber,
        title,
        hintText,
        palette,
        tools,
        solution,
        extraBudget: Math.min(2, 8 - solution.length),
        gridSize: layout?.size ?? 5,
        mirror: layout?.fold,
        fixedCoords: layout?.mask?.split(' ').map(cellCoords),
      });
    }
  }
}

// Retain the original seeded puzzles for pre-expansion invites and collected prints.
export function legacyPoster(page: number, theme = 'auto') {
  return buildProceduralPoster(page, getRisoPaletteForLevel(page, theme), false);
}

const plateShapes: Record<string, StampShapeId> = {
  box: 'block2',
  bar: 'bar3',
  rail: 'bar4',
  wash: 'half2x4',
  toe: 'L3',
  el: 'L4',
  tee: 'T4',
  plus: 'plus',
  slash: 'diag3',
  ring: 'frame',
  dot: 'single',
  arch: 'arch',
  peak: 'peak',
  step: 'step',
  cross: 'cross',
  gem: 'gem',
  wave: 'wave',
  seed: 'seed',
};
const colors = { B: INK_C, P: INK_M, Y: INK_Y } as const;
const inks = { ...colors, E: INK_BLEACH, T: INK_TAPE } as const;
const labels = { B: 'Blue', P: 'Pink', Y: 'Yellow', E: 'Erase', T: 'Tape' };
function cellCoords(cell: string): [number, number] {
  return [cell.charCodeAt(0) - 97, Number(cell[1]) - 1];
}

// Translate the chapter notation to ordinary engine tools and anchor points.
// Repeated placements reuse the same tray slot, including rotated stamps.
function readPresses(presses: string) {
  const tools: StampTool[] = [];
  const solution = presses.split(' ').map((mark): SolutionStep => {
    const parsed = /^([BPYET])([BPY]?)([a-z]+)\.([a-e][1-5])([rul]?)$/.exec(mark);
    if (!parsed) throw Error('Unknown stamp ' + mark);
    const [, primary, secondary, plate, cell, turn] = parsed;
    const shape = secondary
      ? ({ box: 'duo2x2', rail: 'duoBar' } as const)[plate as 'box' | 'rail']
      : plateShapes[plate];
    if (!shape) throw Error('Unknown plate ' + mark);
    const id = mark.split('.')[0];
    let toolIndex = tools.findIndex((tool) => tool.id === id);
    if (toolIndex === -1) {
      toolIndex = tools.length;
      const label = secondary ? primary + ' / ' + secondary : labels[primary as keyof typeof inks];
      tools.push(
        t(id, shape, inks[primary as keyof typeof inks], label, colors[secondary as keyof typeof colors])
      );
    }
    const rot = ['', 'r', 'u', 'l'].indexOf(turn) as SolutionStep['rot'];
    const offsets = getRotatedOffsets(shape, rot);
    const [x, y] = cellCoords(cell);
    return {
      toolIndex,
      rot,
      col: x - Math.min(...offsets.map((o) => o.dc)),
      row: y - Math.min(...offsets.map((o) => o.dr)),
    };
  });
  return { tools, solution };
}

export function mixSeed(n: number): number {
  let x = Math.imul(n ^ (n >>> 16), 0x7feb352d);
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
  return (x ^ (x >>> 16)) >>> 0;
}

function buildProceduralPoster(
  levelNumber: number,
  palette: RisoPalette,
  isDaily: boolean,
  dailyDateKey?: string
): ChromaPosterLevel {
  const seed = isDaily
    ? mixSeed(Number((dailyDateKey ?? '20260101').replaceAll('-', '')))
    : levelNumber * 6151 + 317;
  const rand = seededRandom(seed);

  const prefixes = [
    'Swiss',
    'Bauhaus',
    'Kyoto',
    'Cobalt',
    'Vermilion',
    'Indigo',
    'Cotton',
    'Monolith',
    'Offset',
    'Halftone',
    'Duotone',
    'Riso',
    'Studio',
    'Prism',
    'Gallery',
    'Paper',
  ];
  const suffixes = [
    'Folio',
    'Edition',
    'Proof',
    'Matrix',
    'Fold',
    'Weave',
    'Plinth',
    'Imprint',
    'Cutout',
    'Spectrum',
    'Specimen',
    'Register',
    'Mosaic',
    'Plate',
    'Poster',
    'Grid',
  ];
  const idx = Math.max(0, levelNumber - 31);
  const title = isDaily
    ? `Daily Proof · ${dailyDateKey ?? ''}`
    : `${prefixes[idx % prefixes.length]} ${suffixes[(idx * 5 + Math.floor(idx / prefixes.length)) % suffixes.length]}`;

  const gridSize: 4 | 5 = levelNumber % 3 === 0 || isDaily ? 5 : 4;
  const mirrorRoll = rand();
  const mirror: MirrorMode = mirrorRoll < 0.25 ? 'vertical' : mirrorRoll < 0.45 ? 'horizontal' : 'none';

  const fixedCoords: Array<[number, number]> = [];
  if (rand() < 0.45) {
    const cx = Math.floor(rand() * gridSize);
    const cy = Math.floor(rand() * gridSize);
    fixedCoords.push([cx, cy]);
    if (mirror === 'vertical') fixedCoords.push([gridSize - 1 - cx, cy]);
    else if (mirror === 'horizontal') fixedCoords.push([cx, gridSize - 1 - cy]);
  }

  const shapes: StampShapeId[] = ['block2', 'bar3', 'L3', 'L4', 'T4', 'plus', 'diag3', 'frame', 'half2x4'];
  const pickShape = () => shapes[Math.floor(rand() * shapes.length)];

  const useDuo = rand() < 0.55;
  const useBleach = rand() < 0.4;
  const tools: StampTool[] = [
    useDuo ? t('t0', 'duo2x2', INK_C, 'C|M 2×2', INK_M) : t('t0', pickShape(), INK_C, 'CYAN'),
    t('t1', pickShape(), INK_Y, 'YELLOW'),
    t('t2', pickShape(), INK_M, 'PINK'),
  ];
  if (useBleach) {
    tools.push(t('t3', rand() < 0.5 ? 'bar3' : 'block2', INK_BLEACH, '✧ BLEACH'));
  }

  const fixedMask = makeMask(gridSize, fixedCoords);
  let grid = new Array<number>(gridSize * gridSize).fill(0);
  let tape = new Array<number>(gridSize * gridSize).fill(0);
  const solution: SolutionStep[] = [];
  const stepCount = useBleach ? 4 : 3;

  for (let s = 0; s < stepCount; s++) {
    const toolIndex = s % tools.length;
    const tool = tools[toolIndex];
    // Try up to 12 placements to pick one that visibly transforms >= 2 cells
    let bestStep: SolutionStep | null = null;
    for (let attempt = 0; attempt < 12; attempt++) {
      const rot = Math.floor(rand() * 4) as 0 | 1 | 2 | 3;
      const clamped = clampAnchorToSheet(
        tool.shape,
        Math.floor(rand() * gridSize),
        Math.floor(rand() * gridSize),
        rot,
        gridSize
      );
      const col = clamped.col;
      const row = clamped.row;
      const res = applyStampToSheet(grid, tape, fixedMask, gridSize, tool, col, row, rot, mirror);
      let changed = 0;
      let remainingInk = 0;
      for (let i = 0; i < grid.length; i++) {
        if (res.nextGrid[i] !== grid[i]) changed++;
        if (res.nextGrid[i] > 0) remainingInk++;
      }
      if (tool.ink === INK_BLEACH && remainingInk < 4) continue;
      if (changed >= 2 || (tool.ink === INK_BLEACH && changed >= 1)) {
        bestStep = { toolIndex, col, row, rot };
        grid = res.nextGrid;
        tape = res.nextTape;
        break;
      }
    }
    if (bestStep) {
      solution.push(bestStep);
    }
  }

  // Fallback guarantee: at least 2 valid steps
  if (solution.length < 2) {
    solution.length = 0;
    solution.push({ toolIndex: 0, col: 1, row: 1, rot: 0 }, { toolIndex: 1, col: 2, row: 1, rot: 1 });
  }

  const mirrorHint =
    mirror === 'vertical' ? '∥ Mirror V active · ' : mirror === 'horizontal' ? '═ Mirror H active · ' : '';

  return buildConstructedPoster({
    levelNumber,
    title,
    hintText: `${mirrorHint}Match the studio target in ${solution.length} presses!`,
    gridSize,
    mirror,
    fixedCoords,
    tools,
    solution,
    palette,
    isDaily,
    dailyDateKey,
  });
}

export function getDailyPosterLevel(dateKey: string, preferredThemeId = 'auto'): ChromaPosterLevel {
  const hash = dateKey.split('').reduce((acc, ch) => acc * 31 + ch.charCodeAt(0), 7);
  const palette = getRisoPaletteForLevel(Math.abs(hash) + 1, preferredThemeId);
  return buildProceduralPoster(900 + (Math.abs(hash) % 99), palette, true, dateKey);
}

/**
 * Rapid-fire 2-stamp posters for ⚡ PRESS RUSH (60s Arcade Mode)!
 */
export function getPressRushPoster(
  stageIndex: number,
  preferredThemeId = 'auto',
  weekSeed = 0
): ChromaPosterLevel {
  const palette = getRisoPaletteForLevel((stageIndex % 5) + 1, preferredThemeId);
  const rand = seededRandom(mixSeed(weekSeed + stageIndex * 3571));
  const shapes: StampShapeId[] = ['block2', 'bar3', 'L3', 'T4', 'plus', 'diag3', 'duo2x2'];
  const sA = shapes[Math.floor(rand() * shapes.length)];
  const sB = shapes[Math.floor(rand() * shapes.length)];
  const inks: Array<1 | 2 | 4> = [INK_C, INK_M, INK_Y];
  const inkA = inks[stageIndex % 3];
  const inkB = inks[(stageIndex + 1) % 3];

  const tools: StampTool[] = [
    sA === 'duo2x2'
      ? t('r0', 'duo2x2', inkA, 'DUO', inkB)
      : t('r0', sA, inkA, inkA === 1 ? 'CYAN' : inkA === 2 ? 'PINK' : 'YELLOW'),
    sB === 'duo2x2'
      ? t('r1', 'duo2x2', inkB, 'DUO', inks[(stageIndex + 2) % 3])
      : t('r1', sB, inkB, inkB === 1 ? 'CYAN' : inkB === 2 ? 'PINK' : 'YELLOW'),
  ];

  const gridSize = 4;
  const mirror: MirrorMode = stageIndex >= 4 && stageIndex % 3 === 0 ? 'vertical' : 'none';
  const fixedMask = new Array<number>(16).fill(0);
  let grid = new Array<number>(16).fill(0);
  let tape = new Array<number>(16).fill(0);
  const solution: SolutionStep[] = [];

  for (let s = 0; s < 2; s++) {
    for (let tries = 0; tries < 10; tries++) {
      const rot = Math.floor(rand() * 4) as 0 | 1 | 2 | 3;
      const clamped = clampAnchorToSheet(
        tools[s].shape,
        1 + Math.floor(rand() * 2),
        1 + Math.floor(rand() * 2),
        rot,
        gridSize
      );
      const col = clamped.col;
      const row = clamped.row;
      const res = applyStampToSheet(grid, tape, fixedMask, gridSize, tools[s], col, row, rot, mirror);
      if (res.touchedCells.length >= 2) {
        solution.push({ toolIndex: s, col, row, rot });
        grid = res.nextGrid;
        tape = res.nextTape;
        break;
      }
    }
  }
  if (solution.length === 0) {
    solution.push({ toolIndex: 0, col: 1, row: 1, rot: 0 }, { toolIndex: 1, col: 2, row: 1, rot: 1 });
  }

  return buildConstructedPoster({
    levelNumber: stageIndex + 1,
    title: `Rush Print #${stageIndex + 1}`,
    hintText:
      mirror === 'vertical'
        ? '⚡ Mirror Fold Rush! Stamp fast!'
        : '⚡ Fast 2-stamp overprint — keep your combo hot!',
    gridSize: 4,
    mirror,
    tools,
    solution,
    extraBudget: 3,
    palette,
    isRush: true,
  });
}

export function getFreePressSandbox(preferredThemeId = 'auto'): ChromaPosterLevel {
  const palette = getRisoPaletteForLevel(1, preferredThemeId);
  return {
    levelNumber: 0,
    title: 'Free Press Studio',
    hintText: 'Pick any ink & plate — stamp your own Risograph zine!',
    gridSize: 5,
    parPresses: 0,
    maxPresses: 999,
    mirror: 'none',
    fixedMask: new Array<number>(25).fill(0),
    target: new Array<number>(25).fill(0),
    tools: [
      t('sb1', 'block2', INK_C, 'CYAN'),
      t('sb2', 'bar3', INK_M, 'PINK'),
      t('sb3', 'L4', INK_Y, 'YELLOW'),
      t('sb4', 'duo2x2', INK_C, 'DUO', INK_M),
      t('sb5', 'plus', INK_BLEACH, '✧ BLEACH'),
    ],
    solution: [],
    palette,
    isSandbox: true,
  };
}
