import './style.css';
import { ChromaPressEngine, renderTargetThumbnail } from './game/engine';
import {
  computeStars,
  getChromaPosterLevel,
  getDailyPosterLevel,
  getFreePressSandbox,
  getPressRushPoster,
  getRotatedOffsets,
  INK_BLEACH,
  INK_TAPE,
  TOTAL_HANDCRAFTED_POSTERS,
  type ChromaPosterLevel,
  type MirrorMode,
  type StampShapeId,
  type StampTool,
} from './game/levels';
import { getRisoPaletteForLevel, RISO_PALETTES } from './game/palettes';
import {
  getTodayKey,
  getTotalStars,
  loadSave,
  persistSave,
  recordDailyWin,
  recordPosterWin,
  recordRushScore,
  type SaveData,
} from './game/storage';
import {
  canAccessOnlineFeature,
  initAds,
  maybeShowInterstitialAfterLevel,
  setAdsMuted,
  showRewarded,
} from './services/ads';
import {
  isSoundEnabled,
  playRushTick,
  playStarChime,
  playUiTap,
  setSoundEnabled,
  unlockAudio,
} from './services/audio';
import { isHapticsEnabled, setHapticsEnabled, triggerUiTap } from './services/haptics';
import { isMusicEnabled, setMusicEnabled, startStudioMusic } from './services/music';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const targetThumbEl = document.getElementById('target-thumb') as HTMLCanvasElement;
const targetStripEl = document.getElementById('target-strip') as HTMLElement;
const btnPeekTarget = document.getElementById('btn-peek-target') as HTMLButtonElement;
const peekLabelEl = document.getElementById('peek-label') as HTMLElement;
const levelBadgeEl = document.getElementById('level-badge') as HTMLElement;
const levelSubtitleEl = document.getElementById('level-subtitle') as HTMLElement;
const matchSealEl = document.getElementById('match-seal') as HTMLElement;
const matchLabelEl = document.getElementById('match-label') as HTMLElement;
const inkPipsEl = document.getElementById('ink-pips') as HTMLElement;
const pressesChipEl = document.getElementById('presses-chip') as HTMLElement;
const statusPillEl = document.getElementById('status-pill') as HTMLElement;
const stampTrayEl = document.getElementById('stamp-tray') as HTMLElement;
const btnRotate = document.getElementById('btn-rotate') as HTMLButtonElement;
const rotDegEl = document.getElementById('rot-deg') as HTMLElement;

const rushBarEl = document.getElementById('rush-bar') as HTMLElement;
const rushTimerEl = document.getElementById('rush-timer') as HTMLElement;
const rushScoreEl = document.getElementById('rush-score') as HTMLElement;
const rushComboEl = document.getElementById('rush-combo') as HTMLElement;
const btnRushSkip = document.getElementById('btn-rush-skip') as HTMLButtonElement;

const sandboxBarEl = document.getElementById('sandbox-bar') as HTMLElement;
const btnSbMirror = document.getElementById('btn-sb-mirror') as HTMLButtonElement;
const btnSbShape = document.getElementById('btn-sb-shape') as HTMLButtonElement;
const btnSbClear = document.getElementById('btn-sb-clear') as HTMLButtonElement;

const btnStudioMenu = document.getElementById('btn-studio-menu') as HTMLButtonElement;
const btnLevelHeader = document.getElementById('btn-level-header') as HTMLButtonElement;
const btnUndo = document.getElementById('btn-undo') as HTMLButtonElement;
const btnReset = document.getElementById('btn-reset') as HTMLButtonElement;
const btnHint = document.getElementById('btn-hint') as HTMLButtonElement;

const btnLevels = document.getElementById('btn-levels') as HTMLButtonElement;
const btnRush = document.getElementById('btn-rush') as HTMLButtonElement;
const btnDaily = document.getElementById('btn-daily') as HTMLButtonElement;
const dailyBtnLabel = document.getElementById('daily-btn-label') as HTMLElement;
const btnSandbox = document.getElementById('btn-sandbox') as HTMLButtonElement;

