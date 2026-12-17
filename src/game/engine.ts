import {
  playBleachFizz,
  playBlockRotate,
  playGridHover,
  playPageTurn,
  playPosterComplete,
  playStampPress,
  playTapePeel,
  playUndo,
  unlockAudio,
} from '../services/audio';
import {
  triggerBlockRotate,
  triggerGridSnap,
  triggerPeel,
  triggerStampPress,
  triggerSuccess,
  triggerUiTap,
} from '../services/haptics';
import {
  applyStampToSheet,
  clampAnchorToSheet,
  computeMatchPercent,
  getRotatedOffsets,
  getStampFootprint,
  gridsMatch,
  INK_BLEACH,
  INK_EMPTY,
  INK_TAPE,
  type ChromaPosterLevel,
  type InkChannel,
  type MirrorMode,
  type SolutionStep,
  type StampShapeId,
} from './levels';
import type { RisoPalette } from './palettes';

interface InkDrop {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  kind: 'drop' | 'confetti' | 'tape';
  rot: number;
  vrot: number;
}

interface FloatingTag {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

interface SheetSnapshot {
  grid: number[];
  tape: number[];
  presses: number;
}

export interface PressEngineCallbacks {
  onStateChanged: (info: {
    presses: number;
    pressesLeft: number;
    matchPct: number;
    canUndo: boolean;
    selectedToolIndex: number;
    rotation: 0 | 1 | 2 | 3;
  }) => void;
  onPosterCleared: (presses: number) => void;
  onOutOfPresses: () => void;
}

export class ChromaPressEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private callbacks: PressEngineCallbacks;
  private grainPattern: CanvasPattern | null = null;
  private crayonToothPattern: CanvasPattern | null = null;

  // Real Notebook Page-Turn Transition state
  private pageTurnAnim = 0; // 1 -> 0
  private prevPageCanvas: HTMLCanvasElement | null = null;

  private width = 0;
  private height = 0;
  private sheetX = 0;
  private sheetY = 0;
  private sheetSize = 300;
  private cellSize = 60;
  private gridPad = 16;

  private level!: ChromaPosterLevel;
  private grid: number[] = [];
  private tape: number[] = [];
  private history: SheetSnapshot[] = [];
  private cellAnim: number[] = [];
  private presses = 0;
  private cleared = false;
  private outOfPressesTriggered = false;

  private selectedToolIndex = 0;
  private rotation: 0 | 1 | 2 | 3 = 0;
  private hoverCell: { col: number; row: number } | null = null;
  private isPointerDown = false;
  private activeTouchId: number | null = null;
  private showGhostOverlay = false;

  // Hint state
  private activeHint: (SolutionStep & { timer: number }) | null = null;

  // Tactile Stamp Juice
  private pressSlamAnim = 0;
  private shakeIntensity = 0;
  private shakeDuration = 0;
  private shakeTimer = 0;
  private particles: InkDrop[] = [];
  private tags: FloatingTag[] = [];

  private rafId = 0;
  private lastTime = 0;
  private elapsedTime = 0;
  private ftueStartTime = 0;
  private levelGeneration = 0;
  private clearTimeoutId: number | null = null;
  private outOfPressesTimeoutId: number | null = null;

  constructor(canvas: HTMLCanvasElement, callbacks: PressEngineCallbacks) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D Canvas context unavailable');
    this.ctx = ctx;
    this.callbacks = callbacks;

    this.grainPattern = this.buildPaperGrainPattern();
    this.crayonToothPattern = this.buildCrayonToothPattern();

    this.handleResize = this.handleResize.bind(this);
    this.handlePointerDown = this.handlePointerDown.bind(this);
    this.handlePointerMove = this.handlePointerMove.bind(this);
    this.handlePointerUp = this.handlePointerUp.bind(this);
    this.handlePointerLeave = this.handlePointerLeave.bind(this);
    this.handleContextMenu = this.handleContextMenu.bind(this);
    this.handleTouchStart = this.handleTouchStart.bind(this);
    this.handleTouchMove = this.handleTouchMove.bind(this);
    this.handleTouchEnd = this.handleTouchEnd.bind(this);
    this.handleKeyDown = this.handleKeyDown.bind(this);
    this.tick = this.tick.bind(this);

    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    canvas.addEventListener('pointerdown', this.handlePointerDown);
    canvas.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
    canvas.addEventListener('pointerleave', this.handlePointerLeave);
    canvas.addEventListener('contextmenu', this.handleContextMenu);
    canvas.addEventListener('touchstart', this.handleTouchStart, { passive: false });
    window.addEventListener('touchmove', this.handleTouchMove, { passive: false });
    window.addEventListener('touchend', this.handleTouchEnd);
    window.addEventListener('touchcancel', this.handleTouchEnd);

