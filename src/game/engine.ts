import {
  playBleachFizz,
  playBlockRotate,
  playGridHover,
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

  constructor(canvas: HTMLCanvasElement, callbacks: PressEngineCallbacks) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D Canvas context unavailable');
    this.ctx = ctx;
    this.callbacks = callbacks;

    this.grainPattern = this.buildPaperGrainPattern();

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
    for (let i = 0; i < 420; i++) {
      const x = Math.random() * 96;
      const y = Math.random() * 96;
      const dark = Math.random() < 0.55;
      octx.fillStyle = dark ? 'rgba(24, 20, 14, 0.032)' : 'rgba(255, 255, 255, 0.05)';
      octx.fillRect(x, y, 1.5, 1.5);
    }
    return this.ctx.createPattern(off, 'repeat');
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

  public loadLevel(level: ChromaPosterLevel): void {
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

  public triggerHint(): boolean {
    if (!this.level || this.cleared || this.level.isSandbox || this.level.solution.length === 0) {
      return false;
    }
    // Determine which solution step to highlight next (if player made 0 presses -> step 0, else next matching step)
    const stepIdx = Math.min(this.presses, this.level.solution.length - 1);
    const step = this.level.solution[stepIdx];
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
    const topSpace = isSandbox ? 116 : isRush ? 186 : 162;
    const bottomSpace = 172;
    const availW = Math.min(this.width - 30, 386);
    const availH = Math.max(200, this.height - topSpace - bottomSpace);
    this.sheetSize = Math.round(Math.min(availW, availH));
    this.sheetX = Math.round((this.width - this.sheetSize) / 2);
    this.sheetY = Math.round(topSpace + (availH - this.sheetSize) / 2);
    this.gridPad = Math.max(12, Math.round(this.sheetSize * 0.052));
    const gSize = this.level?.gridSize ?? 4;
    this.cellSize = (this.sheetSize - this.gridPad * 2) / gSize;
  }

  private clientToGridCell(clientX: number, clientY: number): { col: number; row: number } | null {
    if (!this.level) return null;
    const tool = this.level.tools[this.selectedToolIndex];
    if (!tool) return null;

    const rect = this.canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const gx = x - (this.sheetX + this.gridPad);
    const gy = y - (this.sheetY + this.gridPad);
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
      const delay = this.level.isRush ? 140 : 280;
      window.setTimeout(() => {
        playPosterComplete();
        triggerSuccess();
        this.triggerShake(8.2, 0.25);
        const cx = this.sheetX + this.sheetSize / 2;
        const cy = this.sheetY + this.sheetSize / 2;
        this.spawnInkDrops(cx, cy, 24, this.level.palette.mixes[1], 'confetti');
        this.spawnInkDrops(cx, cy, 24, this.level.palette.mixes[2], 'confetti');
        this.spawnInkDrops(cx, cy, 24, this.level.palette.mixes[4], 'confetti');
        this.spawnTag(cx, cy, 'PROOF PERFECT ★', this.level.palette.inkBlack);
        this.callbacks.onPosterCleared(this.presses);
      }, delay);
      return;
    }

    // Check out of presses
    if (!this.level.isSandbox && this.presses >= this.level.maxPresses && !this.outOfPressesTriggered) {
      this.outOfPressesTriggered = true;
      window.setTimeout(() => {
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
      y: this.sheetY + this.gridPad + (row + 0.5) * this.cellSize,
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

    this.drawCottonSheet(ctx);
    this.drawCells(ctx);
    this.drawMirrorFold(ctx);
    this.drawGhostTargetChips(ctx);
    this.drawHintHighlight(ctx);
    this.drawHoverStampPreview(ctx);
    this.drawParticles(ctx);
    this.drawTags(ctx);
    ctx.restore();
  }

  private drawStudioDesk(ctx: CanvasRenderingContext2D): void {
    const p = this.level.palette;
    ctx.fillStyle = p.deskBg;
    ctx.fillRect(0, 0, this.width, this.height);

    // Subtle architectural drafting mat dot grid
    ctx.fillStyle = 'rgba(24, 22, 20, 0.08)';
    const gap = 26;
    for (let x = gap; x < this.width; x += gap) {
      for (let y = gap; y < this.height; y += gap) {
        ctx.fillRect(x, y, 1.4, 1.4);
      }
    }

    if (this.grainPattern) {
      ctx.fillStyle = this.grainPattern;
      ctx.fillRect(0, 0, this.width, this.height);
    }
  }

  private drawCottonSheet(ctx: CanvasRenderingContext2D): void {
    const p = this.level.palette;
    const x = this.sheetX;
    const y = this.sheetY;
    const s = this.sheetSize;

    // Neo-brutalist Risograph hard-offset studio shadow
    ctx.fillStyle = p.inkBlack;
    this.roundRect(ctx, x + 7, y + 7, s, s, 10);
    ctx.fill();

    // Thick cotton rag paper card
    ctx.fillStyle = p.paper;
    this.roundRect(ctx, x, y, s, s, 10);
    ctx.fill();

    if (this.grainPattern) {
      ctx.save();
      this.roundRect(ctx, x, y, s, s, 10);
      ctx.clip();
      ctx.fillStyle = this.grainPattern;
      ctx.fillRect(x, y, s, s);
      ctx.restore();
    }

    ctx.strokeStyle = p.inkBlack;
    ctx.lineWidth = 2.6;
    this.roundRect(ctx, x, y, s, s, 10);
    ctx.stroke();

    // Authentic Risograph printer registration crop marks at the 4 corners
    ctx.strokeStyle = 'rgba(24, 23, 21, 0.35)';
    ctx.lineWidth = 1.2;
    const m = 6;
    const len = 8;
    const corners = [
      [x + m, y + m, 1, 1],
      [x + s - m, y + m, -1, 1],
      [x + m, y + s - m, 1, -1],
      [x + s - m, y + s - m, -1, -1],
    ];
    for (const [cx, cy, dx, dy] of corners) {
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + dx * len, cy);
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx, cy + dy * len);
      ctx.stroke();
    }

    // Tiny CMY ink registration swatches at top-right margin
    const swColors = [p.mixes[1], p.mixes[2], p.mixes[4]];
    swColors.forEach((col, i) => {
      ctx.fillStyle = col;
      ctx.fillRect(x + s - 46 + i * 10, y + 5, 6, 4);
    });
  }

  private drawCells(ctx: CanvasRenderingContext2D): void {
    const p = this.level.palette;
    const gSize = this.level.gridSize;
    const gx0 = this.sheetX + this.gridPad;
    const gy0 = this.sheetY + this.gridPad;
    const gap = 4;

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
        // Bouncy wet-ink soak bloom on freshly stamped cells
        if (anim > 0.01) {
          const pop = 1 + Math.sin(anim * Math.PI) * 0.08;
          ctx.translate(cx + cw / 2, cy + ch / 2);
          ctx.scale(pop, pop);
          ctx.translate(-(cx + cw / 2), -(cy + ch / 2));
        }

        if (this.level.fixedMask[idx]) {
          // Fixed Kraft Paper Stencil Cutout
          ctx.fillStyle = p.stencilColor;
          this.roundRect(ctx, cx, cy, cw, ch, 6);
          ctx.fill();

          ctx.save();
          this.roundRect(ctx, cx, cy, cw, ch, 6);
          ctx.clip();
          ctx.strokeStyle = 'rgba(24, 23, 21, 0.22)';
          ctx.lineWidth = 2.2;
          for (let d = -ch; d < cw + ch; d += 10) {
            ctx.beginPath();
            ctx.moveTo(cx + d, cy);
            ctx.lineTo(cx + d - ch, cy + ch);
            ctx.stroke();
          }
          ctx.restore();

          ctx.strokeStyle = p.inkBlack;
          ctx.lineWidth = 1.6;
          this.roundRect(ctx, cx, cy, cw, ch, 6);
          ctx.stroke();
        } else {
          // Risograph Ink Cell
          ctx.fillStyle = p.mixes[val] ?? p.paper;
          this.roundRect(ctx, cx, cy, cw, ch, 6);
          ctx.fill();

          // Subtle Risograph halftone dot texture inside inked cells
          if (val > 0) {
            ctx.save();
            this.roundRect(ctx, cx, cy, cw, ch, 6);
            ctx.clip();
            ctx.fillStyle = val === 7 ? 'rgba(255,255,255,0.08)' : 'rgba(24, 20, 18, 0.08)';
            const dotStep = 8;
            for (let dx = 4; dx < cw; dx += dotStep) {
              for (let dy = 4; dy < ch; dy += dotStep) {
                ctx.beginPath();
                ctx.arc(cx + dx, cy + dy, 1.15, 0, Math.PI * 2);
                ctx.fill();
              }
            }
            ctx.restore();
          }

          ctx.strokeStyle = val > 0 ? 'rgba(24, 23, 21, 0.26)' : 'rgba(24, 23, 21, 0.14)';
          ctx.lineWidth = val > 0 ? 1.5 : 1.1;
          this.roundRect(ctx, cx, cy, cw, ch, 6);
          ctx.stroke();

          // Peelable Masking Tape Strip overlay!
          if (this.tape[idx]) {
            ctx.fillStyle = 'rgba(233, 200, 139, 0.88)';
            this.roundRect(ctx, cx + 3, cy + 3, cw - 6, ch - 6, 4);
            ctx.fill();
            ctx.strokeStyle = p.inkBlack;
            ctx.lineWidth = 1.4;
            ctx.setLineDash([4, 3]);
            this.roundRect(ctx, cx + 3, cy + 3, cw - 6, ch - 6, 4);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.fillStyle = p.inkBlack;
            ctx.font = '800 9px Inter, system-ui, sans-serif';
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
    const gy0 = this.sheetY + this.gridPad;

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
    const gy0 = this.sheetY + this.gridPad;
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
    const gy0 = this.sheetY + this.gridPad;
    const seen = new Set<number>();

    ctx.save();
    for (const f of footprint) {
      const idx = f.row * this.level.gridSize + f.col;
      if (seen.has(idx)) continue;
      seen.add(idx);

      const x = gx0 + f.col * this.cellSize + 2;
      const y = gy0 + f.row * this.cellSize + 2;
      const w = this.cellSize - 4;

      if (this.level.fixedMask[idx]) continue;

      if (tool.ink === INK_TAPE) {
        ctx.fillStyle = 'rgba(233, 200, 139, 0.7)';
      } else {
        const resVal = preview.nextGrid[idx];
        ctx.fillStyle = p.mixes[resVal] ?? p.paper;
      }

      ctx.globalAlpha = 0.84;
      this.roundRect(ctx, x, y, w, w, 6);
      ctx.fill();

      // Bold wooden-stamp registration outline
      ctx.globalAlpha = 1;
      ctx.strokeStyle = p.inkBlack;
      ctx.lineWidth = 2.6;
      this.roundRect(ctx, x, y, w, w, 6);
      ctx.stroke();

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
      ctx.font = '900 13px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = tg.color;
      ctx.lineWidth = 4;
      ctx.strokeText(tg.text, tg.x, tg.y);
      ctx.fillText(tg.text, tg.x, tg.y);
      ctx.restore();
    }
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
  const cssSize = 72;
  canvas.width = cssSize * dpr;
  canvas.height = cssSize * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const p = level.palette;
  ctx.fillStyle = p.paper;
  ctx.fillRect(0, 0, cssSize, cssSize);

  const pad = 5;
  const cell = (cssSize - pad * 2) / level.gridSize;
  for (let r = 0; r < level.gridSize; r++) {
    for (let c = 0; c < level.gridSize; c++) {
      const idx = r * level.gridSize + c;
      const x = pad + c * cell + 0.8;
      const y = pad + r * cell + 0.8;
      const w = cell - 1.6;
      if (level.fixedMask[idx]) {
        ctx.fillStyle = p.stencilColor;
        ctx.fillRect(x, y, w, w);
        ctx.strokeStyle = 'rgba(24,23,21,0.35)';
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.moveTo(x, y + w);
        ctx.lineTo(x + w, y);
        ctx.stroke();
      } else {
        ctx.fillStyle = p.mixes[level.target[idx]] ?? p.paper;
        ctx.fillRect(x, y, w, w);
        if (level.target[idx] === 0) {
          ctx.strokeStyle = 'rgba(24,23,21,0.12)';
          ctx.lineWidth = 0.6;
          ctx.strokeRect(x, y, w, w);
        }
      }
    }
  }
}