const victoryOverlayEl = document.getElementById('victory-overlay') as HTMLElement;
const victoryKickerEl = document.getElementById('victory-kicker') as HTMLElement;
const victoryStarsEl = document.getElementById('victory-stars') as HTMLElement;
const victoryTitleEl = document.getElementById('victory-title') as HTMLElement;
const victoryStatsEl = document.getElementById('victory-stats') as HTMLElement;
const btnReplay = document.getElementById('btn-replay') as HTMLButtonElement;
const btnNext = document.getElementById('btn-next') as HTMLButtonElement;

const sheetOverlayEl = document.getElementById('sheet-overlay') as HTMLElement;
const sheetTitleEl = document.getElementById('sheet-title') as HTMLElement;
const sheetBodyEl = document.getElementById('sheet-body') as HTMLElement;
const btnSheetClose = document.getElementById('btn-sheet-close') as HTMLButtonElement;

let save: SaveData = loadSave();
let activeLevel: ChromaPosterLevel = getChromaPosterLevel(save.currentLevel, save.themeId);
let outOfPressesModal = false;
let rushCompleteModal = false;

// ⚡ PRESS RUSH (60s Arcade Mode)
let rushActive = false;
let rushTimeLeft = 60;
let rushScore = 0;
let rushCombo = 1;
let rushMaxCombo = 1;
let rushClearedCount = 0;
let rushStageIndex = 0;
let rushTimerId: number | null = null;
let rushLastTickMs = 0;
let lastWholeSec = 60;
let starTimerIds: number[] = [];
let lastModalStars = 0;

// Sandbox shape cycling
const SANDBOX_SHAPES: StampShapeId[] = ['block2', 'bar3', 'L4', 'T4', 'plus', 'diag3', 'frame', 'single'];
let sandboxMirrorIdx = 0;
let sandboxShapeIdx = 0;

void initAds().then(() => setAdsMuted(!isSoundEnabled()));

function renderInkPips(maxPresses: number, pressesLeft: number): void {
  inkPipsEl.innerHTML = '';
  const total = Math.min(8, maxPresses);
  for (let i = 0; i < total; i++) {
    const pip = document.createElement('span');
    const isRemaining = i < pressesLeft;
    pip.className = `ink-pip${isRemaining ? '' : ' spent'}${isRemaining && pressesLeft <= 1 ? ' last' : ''}`;
    inkPipsEl.appendChild(pip);
  }
}

function drawStampMiniCanvas(
  mini: HTMLCanvasElement,
  tool: StampTool,
  rot: 0 | 1 | 2 | 3,
  level: ChromaPosterLevel
): void {
  const ctx = mini.getContext('2d');
  if (!ctx) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const sz = 42;
  mini.width = sz * dpr;
  mini.height = sz * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, sz, sz);

  const offsets = getRotatedOffsets(tool.shape, rot);
  let minC = Infinity;
  let maxC = -Infinity;
  let minR = Infinity;
  let maxR = -Infinity;
  for (const o of offsets) {
    if (o.dc < minC) minC = o.dc;
    if (o.dc > maxC) maxC = o.dc;
    if (o.dr < minR) minR = o.dr;
    if (o.dr > maxR) maxR = o.dr;
  }
  const cols = maxC - minC + 1;
  const rows = maxR - minR + 1;
  const cell = Math.min(12, Math.floor(34 / Math.max(cols, rows)));
  const totalW = cols * cell;
  const totalH = rows * cell;
  const ox = Math.floor((sz - totalW) / 2);
  const oy = Math.floor((sz - totalH) / 2);

  const p = level.palette;
  for (const o of offsets) {
    const x = ox + (o.dc - minC) * cell;
    const y = oy + (o.dr - minR) * cell;
    const ink = o.slot === 1 && tool.secondaryInk !== undefined ? tool.secondaryInk : tool.ink;
    if (ink === INK_BLEACH) {
      ctx.fillStyle = '#ffd6e0'; // Pink eraser!
      ctx.fillRect(x + 0.8, y + 0.8, cell - 1.6, cell - 1.6);
    } else if (ink === INK_TAPE) {
      ctx.fillStyle = p.tapeColor;
      ctx.fillRect(x + 0.8, y + 0.8, cell - 1.6, cell - 1.6);
    } else {
      const col = p.mixes[ink] ?? p.inkBlack;
      ctx.save();
      ctx.beginPath();
      ctx.rect(x + 0.8, y + 0.8, cell - 1.6, cell - 1.6);
      ctx.clip();
      ctx.globalAlpha = 0.72;
      ctx.fillStyle = col;
      ctx.fillRect(x + 0.8, y + 0.8, cell - 1.6, cell - 1.6);
      // Tiny diagonal wax crayon strokes on the stamp preview too!
      ctx.globalAlpha = 0.95;
      ctx.strokeStyle = col;
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      for (let d = -cell; d < cell * 2; d += 3.2) {
        ctx.moveTo(x + d, y);
        ctx.lineTo(x + d - cell * 0.65, y + cell);
      }
      ctx.stroke();
      ctx.restore();
    }
    ctx.strokeStyle = p.inkBlack;
    ctx.lineWidth = 1.4;
    ctx.strokeRect(x + 0.8, y + 0.8, cell - 1.6, cell - 1.6);
  }
}