    this.handleResize();
    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame(this.tick);
  }

  public destroy(): void {
    if (this.clearTimeoutId !== null) {
      window.clearTimeout(this.clearTimeoutId);
      this.clearTimeoutId = null;
    }
    if (this.outOfPressesTimeoutId !== null) {
      window.clearTimeout(this.outOfPressesTimeoutId);
      this.outOfPressesTimeoutId = null;
    }
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    this.canvas.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
    this.canvas.removeEventListener('pointerleave', this.handlePointerLeave);
    this.canvas.removeEventListener('contextmenu', this.handleContextMenu);
    this.canvas.removeEventListener('touchstart', this.handleTouchStart);
    window.removeEventListener('touchmove', this.handleTouchMove);
    window.removeEventListener('touchend', this.handleTouchEnd);
    window.removeEventListener('touchcancel', this.handleTouchEnd);
  }

  private buildPaperGrainPattern(): CanvasPattern | null {
    const off = document.createElement('canvas');
    off.width = 96;
    off.height = 96;
    const octx = off.getContext('2d');
    if (!octx) return null;
    for (let i = 0; i < 460; i++) {
      const x = Math.random() * 96;
      const y = Math.random() * 96;
      const dark = Math.random() < 0.55;
      octx.fillStyle = dark ? 'rgba(42, 34, 24, 0.036)' : 'rgba(255, 255, 255, 0.06)';
      octx.fillRect(x, y, 1.5, 1.5);
    }
    return this.ctx.createPattern(off, 'repeat');
  }

  private buildCrayonToothPattern(): CanvasPattern | null {
    const off = document.createElement('canvas');
    off.width = 64;
    off.height = 64;
    const octx = off.getContext('2d');
    if (!octx) return null;
    // Paper tooth speckles showing lightly through wax crayon strokes
    for (let i = 0; i < 240; i++) {
      const x = Math.random() * 64;
      const y = Math.random() * 64;
      const w = 1 + Math.random() * 2.2;
      const h = 0.8 + Math.random() * 1.4;
      octx.fillStyle = Math.random() < 0.65 ? 'rgba(252, 248, 238, 0.24)' : 'rgba(35, 28, 22, 0.1)';
      octx.fillRect(x, y, w, h);
    }
    return this.ctx.createPattern(off, 'repeat');
  }

  private snapshotCurrentPage(): HTMLCanvasElement | null {
    if (!this.level || this.sheetSize <= 0) return null;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const snap = document.createElement('canvas');
    snap.width = Math.max(1, Math.round(this.sheetSize * dpr));
    snap.height = Math.max(1, Math.round(this.sheetSize * dpr));
    const sctx = snap.getContext('2d');
    if (!sctx) return null;
    sctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    sctx.translate(-this.sheetX, -this.sheetY);
    this.drawCottonSheet(sctx, false);
    this.drawCells(sctx);
    this.drawMirrorFold(sctx);
    return snap;
  }

  public applyPalette(palette: RisoPalette): void {
    if (!this.level) return;
    this.level = { ...this.level, palette };
    document.documentElement.style.setProperty('--desk-bg', palette.deskBg);
    document.documentElement.style.setProperty('--paper', palette.paper);
    document.documentElement.style.setProperty('--ink-black', palette.inkBlack);
    document.documentElement.style.setProperty('--ink-c', palette.mixes[1]);
    document.documentElement.style.setProperty('--ink-m', palette.mixes[2]);
    document.documentElement.style.setProperty('--ink-y', palette.mixes[4]);
    document.documentElement.style.setProperty('--ink-g', palette.mixes[5]);
  }

  public freezeBoard(): void {
    this.levelGeneration += 1;
    if (this.clearTimeoutId !== null) {
      window.clearTimeout(this.clearTimeoutId);
      this.clearTimeoutId = null;
    }
    if (this.outOfPressesTimeoutId !== null) {
      window.clearTimeout(this.outOfPressesTimeoutId);
      this.outOfPressesTimeoutId = null;
    }
    this.cleared = true;
    this.isPointerDown = false;
    this.activeTouchId = null;
    this.hoverCell = null;
  }

  public loadLevel(level: ChromaPosterLevel, animatePageTurn = false): void {
    this.levelGeneration += 1;
    if (this.clearTimeoutId !== null) {
      window.clearTimeout(this.clearTimeoutId);
      this.clearTimeoutId = null;
    }
    if (this.outOfPressesTimeoutId !== null) {
      window.clearTimeout(this.outOfPressesTimeoutId);
      this.outOfPressesTimeoutId = null;
    }
    this.ftueStartTime = this.elapsedTime;
    const shouldTurn = animatePageTurn && Boolean(this.level);
    if (shouldTurn) {
      this.prevPageCanvas = this.snapshotCurrentPage();
      this.pageTurnAnim = 1;
      playPageTurn();
      triggerPeel();
    } else {
      this.pageTurnAnim = 0;
      this.prevPageCanvas = null;
    }

    this.level = level;
    const n = level.gridSize * level.gridSize;
    this.grid = new Array<number>(n).fill(INK_EMPTY);
    this.tape = new Array<number>(n).fill(0);
    this.cellAnim = new Array<number>(n).fill(0);
    this.history = [];
    this.presses = 0;
    this.cleared = false;
    this.outOfPressesTriggered = false;
    this.selectedToolIndex = 0;
    this.rotation = 0;
    this.hoverCell = null;
    this.isPointerDown = false;
    this.activeTouchId = null;
    this.activeHint = null;
    this.particles = [];
    this.tags = [];
    this.pressSlamAnim = 0;

    this.applyPalette(level.palette);
    this.computeSheetLayout();
    this.emitState();
  }

  public selectTool(index: number): void {
    if (!this.level || index < 0 || index >= this.level.tools.length) return;
    unlockAudio();
    if (this.selectedToolIndex === index) {
      // Tapping the already-selected stamp conveniently rotates it 90°!
      this.rotateSelected();
      return;
    }
    this.selectedToolIndex = index;
    playGridHover();
    triggerUiTap();
    this.emitState();
  }

  public rotateSelected(): void {
    if (!this.level || this.cleared) return;
    unlockAudio();
    this.rotation = ((this.rotation + 1) % 4) as 0 | 1 | 2 | 3;
    // Keep hovered stamp cleanly clamped inside the sheet after rotating
    if (this.hoverCell) {
      const tool = this.level.tools[this.selectedToolIndex];
      if (tool) {
        this.hoverCell = clampAnchorToSheet(
          tool.shape,
          this.hoverCell.col,
          this.hoverCell.row,
          this.rotation,
          this.level.gridSize
        );
      }
    }
    playBlockRotate();
    triggerBlockRotate();
    this.emitState();
  }

  public setShowGhostOverlay(show: boolean): void {
    this.showGhostOverlay = show;
  }

  public isGhostOverlayActive(): boolean {
    return this.showGhostOverlay;
  }

  public undo(): void {
    if (!this.level || this.history.length === 0 || this.cleared) return;
    unlockAudio();
    const prev = this.history.pop()!;
    this.grid = prev.grid;
    this.tape = prev.tape;
    this.presses = prev.presses;
    this.outOfPressesTriggered = false;
    playUndo();
    triggerPeel();
    this.emitState();
  }

  public clearSandboxSheet(): void {
    if (!this.level?.isSandbox) return;
    const n = this.level.gridSize * this.level.gridSize;
    this.history.push({ grid: this.grid.slice(), tape: this.tape.slice(), presses: this.presses });
    this.grid = new Array<number>(n).fill(INK_EMPTY);
    this.tape = new Array<number>(n).fill(0);
    playTapePeel();
    triggerPeel();
    this.emitState();
  }

  public setSandboxMirror(mirror: MirrorMode): void {
    if (!this.level?.isSandbox) return;
    this.level = { ...this.level, mirror };
    playBlockRotate();
    triggerBlockRotate();
  }

  public setSandboxToolShape(toolIndex: number, shape: StampShapeId): void {
    if (!this.level?.isSandbox || !this.level.tools[toolIndex]) return;
    const nextTools = this.level.tools.slice();
    nextTools[toolIndex] = { ...nextTools[toolIndex], shape };
    this.level = { ...this.level, tools: nextTools };
  }

  public getGeneration(): number {
    return this.levelGeneration;
  }

  /**
   * Checks whether the current board (grid + tape) matches a prefix of `level.solution`.
   * Returns `{ matchedSteps }` (0..solution.length) if on-track, or `null` if the player diverged.
   */
  private findMatchedSolutionPrefix(): number | null {
    if (!this.level || this.level.solution.length === 0) return null;
    const n = this.level.gridSize * this.level.gridSize;
    let simGrid = new Array<number>(n).fill(INK_EMPTY);
    let simTape = new Array<number>(n).fill(0);

    const eq = (a: number[], b: number[]): boolean => {
      if (a.length !== b.length) return false;
      for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
      return true;
    };

    if (eq(this.grid, simGrid) && eq(this.tape, simTape)) return 0;

    for (let k = 0; k < this.level.solution.length; k++) {
      const step = this.level.solution[k];
      const tool = this.level.tools[step.toolIndex];
      if (!tool) break;
      const res = applyStampToSheet(
        simGrid,
        simTape,
        this.level.fixedMask,
        this.level.gridSize,
        tool,
        step.col,
        step.row,
        step.rot,
        this.level.mirror
      );
      simGrid = res.nextGrid;
      simTape = res.nextTape;
      if (eq(this.grid, simGrid) && eq(this.tape, simTape)) {
        return k + 1;
      }
    }
    return null;
  }

  /**
   * Returns board-state-aware FTUE guidance for Pages 01-02 so both canvas & DOM stay in sync.
   */
  public getFtueGuidance(): {
    active: boolean;
    needsUndo: boolean;
    stepIndex: number;
    step: SolutionStep | null;
  } {
    if (
      !this.level ||
      this.cleared ||
      this.level.isDaily ||
      this.level.isSandbox ||
      this.level.isRush ||
      (this.level.levelNumber !== 1 && this.level.levelNumber !== 2) ||
      this.level.solution.length === 0
    ) {
      return { active: false, needsUndo: false, stepIndex: -1, step: null };
    }
    const prefix = this.findMatchedSolutionPrefix();
    if (prefix === null) {
      return { active: true, needsUndo: true, stepIndex: -1, step: null };
    }
    if (prefix >= this.level.solution.length) {
      return { active: false, needsUndo: false, stepIndex: prefix, step: null };
    }
    return {
      active: true,
      needsUndo: false,
      stepIndex: prefix,
      step: this.level.solution[prefix],
    };
  }

  public triggerHint(): boolean {
    if (!this.level || this.cleared || this.level.isSandbox || this.level.isRush || this.level.solution.length === 0) {
      return false;
    }

    let stepIdx = this.findMatchedSolutionPrefix();

    // If the player diverged from the solution path, try finding any remaining step that strictly improves match;
    // otherwise rewind cleanly to the last valid prefix (or blank sheet) so the hint always leads to a valid solve!
    if (stepIdx === null) {
      const curMatch = computeMatchPercent(this.grid, this.level.target, this.level.fixedMask);
      let bestStep: SolutionStep | null = null;
      let bestGain = 0;
      for (const s of this.level.solution) {
        const tool = this.level.tools[s.toolIndex];
        if (!tool) continue;
        const sim = applyStampToSheet(
          this.grid,
          this.tape,
          this.level.fixedMask,
          this.level.gridSize,
          tool,
          s.col,
          s.row,
          s.rot,
          this.level.mirror
        );
        const nextMatch = computeMatchPercent(sim.nextGrid, this.level.target, this.level.fixedMask);
        if (nextMatch - curMatch > bestGain) {
          bestGain = nextMatch - curMatch;
          bestStep = s;
        }
      }
      if (bestStep) {
        this.selectedToolIndex = bestStep.toolIndex;
        this.rotation = bestStep.rot;
        this.activeHint = { ...bestStep, timer: 5.5 };
        playBlockRotate();
        triggerBlockRotate();
        this.emitState();
        return true;
      }

      // Rewind to latest valid prefix in history (or fresh sheet)
      let restored = false;
      while (this.history.length > 0) {
        const snap = this.history.pop()!;
        this.grid = snap.grid;
        this.tape = snap.tape;
        this.presses = snap.presses;
        const p = this.findMatchedSolutionPrefix();
        if (p !== null) {
          stepIdx = p;
          restored = true;
          break;
        }
      }
      if (!restored) {
        const n = this.level.gridSize * this.level.gridSize;
        this.grid = new Array<number>(n).fill(INK_EMPTY);
        this.tape = new Array<number>(n).fill(0);
        this.presses = 0;
        this.history = [];
        stepIdx = 0;
      }
      this.outOfPressesTriggered = false;
    }

    const safeIdx = Math.min(Math.max(0, stepIdx ?? 0), this.level.solution.length - 1);
    const step = this.level.solution[safeIdx];
    this.selectedToolIndex = step.toolIndex;
    this.rotation = step.rot;
    this.activeHint = { ...step, timer: 5.5 };
    playBlockRotate();
    triggerBlockRotate();
    this.emitState();
    return true;
  }

  public getCurrentState(): {
    grid: number[];
    selectedToolIndex: number;
    rotation: 0 | 1 | 2 | 3;
    presses: number;
  } {
    return {
      grid: this.grid,
      selectedToolIndex: this.selectedToolIndex,
      rotation: this.rotation,
      presses: this.presses,
    };
  }

  private emitState(): void {
    if (!this.level) return;
    const matchPct = this.level.isSandbox
      ? 100
      : computeMatchPercent(this.grid, this.level.target, this.level.fixedMask);
    this.callbacks.onStateChanged({
      presses: this.presses,
      pressesLeft: Math.max(0, this.level.maxPresses - this.presses),
      matchPct,
      canUndo: this.history.length > 0 && !this.cleared,
      selectedToolIndex: this.selectedToolIndex,
      rotation: this.rotation,
    });
  }

  private handleResize(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = Math.floor(this.width * dpr);
    this.canvas.height = Math.floor(this.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.computeSheetLayout();
  }

  private computeSheetLayout(): void {
    const isRush = Boolean(this.level?.isRush);
    const isSandbox = Boolean(this.level?.isSandbox);
    const topSpace = isSandbox ? 132 : isRush ? 186 : 162;
    const bottomSpace = 172;
    const availW = Math.min(this.width - 30, 386);
    const availH = Math.max(200, this.height - topSpace - bottomSpace);
    this.sheetSize = Math.round(Math.min(availW, availH));
    this.sheetX = Math.round((this.width - this.sheetSize) / 2);
    this.sheetY = Math.round(topSpace + (availH - this.sheetSize) / 2);
    this.gridPad = Math.max(14, Math.round(this.sheetSize * 0.056));
    const gSize = this.level?.gridSize ?? 4;
    this.cellSize = (this.sheetSize - this.gridPad * 2 - 8) / gSize;
  }

  private clientToGridCell(clientX: number, clientY: number): { col: number; row: number } | null {
    if (!this.level) return null;
    const tool = this.level.tools[this.selectedToolIndex];
    if (!tool) return null;

    const rect = this.canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const gx = x - (this.sheetX + this.gridPad);
    const gy = y - (this.sheetY + this.gridPad + 5);
    const inner = this.cellSize * this.level.gridSize;
    if (
      gx < -this.cellSize * 0.35 ||
      gy < -this.cellSize * 0.35 ||
      gx > inner + this.cellSize * 0.35 ||
      gy > inner + this.cellSize * 0.35
    ) {
      return null;
    }

    // Map pointer cleanly to the exact discrete grid cell (zero half-cell jitter!):
    // - Even width/height stamps align their top/left edge to the tapped cell
    // - Odd width/height stamps align their exact center to the tapped cell
    // Then clamp inside the cotton sheet so no stamp ever clips off the edge!
    const cellCol = Math.max(0, Math.min(this.level.gridSize - 1, Math.floor(gx / this.cellSize)));
    const cellRow = Math.max(0, Math.min(this.level.gridSize - 1, Math.floor(gy / this.cellSize)));

    const offsets = getRotatedOffsets(tool.shape, this.rotation);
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

    const spanC = maxDc - minDc + 1;
    const spanR = maxDr - minDr + 1;
    const rawCol = spanC % 2 === 0 ? cellCol - minDc : cellCol - Math.floor((minDc + maxDc) / 2);
    const rawRow = spanR % 2 === 0 ? cellRow - minDr : cellRow - Math.floor((minDr + maxDr) / 2);

    return clampAnchorToSheet(tool.shape, rawCol, rawRow, this.rotation, this.level.gridSize);
  }

  private updateHover(clientX: number, clientY: number): void {
    const next = this.clientToGridCell(clientX, clientY);
    const changed =
      next?.col !== this.hoverCell?.col || next?.row !== this.hoverCell?.row;
    this.hoverCell = next;
    if (changed && next && this.isPointerDown) {
      playGridHover();
      triggerGridSnap();
    }
  }

  private commitStampAt(col: number, row: number): void {
    if (!this.level || this.cleared) return;
    if (!this.level.isSandbox && this.presses >= this.level.maxPresses) return;

    const tool = this.level.tools[this.selectedToolIndex];
    if (!tool) return;

    const clamped = clampAnchorToSheet(tool.shape, col, row, this.rotation, this.level.gridSize);
    col = clamped.col;
    row = clamped.row;

    this.history.push({
      grid: this.grid.slice(),
      tape: this.tape.slice(),
      presses: this.presses,
    });

    const res = applyStampToSheet(
      this.grid,
      this.tape,
      this.level.fixedMask,
      this.level.gridSize,
      tool,
      col,
      row,
      this.rotation,
      this.level.mirror
    );

    this.grid = res.nextGrid;
    this.tape = res.nextTape;
    if (!this.level.isSandbox) {
      this.presses += 1;
    }
    this.activeHint = null;

    // Trigger tactile press animation, sound, haptics, shake, and ink bursts!
    this.pressSlamAnim = 1;
    for (const idx of res.touchedCells) {
      this.cellAnim[idx] = 1;
    }

    const centerPt = this.cellCenter(col, row);
    const inkColor = this.getToolColor(tool.ink);

    if (tool.ink === INK_TAPE) {
      playTapePeel();
      triggerPeel();
      this.triggerShake(2.8, 0.1);
      this.spawnInkDrops(centerPt.x, centerPt.y, 12, this.level.palette.tapeColor, 'tape');
      this.spawnTag(centerPt.x, centerPt.y - 14, 'MASKED!', this.level.palette.inkBlack);
    } else if (tool.ink === INK_BLEACH) {
      playBleachFizz();
      triggerStampPress();
      this.triggerShake(5.4, 0.16);
      this.spawnInkDrops(centerPt.x, centerPt.y, 18, '#ffffff', 'drop');
      this.spawnTag(centerPt.x, centerPt.y - 14, 'CARVED ✧', this.level.palette.inkBlack);
    } else {
      const isMulti = tool.secondaryInk !== undefined || this.level.mirror !== 'none';
      playStampPress(isMulti);
      triggerStampPress();
      this.triggerShake(isMulti ? 6.8 : 5.2, 0.16);
      this.spawnInkDrops(centerPt.x, centerPt.y, isMulti ? 26 : 18, inkColor, 'drop');
      if (tool.secondaryInk) {
        this.spawnInkDrops(centerPt.x, centerPt.y, 14, this.getToolColor(tool.secondaryInk), 'drop');
      }
      if (res.peeledTape) {
        window.setTimeout(() => {
          playTapePeel();
          triggerPeel();
        }, 120);
        this.spawnInkDrops(centerPt.x, centerPt.y, 14, this.level.palette.tapeColor, 'tape');
        this.spawnTag(centerPt.x, centerPt.y - 18, 'TAPE PEELED!', this.level.palette.inkBlack);
      }
    }

    this.emitState();

    // Check poster match!
    if (!this.level.isSandbox && gridsMatch(this.grid, this.level.target)) {
      this.cleared = true;
      const gen = this.levelGeneration;
      const capturedPresses = Math.max(1, this.presses);
      const delay = this.level.isRush ? 140 : 280;
      if (this.clearTimeoutId !== null) {
        window.clearTimeout(this.clearTimeoutId);
      }
      this.clearTimeoutId = window.setTimeout(() => {
        this.clearTimeoutId = null;
        if (gen !== this.levelGeneration) return;
        playPosterComplete();
        triggerSuccess();
        this.triggerShake(8.2, 0.25);
        const cx = this.sheetX + this.sheetSize / 2;
        const cy = this.sheetY + this.sheetSize / 2;
        this.spawnInkDrops(cx, cy, 24, this.level.palette.mixes[1], 'confetti');
        this.spawnInkDrops(cx, cy, 24, this.level.palette.mixes[2], 'confetti');
        this.spawnInkDrops(cx, cy, 24, this.level.palette.mixes[4], 'confetti');
        this.spawnTag(cx, cy, 'PROOF PERFECT ★', this.level.palette.inkBlack);
        this.callbacks.onPosterCleared(capturedPresses);
      }, delay);
      return;
    }

    // Check out of presses
    if (!this.level.isSandbox && this.presses >= this.level.maxPresses && !this.outOfPressesTriggered) {
      this.outOfPressesTriggered = true;
      const gen = this.levelGeneration;
      if (this.outOfPressesTimeoutId !== null) {
        window.clearTimeout(this.outOfPressesTimeoutId);
      }
      this.outOfPressesTimeoutId = window.setTimeout(() => {
        this.outOfPressesTimeoutId = null;
        if (gen !== this.levelGeneration) return;
        if (!this.cleared && this.presses >= this.level.maxPresses) {
          this.callbacks.onOutOfPresses();
        }
      }, 420);
    }
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (e.key === 'r' || e.key === 'R' || e.key === ' ') {
      e.preventDefault();
      this.rotateSelected();
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      this.undo();
    }
  }

  private handleContextMenu(e: MouseEvent): void {
    e.preventDefault();
    this.rotateSelected();
  }

  private handlePointerDown(e: PointerEvent): void {
    if (e.pointerType === 'touch' || e.button !== 0) return;
    unlockAudio();
    const cell = this.clientToGridCell(e.clientX, e.clientY);
    if (!cell) return;
    this.isPointerDown = true;
    this.hoverCell = cell;
  }

  private handlePointerMove(e: PointerEvent): void {
    if (e.pointerType === 'touch') return;
    this.updateHover(e.clientX, e.clientY);
  }

  private handlePointerUp(e: PointerEvent): void {
    if (e.pointerType === 'touch' || !this.isPointerDown) return;
    this.isPointerDown = false;
    const cell = this.clientToGridCell(e.clientX, e.clientY);
    if (cell) {
      this.commitStampAt(cell.col, cell.row);
    }
  }

  private handlePointerLeave(): void {
    if (!this.isPointerDown) {
      this.hoverCell = null;
    }
  }

  private handleTouchStart(e: TouchEvent): void {
    if (this.activeTouchId !== null || e.changedTouches.length === 0) return;
    unlockAudio();
    const t = e.changedTouches[0];
    const cell = this.clientToGridCell(t.clientX, t.clientY);
    if (!cell) return;
    e.preventDefault();
    this.activeTouchId = t.identifier;
    this.isPointerDown = true;
    this.hoverCell = cell;
    playGridHover();
    triggerGridSnap();
  }

  private handleTouchMove(e: TouchEvent): void {
    if (this.activeTouchId === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === this.activeTouchId) {
        e.preventDefault();
        this.updateHover(t.clientX, t.clientY);
        return;
      }
    }
  }

  private handleTouchEnd(e: TouchEvent): void {
    if (this.activeTouchId === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === this.activeTouchId) {
        const cell = this.clientToGridCell(t.clientX, t.clientY);
        this.activeTouchId = null;
        this.isPointerDown = false;
        this.hoverCell = null;
        if (cell) {
          this.commitStampAt(cell.col, cell.row);
        }
        return;
      }
    }
  }

  private cellCenter(col: number, row: number): { x: number; y: number } {
    return {
      x: this.sheetX + this.gridPad + (col + 0.5) * this.cellSize,
      y: this.sheetY + this.gridPad + 5 + (row + 0.5) * this.cellSize,
    };
  }

  private getToolColor(ink: InkChannel): string {
    const p = this.level.palette;
    if (ink === INK_BLEACH) return '#ffffff';
    if (ink === INK_TAPE) return p.tapeColor;
    return p.mixes[ink] ?? p.inkBlack;
  }

  private triggerShake(intensity: number, duration: number): void {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeDuration = duration;
    this.shakeTimer = duration;
  }

  private spawnInkDrops(
    x: number,
    y: number,
    count: number,
    color: string,
    kind: 'drop' | 'confetti' | 'tape'
  ): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = kind === 'confetti' ? 110 + Math.random() * 260 : 70 + Math.random() * 190;
      this.particles.push({
        x: x + (Math.random() - 0.5) * 28,
        y: y + (Math.random() - 0.5) * 28,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - (kind === 'confetti' ? 75 : 20),
        size: kind === 'tape' ? 8 + Math.random() * 6 : kind === 'confetti' ? 5 + Math.random() * 5 : 2.5 + Math.random() * 4.5,
        color,
        life: 0,
        maxLife: kind === 'confetti' ? 0.75 + Math.random() * 0.45 : 0.38 + Math.random() * 0.25,
        kind,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 11,
      });
    }
  }

  private spawnTag(x: number, y: number, text: string, color: string): void {
    this.tags.push({ x, y, text, color, life: 0, maxLife: 0.9 });
  }

  private tick(now: number): void {
    const dt = Math.min(0.035, (now - this.lastTime) / 1000);
    this.lastTime = now;
    this.elapsedTime += dt;

    this.update(dt);
    this.render();
    this.rafId = requestAnimationFrame(this.tick);
  }

  private update(dt: number): void {
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      if (this.shakeTimer === 0) this.shakeIntensity = 0;
    }
    if (this.pressSlamAnim > 0) {
      this.pressSlamAnim = Math.max(0, this.pressSlamAnim - dt * 5.2);
    }
    if (this.pageTurnAnim > 0) {
      this.pageTurnAnim = Math.max(0, this.pageTurnAnim - dt * 2.15);
      if (this.pageTurnAnim === 0) {
        this.prevPageCanvas = null;
      }
    }
    if (this.activeHint) {
      this.activeHint.timer -= dt;
      if (this.activeHint.timer <= 0) this.activeHint = null;
    }
    for (let i = 0; i < this.cellAnim.length; i++) {
      if (this.cellAnim[i] > 0) {
        this.cellAnim[i] = Math.max(0, this.cellAnim[i] - dt * 4.2);
      }
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += (p.kind === 'confetti' ? 280 : 120) * dt;
      p.vx *= Math.pow(0.24, dt);
      p.rot += p.vrot * dt;
    }
    for (let i = this.tags.length - 1; i >= 0; i--) {
      const tg = this.tags[i];
      tg.life += dt;
      tg.y -= dt * 32;
      if (tg.life >= tg.maxLife) this.tags.splice(i, 1);
    }
  }

  private render(): void {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);
    if (!this.level) return;

    this.drawStudioDesk(ctx);

    ctx.save();
    // Apply tactile stamp screen-thump shake
    if (this.shakeTimer > 0 && this.shakeDuration > 0) {
      const prog = this.shakeTimer / this.shakeDuration;
      const mag = this.shakeIntensity * prog * prog;
      ctx.translate((Math.random() * 2 - 1) * mag, (Math.random() * 2 - 1) * mag);
    }

    // Subtle hydraulic stamp press squash around sheet center
    if (this.pressSlamAnim > 0.01) {
      const cx = this.sheetX + this.sheetSize / 2;
      const cy = this.sheetY + this.sheetSize / 2;
      const squash = 1 - Math.sin(this.pressSlamAnim * Math.PI) * 0.022;
      ctx.translate(cx, cy);
      ctx.scale(squash, squash);
      ctx.translate(-cx, -cy);
    }

    this.drawCottonSheet(ctx, true);
    this.drawCells(ctx);
    this.drawMirrorFold(ctx);
    this.drawGhostTargetChips(ctx);
    this.drawHintHighlight(ctx);
    this.drawFtueGuide(ctx);
    this.drawHoverStampPreview(ctx);
    this.drawPageTurnOverlay(ctx);
    this.drawSpiralBinding(ctx);
    this.drawParticles(ctx);
    this.drawTags(ctx);
    ctx.restore();
  }

  private drawStudioDesk(ctx: CanvasRenderingContext2D): void {
    const p = this.level.palette;
    // Warm sunlit wooden/kraft sketchbook desk
    ctx.fillStyle = p.deskBg;
    ctx.fillRect(0, 0, this.width, this.height);

    // Subtle diagonal desk texture lines
    ctx.strokeStyle = 'rgba(43, 38, 35, 0.032)';
    ctx.lineWidth = 1;
    for (let y = 18; y < this.height; y += 24) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(this.width, y);
      ctx.stroke();
    }

    if (this.grainPattern) {
      ctx.fillStyle = this.grainPattern;
      ctx.fillRect(0, 0, this.width, this.height);
    }
  }

  private drawCottonSheet(ctx: CanvasRenderingContext2D, withShadow = true): void {
    const p = this.level.palette;
    const x = this.sheetX;
    const y = this.sheetY;
    const s = this.sheetSize;

    // Stacked notebook paper edges underneath (looks like a thick spiral pad!)
    if (withShadow) {
      ctx.fillStyle = 'rgba(43, 38, 35, 0.18)';
      this.roundRect(ctx, x + 7, y + 9, s, s, 8);
      ctx.fill();

      // Page stack thickness layers
      ctx.fillStyle = '#ede5d2';
      ctx.strokeStyle = p.inkBlack;
      ctx.lineWidth = 1.6;
      this.roundRect(ctx, x + 4, y + 5, s, s, 7);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#f5eedf';
      this.roundRect(ctx, x + 2, y + 2.5, s, s, 7);
      ctx.fill();
      ctx.stroke();
    }

    // Main ruled notebook sheet
    ctx.fillStyle = p.paper;
    this.roundRect(ctx, x, y, s, s, 7);
    ctx.fill();

    // Clipped ruled lines, red margin line, and paper grain
    ctx.save();
    this.roundRect(ctx, x, y, s, s, 7);
    ctx.clip();

    // Classic light-blue notebook horizontal ruled lines
    ctx.strokeStyle = 'rgba(59, 130, 246, 0.16)';
    ctx.lineWidth = 1;
    const lineGap = Math.max(18, Math.round(this.cellSize * 0.34));
    for (let ly = y + 26; ly < y + s - 6; ly += lineGap) {
      ctx.beginPath();
      ctx.moveTo(x, ly);
      ctx.lineTo(x + s, ly);
      ctx.stroke();
    }

    // Classic vertical red notebook margin line
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.24)';
    ctx.lineWidth = 1.4;
    const marginX = x + Math.max(14, Math.round(this.gridPad * 0.72));
    ctx.beginPath();
    ctx.moveTo(marginX, y);
    ctx.lineTo(marginX, y + s);
    ctx.stroke();

    if (this.grainPattern) {
      ctx.fillStyle = this.grainPattern;
      ctx.fillRect(x, y, s, s);
    }

    // Tiny subtle dog-eared page corner fold at bottom-right
    const ear = 14;
    ctx.fillStyle = '#ebe1cd';
    ctx.beginPath();
    ctx.moveTo(x + s - ear, y + s);
    ctx.lineTo(x + s, y + s - ear);
    ctx.lineTo(x + s - ear, y + s - ear);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(43, 38, 35, 0.28)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();

    // Hand-drawn ink border around the notebook page
    ctx.strokeStyle = p.inkBlack;
    ctx.lineWidth = 2.4;
    this.roundRect(ctx, x, y, s, s, 7);
    ctx.stroke();
  }

  private drawSpiralBinding(ctx: CanvasRenderingContext2D): void {
    const p = this.level.palette;
    const x = this.sheetX;
    const y = this.sheetY;
    const s = this.sheetSize;
    const ringCount = 9;
    const step = (s - 40) / (ringCount - 1);

    ctx.save();
    for (let i = 0; i < ringCount; i++) {
      const rx = x + 20 + i * step;
      // Punched paper hole
      ctx.fillStyle = '#6f655a';
      ctx.beginPath();
      ctx.arc(rx, y + 9, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = p.inkBlack;
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Metallic curved wire spiral ring looping over top edge
      ctx.strokeStyle = '#47423e';
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(rx - 2, y + 9);
      ctx.bezierCurveTo(rx - 7, y - 10, rx + 7, y - 10, rx + 2, y + 2);
      ctx.stroke();

      // Highlight glint on wire ring
      ctx.strokeStyle = '#e7e2da';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(rx - 2.5, y - 4);
      ctx.quadraticCurveTo(rx, y - 7.5, rx + 2, y - 3.5);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawPageTurnOverlay(ctx: CanvasRenderingContext2D): void {
    if (this.pageTurnAnim <= 0.005 || !this.prevPageCanvas) return;

    const rawT = 1 - this.pageTurnAnim; // 0 -> 1 as page turns left
    // Smooth cubic ease-in-out
    const progress = rawT < 0.5 ? 4 * rawT * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 3) / 2;

    const x = this.sheetX;
    const y = this.sheetY;
    const s = this.sheetSize;
    const foldX = x + s * (1 - progress);
    const curlW = Math.sin(progress * Math.PI) * s * 0.26;

    // 1. Draw the turning old page clipped to the left of foldX
    if (foldX > x + 1) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(x - 2, y - 2, foldX - x + 2, s + 4);
      ctx.clip();
      ctx.drawImage(this.prevPageCanvas, x, y, s, s);
      ctx.restore();
    }

    // 2. Soft drop shadow cast onto the fresh new page underneath (to the right of foldX)
    const shadowW = Math.max(12, curlW * 0.75);
    ctx.save();
    this.roundRect(ctx, x, y, s, s, 7);
    ctx.clip();
    const shGrad = ctx.createLinearGradient(foldX, 0, foldX + shadowW, 0);
    shGrad.addColorStop(0, 'rgba(35, 28, 22, 0.34)');
    shGrad.addColorStop(1, 'rgba(35, 28, 22, 0)');
    ctx.fillStyle = shGrad;
    ctx.fillRect(foldX, y, shadowW, s);
    ctx.restore();

    // 3. Curved cream paper back-of-page curl flap peeling leftward!
    if (curlW > 2) {
      const flapLeft = Math.max(x - 16, foldX - curlW);
      const flapW = foldX - flapLeft;
      ctx.save();
      ctx.shadowColor = 'rgba(35, 28, 22, 0.28)';
      ctx.shadowBlur = 12;
      ctx.shadowOffsetX = -4;

      const curlGrad = ctx.createLinearGradient(flapLeft, 0, foldX, 0);
      curlGrad.addColorStop(0, '#efe6d4');
      curlGrad.addColorStop(0.55, '#fffdf7');
      curlGrad.addColorStop(1, '#dfd2b8');
      ctx.fillStyle = curlGrad;

      ctx.beginPath();
      ctx.moveTo(foldX, y);
      ctx.quadraticCurveTo(flapLeft + flapW * 0.3, y - 5 * Math.sin(progress * Math.PI), flapLeft, y + 6);
      ctx.lineTo(flapLeft, y + s - 6);
      ctx.quadraticCurveTo(flapLeft + flapW * 0.3, y + s + 5 * Math.sin(progress * Math.PI), foldX, y + s);
      ctx.closePath();
      ctx.fill();

      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(43, 38, 35, 0.55)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();
    }
  }

  /**
   * Draws an authentic multi-stroke wax crayon fill inside a cell!
   */
  private drawCrayonFill(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    cw: number,
    ch: number,
    val: number,
    seed: number,
    alphaScale = 1
  ): void {
    const p = this.level.palette;
    const color = p.mixes[val] ?? p.paper;

    ctx.save();
    this.roundRect(ctx, cx, cy, cw, ch, 5);
    ctx.clip();

    // 1. Soft waxy base tint
    ctx.globalAlpha = 0.78 * alphaScale;
    ctx.fillStyle = color;
    ctx.fillRect(cx + 1, cy + 1, cw - 2, ch - 2);

    // 2. Diagonal hand-colored wax crayon scribble strokes (deterministic per cell!)
    ctx.globalAlpha = 0.92 * alphaScale;
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const stride = Math.max(5.5, cw * 0.13);
    ctx.lineWidth = stride * 0.72;
    ctx.beginPath();
    let k = 0;
    for (let d = -ch + 3; d < cw + ch; d += stride) {
      const wobA = Math.sin(seed * 13.7 + k * 2.1) * 2.2;
      const wobB = Math.cos(seed * 7.3 + k * 3.4) * 2.2;
      const x1 = cx + d + wobA;
      const y1 = cy + 2 + wobB * 0.5;
      const x2 = cx + d - ch * 0.85 - wobB;
      const y2 = cy + ch - 2 + wobA * 0.5;
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      k++;
    }
    ctx.stroke();

    // 3. Subtle layered cross-hatch wax texture when 2+ crayons are blended!
    if (val === 3 || val === 5 || val === 6 || val === 7) {
      ctx.globalAlpha = 0.26 * alphaScale;
      ctx.strokeStyle = val === 3 ? p.mixes[1] : val === 5 ? p.mixes[4] : val === 6 ? p.mixes[2] : p.mixes[3];
      ctx.lineWidth = stride * 0.45;
      ctx.beginPath();
      for (let d = 3; d < cw + ch; d += stride * 1.45) {
        ctx.moveTo(cx + d - ch * 0.7, cy + 2);
        ctx.lineTo(cx + d, cy + ch - 2);
      }
      ctx.stroke();
    }

    // 4. Paper tooth texture showing gently through the wax
    if (this.crayonToothPattern) {
      ctx.globalAlpha = 0.85 * alphaScale;
      ctx.fillStyle = this.crayonToothPattern;
      ctx.fillRect(cx, cy, cw, ch);
    }

    ctx.restore();
  }

  /**
   * Hand-drawn graphite pencil box border (subtle organic wobble!).
   */
  private drawSketchBox(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    seed: number,
    strokeStyle: string,
    lineWidth: number
  ): void {
    const j = (n: number) => Math.sin(seed * 19.3 + n * 5.7) * 1.1;
    ctx.save();
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x + j(1), y + j(2));
    ctx.lineTo(x + w + j(3), y + j(4));
    ctx.lineTo(x + w + j(5), y + h + j(6));
    ctx.lineTo(x + j(7), y + h + j(8));
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }

  private drawCells(ctx: CanvasRenderingContext2D): void {
    const p = this.level.palette;
    const gSize = this.level.gridSize;
    const gx0 = this.sheetX + this.gridPad;
    const gy0 = this.sheetY + this.gridPad + 5;
    const gap = 5;

    for (let r = 0; r < gSize; r++) {
      for (let c = 0; c < gSize; c++) {
        const idx = r * gSize + c;
        const cx = gx0 + c * this.cellSize + gap / 2;
        const cy = gy0 + r * this.cellSize + gap / 2;
        const cw = this.cellSize - gap;
        const ch = this.cellSize - gap;
        const val = this.grid[idx];
        const anim = this.cellAnim[idx] ?? 0;

        ctx.save();
        if (anim > 0.01) {
          const pop = 1 + Math.sin(anim * Math.PI) * 0.085;
          ctx.translate(cx + cw / 2, cy + ch / 2);
          ctx.scale(pop, pop);
          ctx.translate(-(cx + cw / 2), -(cy + ch / 2));
        }

        if (this.level.fixedMask[idx]) {
          // Hand-cut kraft tape / crossed-out notebook cutout!
          ctx.fillStyle = p.stencilColor;
          this.roundRect(ctx, cx, cy, cw, ch, 4);
          ctx.fill();

          ctx.strokeStyle = 'rgba(43, 38, 35, 0.38)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(cx + 6, cy + 6);
          ctx.lineTo(cx + cw - 6, cy + ch - 6);
          ctx.moveTo(cx + cw - 6, cy + 6);
          ctx.lineTo(cx + 6, cy + ch - 6);
          ctx.stroke();

          this.drawSketchBox(ctx, cx, cy, cw, ch, idx + 7, p.inkBlack, 1.8);
        } else {
          if (val > 0) {
            this.drawCrayonFill(ctx, cx, cy, cw, ch, val, idx + this.level.levelNumber * 31, 1);
          }

          // Hand-sketched graphite pencil grid cell outline
          this.drawSketchBox(
            ctx,
            cx,
            cy,
            cw,
            ch,
            idx + 1,
            val > 0 ? 'rgba(43, 38, 35, 0.55)' : 'rgba(43, 38, 35, 0.24)',
            val > 0 ? 1.7 : 1.2
          );

          // Peelable Washi / Masking Tape Strip overlay!
          if (this.tape[idx]) {
            ctx.fillStyle = 'rgba(237, 212, 152, 0.9)';
            ctx.fillRect(cx + 3, cy + 3, cw - 6, ch - 6);
            this.drawSketchBox(ctx, cx + 3, cy + 3, cw - 6, ch - 6, idx + 99, p.inkBlack, 1.4);
            ctx.fillStyle = p.inkBlack;
            ctx.font = '700 11px "Patrick Hand", "Comic Sans MS", cursive';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('TAPE', cx + cw / 2, cy + ch / 2 + 0.5);
          }
        }
        ctx.restore();
      }
    }
  }

  private drawMirrorFold(ctx: CanvasRenderingContext2D): void {
    if (this.level.mirror === 'none') return;
    const p = this.level.palette;
    const cx = this.sheetX + this.sheetSize / 2;
    const cy = this.sheetY + this.sheetSize / 2;

    ctx.save();
    ctx.strokeStyle = p.mixes[2]; // Riso Pink fold crease
    ctx.lineWidth = 2.4;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    if (this.level.mirror === 'vertical') {
      ctx.moveTo(cx, this.sheetY + 8);
      ctx.lineTo(cx, this.sheetY + this.sheetSize - 8);
    } else {
      ctx.moveTo(this.sheetX + 8, cy);
      ctx.lineTo(this.sheetX + this.sheetSize - 8, cy);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // Small fold badge at edge
    ctx.fillStyle = p.mixes[2];
    const badgeText = this.level.mirror === 'vertical' ? '◀ ∥ MIRROR ▶' : '▲ ═ MIRROR ▼';
    ctx.font = '900 9.5px Inter, system-ui, sans-serif';
    const tw = ctx.measureText(badgeText).width + 12;
    const bx = this.level.mirror === 'vertical' ? cx - tw / 2 : this.sheetX + this.sheetSize - tw - 10;
    const by = this.level.mirror === 'vertical' ? this.sheetY - 10 : cy - 9;
    this.roundRect(ctx, bx, by, tw, 18, 5);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeText, bx + tw / 2, by + 9.5);
    ctx.restore();
  }

  private drawGhostTargetChips(ctx: CanvasRenderingContext2D): void {
    if (!this.showGhostOverlay || this.level.isSandbox) return;
    const p = this.level.palette;
    const gSize = this.level.gridSize;
    const gx0 = this.sheetX + this.gridPad;
    const gy0 = this.sheetY + this.gridPad + 5;

    for (let r = 0; r < gSize; r++) {
      for (let c = 0; c < gSize; c++) {
        const idx = r * gSize + c;
        if (this.level.fixedMask[idx]) continue;
        if (this.grid[idx] === this.level.target[idx]) continue;
        const cx = gx0 + c * this.cellSize + this.cellSize / 2;
        const cy = gy0 + r * this.cellSize + this.cellSize / 2;
        const targetColor = p.mixes[this.level.target[idx]] ?? p.paper;

        ctx.save();
        ctx.fillStyle = targetColor;
        ctx.strokeStyle = p.inkBlack;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, this.cellSize * 0.22, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  private drawHintHighlight(ctx: CanvasRenderingContext2D): void {
    if (!this.activeHint) return;
    const tool = this.level.tools[this.activeHint.toolIndex];
    if (!tool) return;
    const footprint = getStampFootprint(
      tool,
      this.activeHint.col,
      this.activeHint.row,
      this.activeHint.rot,
      this.level.gridSize,
      this.level.mirror
    );
    const gx0 = this.sheetX + this.gridPad;
    const gy0 = this.sheetY + this.gridPad + 5;
    const pulse = 0.55 + 0.45 * Math.sin(this.elapsedTime * 7);

    ctx.save();
    ctx.strokeStyle = this.level.palette.inkBlack;
    ctx.lineWidth = 3.2;
    ctx.setLineDash([6, 4]);
    ctx.lineDashOffset = -this.elapsedTime * 28;
    for (const f of footprint) {
      const x = gx0 + f.col * this.cellSize + 3;
      const y = gy0 + f.row * this.cellSize + 3;
      const w = this.cellSize - 6;
      ctx.fillStyle = `rgba(255, 210, 0, ${0.24 * pulse})`;
      this.roundRect(ctx, x, y, w, w, 6);
      ctx.fill();
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.restore();
  }

  private drawHoverStampPreview(ctx: CanvasRenderingContext2D): void {
    if (!this.hoverCell || this.cleared) return;
    const tool = this.level.tools[this.selectedToolIndex];
    if (!tool) return;

    const clamped = clampAnchorToSheet(
      tool.shape,
      this.hoverCell.col,
      this.hoverCell.row,
      this.rotation,
      this.level.gridSize
    );

    const preview = applyStampToSheet(
      this.grid,
      this.tape,
      this.level.fixedMask,
      this.level.gridSize,
      tool,
      clamped.col,
      clamped.row,
      this.rotation,
      this.level.mirror
    );
    const footprint = getStampFootprint(
      tool,
      clamped.col,
      clamped.row,
      this.rotation,
      this.level.gridSize,
      this.level.mirror
    );

    const p = this.level.palette;
    const gx0 = this.sheetX + this.gridPad;
    const gy0 = this.sheetY + this.gridPad + 5;
    const seen = new Set<number>();

    ctx.save();
    for (const f of footprint) {
      const idx = f.row * this.level.gridSize + f.col;
      if (seen.has(idx)) continue;
      seen.add(idx);

      const x = gx0 + f.col * this.cellSize + 2.5;
      const y = gy0 + f.row * this.cellSize + 2.5;
      const w = this.cellSize - 5;

      if (this.level.fixedMask[idx]) continue;

      if (tool.ink === INK_TAPE) {
        ctx.fillStyle = 'rgba(237, 212, 152, 0.72)';
        ctx.fillRect(x, y, w, w);
      } else {
        const resVal = preview.nextGrid[idx];
        if (resVal > 0) {
          this.drawCrayonFill(ctx, x, y, w, w, resVal, idx + 41, 0.82);
        } else {
          ctx.fillStyle = 'rgba(252, 248, 238, 0.86)';
          ctx.fillRect(x, y, w, w);
        }
      }

      // Sketchy dashed pencil preview outline
      ctx.strokeStyle = p.inkBlack;
      ctx.lineWidth = 2.4;
      ctx.setLineDash([5, 3]);
      this.roundRect(ctx, x, y, w, w, 4);
      ctx.stroke();
      ctx.setLineDash([]);

      // Crisp match check dot when preview matches Target!
      if (!this.level.isSandbox && tool.ink !== INK_TAPE && preview.nextGrid[idx] === this.level.target[idx]) {
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = p.inkBlack;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(x + w - 8, y + 8, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private drawParticles(ctx: CanvasRenderingContext2D): void {
    for (const p of this.particles) {
      const alpha = Math.max(0, 1 - p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      if (p.kind === 'drop') {
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'tape') {
        ctx.fillRect(-p.size, -p.size * 0.4, p.size * 2, p.size * 0.8);
        ctx.strokeStyle = this.level.palette.inkBlack;
        ctx.lineWidth = 1;
        ctx.strokeRect(-p.size, -p.size * 0.4, p.size * 2, p.size * 0.8);
      } else {
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.65);
      }
      ctx.restore();
    }
  }

  private drawTags(ctx: CanvasRenderingContext2D): void {
    for (const tg of this.tags) {
      const t = tg.life / tg.maxLife;
      const alpha = t < 0.2 ? t / 0.2 : 1 - (t - 0.2) / 0.8;
      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.font = '700 18px "Patrick Hand", "Caveat", "Comic Sans MS", cursive';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = tg.color;
      ctx.lineWidth = 4;
      ctx.strokeText(tg.text, tg.x, tg.y);
      ctx.fillText(tg.text, tg.x, tg.y);
      ctx.restore();
    }
  }

  private drawFtueGuide(ctx: CanvasRenderingContext2D): void {
    if (!this.level || this.cleared || this.activeHint || this.pageTurnAnim > 0.05) return;
    const guide = this.getFtueGuidance();
    if (!guide.active) return;

    const bob = Math.sin(this.elapsedTime * 4) * 2.5;
    const sheetMidX = this.sheetX + this.sheetSize / 2;
    const bottomNoteY = this.sheetY + this.sheetSize - 20 + bob * 0.5;

    if (guide.needsUndo || !guide.step) {
      this.drawFtueStickyNote(ctx, sheetMidX, bottomNoteY, 'TAP ↶ UNDO BELOW ↓');
      return;
    }

    const step = guide.step;
    const stepIdx = guide.stepIndex;
    const tool = this.level.tools[step.toolIndex];
    if (!tool) return;

    // If the player needs to pick the next stamp tool first, show a sticky note pointing down to the tray!
    if (this.selectedToolIndex !== step.toolIndex) {
      const label =
        this.level.levelNumber === 1
          ? `2. PICK ${tool.label.split(' ')[0]} BELOW ↓`
          : `PICK ${tool.label.split(' ')[0]} BAR BELOW ↓`;
      this.drawFtueStickyNote(ctx, sheetMidX, bottomNoteY, label);
      return;
    }

    // On Page 02 Step 2, if Yellow bar is still horizontal, guide the player to tap Rotate!
    if (this.level.levelNumber === 2 && stepIdx === 1 && this.rotation % 2 !== step.rot % 2) {
      this.drawFtueStickyNote(ctx, sheetMidX, bottomNoteY, 'TAP ↻ ROTATE BELOW ↓');
      return;
    }

    // Compute exact clamped anchor cell so tapping where the hand points stamps the EXACT solution!
    const anchor = clampAnchorToSheet(tool.shape, step.col, step.row, step.rot, this.level.gridSize);
    const footprint = getStampFootprint(
      tool,
      anchor.col,
      anchor.row,
      step.rot,
      this.level.gridSize,
      this.level.mirror
    );
    const gx0 = this.sheetX + this.gridPad;
    const gy0 = this.sheetY + this.gridPad + 5;
    const p = this.level.palette;
    const accent = this.getToolColor(tool.ink);
    const pulse = 0.5 + 0.5 * Math.sin(this.elapsedTime * 5.2);

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;

    ctx.save();
    for (const f of footprint) {
      const x = gx0 + f.col * this.cellSize + 3;
      const y = gy0 + f.row * this.cellSize + 3;
      const w = this.cellSize - 6;
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x + w);

      ctx.globalAlpha = 0.16 + pulse * 0.12;
      ctx.fillStyle = accent;
      this.roundRect(ctx, x, y, w, w, 6);
      ctx.fill();

      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = p.inkBlack;
      ctx.lineWidth = 2.6;
      ctx.setLineDash([6, 4]);
      ctx.lineDashOffset = -this.elapsedTime * 22;
      this.roundRect(ctx, x, y, w, w, 6);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.restore();

    if (!Number.isFinite(minX)) return;
    const blockMidX = (minX + maxX) / 2;
    const tapPt = this.cellCenter(anchor.col, anchor.row);

    // Sticky-note callout cleanly above the highlighted block
    let noteText = '1. TAP THIS CELL TO STAMP';
    if (this.level.levelNumber === 1 && stepIdx === 1) {
      noteText = 'TAP CELL TO MIX GREEN!';
    } else if (this.level.levelNumber === 2 && stepIdx === 0) {
      noteText = '1. STAMP PINK BAR';
    } else if (this.level.levelNumber === 2 && stepIdx === 1) {
      noteText = 'STAMP TO MIX ORANGE!';
    }
    const noteY = Math.max(this.sheetY + 26, minY - 22 + bob * 0.6);
    this.drawFtueStickyNote(ctx, blockMidX, noteY, noteText);

    // Animated crisp tap hand right on the CENTER of the anchor cell (never on the 4-cell seam!)
    const ftueT = Math.max(0, this.elapsedTime - this.ftueStartTime);
    const cycle = (ftueT % 1.5) / 1.5;
    const pressed = cycle >= 0.25 && cycle <= 0.55;
    const liftY = pressed ? 0 : cycle < 0.25 ? (1 - cycle / 0.25) * 12 : Math.min(1, (cycle - 0.55) / 0.28) * 12;
    const alpha = cycle > 0.86 ? 1 - (cycle - 0.86) / 0.14 : Math.min(1, cycle / 0.14);

    if (cycle >= 0.28 && cycle <= 0.86) {
      const rp = (cycle - 0.28) / 0.58;
      ctx.save();
      ctx.strokeStyle = p.inkBlack;
      ctx.lineWidth = 2.2 * (1 - rp * 0.4);
      ctx.globalAlpha = (1 - rp) * 0.65;
      ctx.beginPath();
      ctx.arc(tapPt.x, tapPt.y, 7 + rp * 20, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    this.drawFtueHand(ctx, tapPt.x, tapPt.y - liftY, alpha, pressed);
  }

  private drawFtueStickyNote(ctx: CanvasRenderingContext2D, cx: number, cy: number, text: string): void {
    const p = this.level.palette;
    ctx.save();
    ctx.font = '700 13px "Patrick Hand", "Caveat", Inter, sans-serif';
    const w = ctx.measureText(text).width + 20;
    const h = 24;
    const clampedCx = Math.max(
      this.sheetX + w / 2 + 10,
      Math.min(this.sheetX + this.sheetSize - w / 2 - 10, cx)
    );
    const x = clampedCx - w / 2;
    const y = cy - h / 2;

    // Warm hand-drawn sticky note shadow + card
    ctx.fillStyle = 'rgba(43, 38, 35, 0.28)';
    this.roundRect(ctx, x + 2.5, y + 3, w, h, 7);
    ctx.fill();

    ctx.fillStyle = '#fff2a6';
    ctx.strokeStyle = p.inkBlack;
    ctx.lineWidth = 2;
    this.roundRect(ctx, x, y, w, h, 7);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = p.inkBlack;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, clampedCx, cy + 0.5);
    ctx.restore();
  }

  private drawFtueHand(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    alpha: number,
    pressed: boolean
  ): void {
    if (alpha <= 0.02) return;
    const ink = this.level.palette.inkBlack;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);

    const ringR = pressed ? 10 : 14;
    ctx.fillStyle = pressed ? 'rgba(255, 242, 166, 0.72)' : 'rgba(255, 242, 166, 0.35)';
    ctx.strokeStyle = ink;
    ctx.lineWidth = pressed ? 2.2 : 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, ringR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const scale = pressed ? 0.92 : 1.02;
    ctx.save();
    ctx.translate(4, 5);
    ctx.scale(scale, scale);
    ctx.shadowColor = 'rgba(43, 38, 35, 0.35)';
    ctx.shadowBlur = 6;
    ctx.shadowOffsetY = 3;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.0;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    ctx.beginPath();
    ctx.moveTo(0, -3);
    ctx.lineTo(5, 11);
    ctx.lineTo(9, 9);
    ctx.lineTo(13, 14);
    ctx.lineTo(17, 13);
    ctx.lineTo(19, 20);
    ctx.quadraticCurveTo(18, 28, 9, 29);
    ctx.quadraticCurveTo(1, 29, -3, 22);
    ctx.lineTo(-8, 13);
    ctx.quadraticCurveTo(-9, 10, -5, 9);
    ctx.lineTo(-2, 12);
    ctx.lineTo(-4, -1);
    ctx.quadraticCurveTo(-4, -4, -1, -4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  private roundRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number
  ): void {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }
}

/**
 * Helper to draw a crisp miniature Risograph Target Poster preview into a small <canvas> thumbnail!
 */
export function renderTargetThumbnail(canvas: HTMLCanvasElement, level: ChromaPosterLevel): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cssSize = 76;
  canvas.width = cssSize * dpr;
  canvas.height = cssSize * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const p = level.palette;
  ctx.fillStyle = p.paper;
  ctx.fillRect(0, 0, cssSize, cssSize);

  // Faint mini notebook rules
  ctx.strokeStyle = 'rgba(59, 130, 246, 0.16)';
  ctx.lineWidth = 0.7;
  for (let ly = 12; ly < cssSize; ly += 10) {
    ctx.beginPath();
    ctx.moveTo(0, ly);
    ctx.lineTo(cssSize, ly);
    ctx.stroke();
  }

  const pad = 6;
  const cell = (cssSize - pad * 2) / level.gridSize;
  for (let r = 0; r < level.gridSize; r++) {
    for (let c = 0; c < level.gridSize; c++) {
      const idx = r * level.gridSize + c;
      const x = pad + c * cell + 1;
      const y = pad + r * cell + 1;
      const w = cell - 2;
      if (level.fixedMask[idx]) {
        ctx.fillStyle = p.stencilColor;
        ctx.fillRect(x, y, w, w);
        ctx.strokeStyle = 'rgba(43, 38, 35, 0.45)';
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.moveTo(x + 1.5, y + 1.5);
        ctx.lineTo(x + w - 1.5, y + w - 1.5);
        ctx.moveTo(x + w - 1.5, y + 1.5);
        ctx.lineTo(x + 1.5, y + w - 1.5);
        ctx.stroke();
      } else {
        const val = level.target[idx];
        if (val > 0) {
          const col = p.mixes[val] ?? p.paper;
          ctx.save();
          ctx.beginPath();
          ctx.rect(x, y, w, w);
          ctx.clip();
          ctx.globalAlpha = 0.72;
          ctx.fillStyle = col;
          ctx.fillRect(x, y, w, w);
          // Mini diagonal wax crayon strokes
          ctx.globalAlpha = 0.95;
          ctx.strokeStyle = col;
          ctx.lineWidth = Math.max(1.8, w * 0.18);
          ctx.beginPath();
          for (let d = -w; d < w * 2; d += Math.max(2.6, w * 0.26)) {
            ctx.moveTo(x + d, y);
            ctx.lineTo(x + d - w * 0.7, y + w);
          }
          ctx.stroke();
          ctx.restore();
        }
        ctx.strokeStyle = val > 0 ? 'rgba(43, 38, 35, 0.4)' : 'rgba(43, 38, 35, 0.16)';
        ctx.lineWidth = 0.7;
        ctx.strokeRect(x, y, w, w);
      }
    }
  }
}