function getFtueDomTargets(selectedIdx: number, rot: 0 | 1 | 2 | 3): { pulseToolIdx: number | null; pulseRotate: boolean; pulseUndo: boolean } {
  const guide = engine.getFtueGuidance();
  if (!guide.active) {
    return { pulseToolIdx: null, pulseRotate: false, pulseUndo: false };
  }
  if (guide.needsUndo || !guide.step) {
    return { pulseToolIdx: null, pulseRotate: false, pulseUndo: true };
  }
  if (selectedIdx !== guide.step.toolIndex) {
    return { pulseToolIdx: guide.step.toolIndex, pulseRotate: false, pulseUndo: false };
  }
  if (activeLevel.levelNumber === 2 && guide.stepIndex === 1 && rot % 2 !== guide.step.rot % 2) {
    return { pulseToolIdx: null, pulseRotate: true, pulseUndo: false };
  }
  return { pulseToolIdx: null, pulseRotate: false, pulseUndo: false };
}

function renderStampTray(selectedIdx: number, rot: 0 | 1 | 2 | 3): void {
  const { pulseToolIdx, pulseRotate, pulseUndo } = getFtueDomTargets(selectedIdx, rot);
  stampTrayEl.innerHTML = '';
  activeLevel.tools.forEach((tool, idx) => {
    const btn = document.createElement('button');
    btn.className = `stamp-card${idx === selectedIdx ? ' selected' : ''}${idx === pulseToolIdx ? ' ftue-pulse' : ''}`;
    btn.title = idx === selectedIdx ? 'Tap again to rotate 90°' : `Select ${tool.label}`;

    const mini = document.createElement('canvas');
    mini.className = 'stamp-mini-canvas';
    drawStampMiniCanvas(mini, tool, idx === selectedIdx ? rot : 0, activeLevel);

    const lbl = document.createElement('span');
    lbl.className = 'stamp-label';
    lbl.textContent = tool.label;

    btn.append(mini, lbl);
    btn.addEventListener('click', () => {
      engine.selectTool(idx);
    });
    stampTrayEl.appendChild(btn);
  });
  rotDegEl.textContent = `${rot * 90}°`;
  btnRotate.classList.toggle('ftue-pulse', pulseRotate);
  btnUndo.classList.toggle('ftue-pulse', pulseUndo);
}

function updateRushHud(): void {
  const secs = Math.max(0, Math.ceil(rushTimeLeft));
  rushTimerEl.textContent = `⏱ ${secs}s`;
  rushTimerEl.classList.toggle('urgent', secs <= 10);
  rushScoreEl.textContent = `${rushScore.toLocaleString()} PTS`;
  rushComboEl.textContent = rushCombo >= 4 ? `x${rushCombo} 🔥` : `x${rushCombo}`;
  rushComboEl.classList.toggle('fever', rushCombo >= 3);
}

function isRushTimerPaused(): boolean {
  return document.hidden || !sheetOverlayEl.classList.contains('hidden');
}

function stopRushTimer(): void {
  if (rushTimerId !== null) {
    window.clearInterval(rushTimerId);
    rushTimerId = null;
  }
  rushActive = false;
}

function finishPressRush(): void {
  stopRushTimer();
  engine.freezeBoard();
  rushCompleteModal = true;
  outOfPressesModal = false;
  save = recordRushScore(save, rushScore);
  const stars = rushClearedCount >= 8 ? 3 : rushClearedCount >= 4 ? 2 : 1;

  victoryKickerEl.textContent = '⚡ PRESS RUSH COMPLETE';
  victoryTitleEl.textContent = `${rushScore.toLocaleString()} PTS`;
  victoryStatsEl.textContent = `${rushClearedCount} Prints · Max x${rushMaxCombo} · Best ${save.bestRushScore.toLocaleString()}`;
  btnReplay.textContent = 'POSTERS';
  btnNext.textContent = 'RUSH AGAIN ⚡';
  victoryOverlayEl.classList.remove('hidden');
  animateStars(stars, true);
}

function startPressRush(): void {
  stopRushTimer();
  rushActive = true;
  rushCompleteModal = false;
  rushTimeLeft = 60;
  lastWholeSec = 60;
  rushScore = 0;
  rushCombo = 1;
  rushMaxCombo = 1;
  rushClearedCount = 0;
  rushStageIndex = 0;
  updateRushHud();

  loadPoster(getPressRushPoster(0, save.themeId));

  rushLastTickMs = performance.now();
  rushTimerId = window.setInterval(() => {
    if (!rushActive) return;
    const now = performance.now();
    if (isRushTimerPaused()) {
      rushLastTickMs = now;
      return;
    }
    const dtSec = Math.min(0.5, Math.max(0, (now - rushLastTickMs) / 1000));
    rushLastTickMs = now;
    rushTimeLeft -= dtSec;
    const whole = Math.max(0, Math.ceil(rushTimeLeft));
    if (whole !== lastWholeSec) {
      lastWholeSec = whole;
      if (whole <= 10 && whole > 0) {
        playRushTick(whole <= 5);
      }
    }
    updateRushHud();
    if (rushTimeLeft <= 0) {
      finishPressRush();
    }
  }, 100);
}

document.addEventListener('visibilitychange', () => {
  if (rushActive) {
    rushLastTickMs = performance.now();
  }
});

function clearStarTimers(): void {
  for (const id of starTimerIds) {
    window.clearTimeout(id);
  }
  starTimerIds = [];
}

function animateStars(count: number, visible = true): void {
  clearStarTimers();
  lastModalStars = visible ? count : 0;
  victoryStarsEl.classList.toggle('hidden', !visible);
  if (!visible) return;
  const els = Array.from(victoryStarsEl.querySelectorAll<HTMLElement>('.star'));
  els.forEach((el) => el.classList.remove('earned'));
  for (let i = 0; i < count; i++) {
    const id = window.setTimeout(() => {
      els[i]?.classList.add('earned');
      playStarChime(i);
    }, 160 + i * 160);
    starTimerIds.push(id);
  }
}

function updateNavState(): void {
  const isDaily = Boolean(activeLevel.isDaily);
  const isSandbox = Boolean(activeLevel.isSandbox);
  const isRush = Boolean(activeLevel.isRush);

  btnLevels.classList.toggle('active', !isDaily && !isSandbox && !isRush);
  btnRush.classList.toggle('active', isRush);
  btnDaily.classList.toggle('active', isDaily);
  btnSandbox.classList.toggle('active', isSandbox);

  const todayDone = save.dailyCompletedDates.includes(getTodayKey());
  dailyBtnLabel.textContent = todayDone ? 'DAILY ✓' : 'DAILY';
  rushBarEl.classList.toggle('hidden', !isRush);
  sandboxBarEl.classList.toggle('hidden', !isSandbox);
  targetStripEl.classList.toggle('hidden', isSandbox);
  btnHint.disabled = isSandbox || isRush;
}

const engine = new ChromaPressEngine(canvas, {
  onStateChanged({ pressesLeft, matchPct, canUndo, selectedToolIndex, rotation }) {
    btnUndo.disabled = !canUndo;
    if (!activeLevel.isSandbox) {
      matchLabelEl.textContent = `${matchPct}%`;
      matchSealEl.classList.toggle('high', matchPct >= 85);
      pressesChipEl.textContent = `${pressesLeft} LEFT`;
      pressesChipEl.classList.toggle('low', pressesLeft <= 1);
      renderInkPips(activeLevel.maxPresses, pressesLeft);
    }
    renderStampTray(selectedToolIndex, rotation);
  },
  onPosterCleared(presses) {
    if (activeLevel.isRush) {
      if (!rushActive) return;
      outOfPressesModal = false;
      rushCompleteModal = false;
      rushClearedCount += 1;
      const parBonus = presses <= activeLevel.parPresses ? 1 : 0;
      const pts = (250 + parBonus * 150) * rushCombo;
      rushScore += pts;
      const timeAdd = parBonus ? 5 : 3.5;
      rushTimeLeft = Math.min(75, rushTimeLeft + timeAdd);
      rushCombo = Math.min(5, rushCombo + 1);
      rushMaxCombo = Math.max(rushMaxCombo, rushCombo);
      updateRushHud();
      rushStageIndex += 1;
      loadPoster(getPressRushPoster(rushStageIndex, save.themeId));
      statusPillEl.textContent = `⚡ +${pts} PTS · +${timeAdd}s · x${rushCombo} COMBO!`;
      return;
    }

    outOfPressesModal = false;
    rushCompleteModal = false;

    const stars = computeStars(presses, activeLevel.parPresses);
    if (activeLevel.isDaily && activeLevel.dailyDateKey) {
      save = recordDailyWin(save, activeLevel.dailyDateKey);
      victoryKickerEl.textContent = 'DAILY PROOF APPROVED';
    } else {
      save = recordPosterWin(save, activeLevel.levelNumber, presses, stars);
      victoryKickerEl.textContent = `PRINT ${String(activeLevel.levelNumber).padStart(2, '0')} APPROVED`;
      void maybeShowInterstitialAfterLevel(activeLevel.levelNumber);
    }

    victoryTitleEl.textContent = activeLevel.title;
    victoryStatsEl.textContent = `${presses} Stamp${presses === 1 ? '' : 's'} (Par ${activeLevel.parPresses})`;
    btnReplay.textContent = 'REDO PAGE';
    btnNext.textContent = 'TURN PAGE →';
    victoryOverlayEl.classList.remove('hidden');
    animateStars(stars, true);
    updateNavState();
  },
  onOutOfPresses() {
    if (activeLevel.isRush) {
      if (!rushActive) return;
      rushCombo = 1;
      rushTimeLeft = Math.max(0.5, rushTimeLeft - 2);
      updateRushHud();
      rushStageIndex += 1;
      loadPoster(getPressRushPoster(rushStageIndex, save.themeId));
      statusPillEl.textContent = 'Combo reset · Next Rush print!';
      return;
    }
    outOfPressesModal = true;
    rushCompleteModal = false;
    victoryKickerEl.textContent = 'OUT OF PRESSES';
    animateStars(0, false);
    victoryTitleEl.textContent = 'Try a Fresh Sheet!';
    victoryStatsEl.textContent = 'Tip: Tap PEEK on the target card, or ↶ UNDO anytime';
    btnReplay.textContent = 'GALLERY';
    btnNext.textContent = 'FRESH PAPER ↺';
    victoryOverlayEl.classList.remove('hidden');
  },
});

function loadPoster(level: ChromaPosterLevel, turnPage = true): void {
  clearStarTimers();
  outOfPressesModal = false;
  rushCompleteModal = false;
  if (!level.isRush) {
    stopRushTimer();
  }
  activeLevel = level;
  if (!level.isDaily && !level.isSandbox && !level.isRush) {
    save = { ...save, currentLevel: level.levelNumber };
    persistSave(save);
  }

  levelBadgeEl.textContent = level.isRush
    ? '⚡ RUSH'
    : level.isSandbox
      ? 'DOODLE'
      : level.isDaily
        ? 'DAILY'
        : `PAGE ${String(level.levelNumber).padStart(2, '0')}`;
  levelSubtitleEl.textContent = level.title;
  statusPillEl.textContent = level.hintText;

  engine.setShowGhostOverlay(false);
  btnPeekTarget.classList.remove('peeking');
  peekLabelEl.textContent = 'PEEK';

  victoryOverlayEl.classList.add('hidden');
  closeSheet();
  updateNavState();
  engine.loadLevel(level, turnPage);
  if (!level.isSandbox) {
    renderTargetThumbnail(targetThumbEl, level);
  }
}

function openSheet(title: string): void {
  sheetTitleEl.textContent = title;
  sheetOverlayEl.classList.remove('hidden');
}

function closeSheet(): void {
  sheetOverlayEl.classList.add('hidden');
  if (rushActive) {
    rushLastTickMs = performance.now();
  }
  if (outOfPressesModal || rushCompleteModal) {
    if (rushCompleteModal && lastModalStars > 0) {
      const els = Array.from(victoryStarsEl.querySelectorAll<HTMLElement>('.star'));
      els.forEach((el, idx) => el.classList.toggle('earned', idx < lastModalStars));
    }
    victoryOverlayEl.classList.remove('hidden');
  }
}

function openGalleryMap(): void {
  playUiTap();
  triggerUiTap();
  openSheet(`Notebook Pages · ★ ${getTotalStars(save)}`);

  const count = Math.max(TOTAL_HANDCRAFTED_POSTERS, save.highestUnlocked + 2);
  const chapterNames = [
    'CMY BASICS',
    'STENCIL STUDIO',
    'MASTER PRESS',
    'BAUHAUS LAB',
    'KYOTO EDITION',
    'OFFSET ARCHIVE',
    'HALFTONE FOLIO',
    'MONOGRAPH SERIES',
  ];
  const chapterCss = ['ch-1', 'ch-2', 'ch-3', 'ch-4'];
  const totalChapters = Math.ceil(count / 10);

  sheetBodyEl.innerHTML = '';

  for (let c = 0; c < totalChapters; c++) {
    const start = c * 10 + 1;
    const end = Math.min(count, (c + 1) * 10);

    const section = document.createElement('div');
    section.className = 'chapter-section';

    const header = document.createElement('div');
    header.className = `chapter-header ${chapterCss[c % chapterCss.length]}`;
    header.innerHTML = `<span>CH ${String(c + 1).padStart(2, '0')} · ${chapterNames[c % chapterNames.length]}</span><span>${String(start).padStart(2, '0')}–${String(end).padStart(2, '0')}</span>`;

    const grid = document.createElement('div');
    grid.className = 'level-grid';

    for (let n = start; n <= end; n++) {
      const unlocked = n <= save.highestUnlocked;
      const rec = save.records[n];
      const isCurrent =
        !activeLevel.isDaily && !activeLevel.isSandbox && !activeLevel.isRush && activeLevel.levelNumber === n;

      const tile = document.createElement('button');
      tile.className = `level-tile${isCurrent ? ' current' : ''}${unlocked ? '' : ' locked'}`;
      tile.disabled = !unlocked;

      const num = document.createElement('span');
      num.className = 'level-tile-num';
      num.textContent = unlocked ? String(n).padStart(2, '0') : '🔒';

      const stars = document.createElement('span');
      stars.className = 'level-tile-stars';
      stars.textContent = rec ? '★'.repeat(rec.stars) + '☆'.repeat(3 - rec.stars) : unlocked ? '☆☆☆' : '';

      const meta = document.createElement('span');
      meta.className = 'level-tile-meta';
      meta.textContent = rec
        ? `${rec.bestPresses} press${rec.bestPresses === 1 ? '' : 'es'}`
        : unlocked
          ? 'PRINT'
          : 'LOCKED';

      tile.append(num, stars, meta);
      if (unlocked) {
        tile.addEventListener('click', () => {
          playUiTap();
          triggerUiTap();
          loadPoster(getChromaPosterLevel(n, save.themeId));
        });
      }
      grid.appendChild(tile);
    }

    section.append(header, grid);
    sheetBodyEl.appendChild(section);
  }
}

function openStudioDrawer(): void {
  playUiTap();
  triggerUiTap();
  openSheet('Crayon Box & Sound');

  sheetBodyEl.innerHTML = '';

  const audioHeader = document.createElement('div');
  audioHeader.className = 'drawer-section-title';
  audioHeader.textContent = 'AUDIO & HAPTICS';

  const toggles = document.createElement('div');
  toggles.className = 'settings-toggles';

  const makeToggle = (icon: string, label: string, active: boolean, onClick: () => void) => {
    const b = document.createElement('button');
    b.className = `toggle-tile${active ? '' : ' off'}`;
    b.innerHTML = `<span class="toggle-icon">${icon}</span><span>${label}</span><span>${active ? 'ON' : 'OFF'}</span>`;
    b.addEventListener('click', () => {
      onClick();
      openStudioDrawer();
    });
    return b;
  };

  toggles.append(
    makeToggle('♫', 'MUSIC', isMusicEnabled(), () => {
      unlockAudio();
      setMusicEnabled(!isMusicEnabled());
      playUiTap();
      triggerUiTap();
    }),
    makeToggle('♪', 'SFX', isSoundEnabled(), () => {
      unlockAudio();
      const next = !isSoundEnabled();
      setSoundEnabled(next);
      void setAdsMuted(!next);
      triggerUiTap();
      if (next) playUiTap();
    }),
    makeToggle('≋', 'HAPTICS', isHapticsEnabled(), () => {
      unlockAudio();
      const next = !isHapticsEnabled();
      setHapticsEnabled(next);
      playUiTap();
      if (next) triggerUiTap();
    })
  );

  const inkHeader = document.createElement('div');
  inkHeader.className = 'drawer-section-title';
  inkHeader.textContent = 'CRAYON BOX PALETTES';

  const list = document.createElement('div');
  list.className = 'theme-list';

  const options = [
    { id: 'auto', name: 'Auto (Print Cycle)', swatches: ['#00a6e6', '#ff2e85', '#ffd200', '#00b86b'] },
    ...RISO_PALETTES.map((p) => ({
      id: p.id,
      name: p.name,
      swatches: [p.mixes[1], p.mixes[2], p.mixes[4], p.mixes[5]],
    })),
  ];

  options.forEach((opt) => {
    const row = document.createElement('button');
    row.className = `theme-row${save.themeId === opt.id ? ' selected' : ''}`;

    const name = document.createElement('span');
    name.textContent = opt.name;

    const wrap = document.createElement('span');
    wrap.className = 'theme-swatches';
    opt.swatches.forEach((hex) => {
      const sw = document.createElement('span');
      sw.className = 'theme-swatch';
      sw.style.background = hex;
      wrap.appendChild(sw);
    });

    row.append(name, wrap);
    row.addEventListener('click', () => {
      playUiTap();
      triggerUiTap();
      save = { ...save, themeId: opt.id };
      persistSave(save);
      const nextPal = getRisoPaletteForLevel(activeLevel.levelNumber || 1, opt.id);
      activeLevel = { ...activeLevel, palette: nextPal };
      engine.applyPalette(nextPal);
      if (!activeLevel.isSandbox) renderTargetThumbnail(targetThumbEl, activeLevel);
      const st = engine.getCurrentState();
      renderStampTray(st.selectedToolIndex, st.rotation);
      openStudioDrawer();
    });
    list.appendChild(row);
  });

  sheetBodyEl.append(audioHeader, toggles, inkHeader, list);
}

// Event bindings
btnStudioMenu.addEventListener('click', openStudioDrawer);
btnLevelHeader.addEventListener('click', openGalleryMap);
btnLevels.addEventListener('click', () => {
  if (activeLevel.isDaily || activeLevel.isSandbox || activeLevel.isRush) {
    loadPoster(getChromaPosterLevel(save.currentLevel, save.themeId));
  } else {
    openGalleryMap();
  }
});

btnUndo.addEventListener('click', () => engine.undo());

btnReset.addEventListener('click', () => {
  unlockAudio();
  playUiTap();
  triggerUiTap();
  if (activeLevel.isSandbox) {
    engine.clearSandboxSheet();
    return;
  }
  loadPoster(activeLevel);
});

btnRotate.addEventListener('click', () => engine.rotateSelected());

btnPeekTarget.addEventListener('click', () => {
  unlockAudio();
  playUiTap();
  triggerUiTap();
  const next = !engine.isGhostOverlayActive();
  engine.setShowGhostOverlay(next);
  btnPeekTarget.classList.toggle('peeking', next);
  peekLabelEl.textContent = next ? 'ON' : 'PEEK';
});

btnHint.addEventListener('click', async () => {
  if (btnHint.disabled) return;
  unlockAudio();
  triggerUiTap();
  if (!canAccessOnlineFeature()) {
    statusPillEl.textContent = 'Connect to internet to unlock Studio Hints';
    return;
  }
  const reqLevel = activeLevel;
  const reqGen = engine.getGeneration();
  const granted = await showRewarded();
  if (activeLevel !== reqLevel || engine.getGeneration() !== reqGen || activeLevel.isRush || activeLevel.isSandbox) {
    return;
  }
  if (granted) {
    engine.triggerHint();
    statusPillEl.textContent = 'Hint active — stamp inside the pulsing gold frame!';
  } else {
    statusPillEl.textContent = 'Hint ad unavailable right now — try again in a moment';
  }
});

btnRush.addEventListener('click', () => {
  unlockAudio();
  playUiTap();
  triggerUiTap();
  if (!canAccessOnlineFeature()) {
    statusPillEl.textContent = '⚡ Press Rush requires an internet connection';
    return;
  }
  startPressRush();
});

btnRushSkip.addEventListener('click', () => {
  if (!rushActive) return;
  unlockAudio();
  playUiTap();
  triggerUiTap();
  rushCombo = 1;
  rushTimeLeft = Math.max(0.5, rushTimeLeft - 3);
  updateRushHud();
  rushStageIndex += 1;
  loadPoster(getPressRushPoster(rushStageIndex, save.themeId));
  statusPillEl.textContent = 'Skipped (−3s) · Fresh Rush print!';
});

btnDaily.addEventListener('click', () => {
  unlockAudio();
  playUiTap();
  triggerUiTap();
  if (!canAccessOnlineFeature()) {
    statusPillEl.textContent = '☀ Daily Print requires an internet connection';
    return;
  }
  loadPoster(getDailyPosterLevel(getTodayKey(), save.themeId));
});

btnSandbox.addEventListener('click', () => {
  unlockAudio();
  playUiTap();
  triggerUiTap();
  sandboxMirrorIdx = 0;
  btnSbMirror.textContent = 'FOLD: OFF';
  loadPoster(getFreePressSandbox(save.themeId));
});

btnSbMirror.addEventListener('click', () => {
  const modes: MirrorMode[] = ['none', 'vertical', 'horizontal'];
  const labels = ['FOLD: OFF', 'FOLD: ∥ V', 'FOLD: ═ H'];
  sandboxMirrorIdx = (sandboxMirrorIdx + 1) % modes.length;
  btnSbMirror.textContent = labels[sandboxMirrorIdx];
  engine.setSandboxMirror(modes[sandboxMirrorIdx]);
});

btnSbShape.addEventListener('click', () => {
  const st = engine.getCurrentState();
  sandboxShapeIdx = (sandboxShapeIdx + 1) % SANDBOX_SHAPES.length;
  const nextShape = SANDBOX_SHAPES[sandboxShapeIdx];
  engine.setSandboxToolShape(st.selectedToolIndex, nextShape);
  activeLevel.tools[st.selectedToolIndex] = {
    ...activeLevel.tools[st.selectedToolIndex],
    shape: nextShape,
  };
  playUiTap();
  triggerUiTap();
  renderStampTray(st.selectedToolIndex, st.rotation);
});

btnSbClear.addEventListener('click', () => engine.clearSandboxSheet());

btnReplay.addEventListener('click', () => {
  unlockAudio();
  playUiTap();
  triggerUiTap();
  if (outOfPressesModal || rushCompleteModal) {
    clearStarTimers();
    victoryOverlayEl.classList.add('hidden');
    openGalleryMap();
    return;
  }
  loadPoster(activeLevel);
});

btnNext.addEventListener('click', () => {
  unlockAudio();
  playUiTap();
  triggerUiTap();
  if (rushCompleteModal) {
    if (!canAccessOnlineFeature()) {
      statusPillEl.textContent = '⚡ Press Rush requires an internet connection';
      return;
    }
    startPressRush();
    return;
  }
  if (outOfPressesModal) {
    loadPoster(activeLevel);
    return;
  }
  const nextNum = activeLevel.isDaily ? save.highestUnlocked : activeLevel.levelNumber + 1;
  loadPoster(getChromaPosterLevel(nextNum, save.themeId));
});

btnSheetClose.addEventListener('click', () => {
  playUiTap();
  closeSheet();
});

sheetOverlayEl.addEventListener('click', (e) => {
  if (e.target === sheetOverlayEl) {
    playUiTap();
    closeSheet();
  }
});

// Boot studio music on first touch/click (respecting persisted mute preference)
const bootMusicOnce = () => {
  unlockAudio();
  if (isMusicEnabled()) {
    startStudioMusic();
  }
  window.removeEventListener('pointerdown', bootMusicOnce);
  window.removeEventListener('touchstart', bootMusicOnce);
};
window.addEventListener('pointerdown', bootMusicOnce, { passive: true });
window.addEventListener('touchstart', bootMusicOnce, { passive: true });

// Boot into active notebook page (no page-turn animation on initial load)
loadPoster(activeLevel, false);
