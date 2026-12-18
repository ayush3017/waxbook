import { Capacitor } from '@capacitor/core';
import { getTodayKey, moveDay, weeklyDates, dayNumber } from './game/calendar';
import { dailyPage, freeBooks, illustration, mysteryFor } from './game/illustrations';
import { chapterFor, PAGES_PER_CHAPTER } from './game/chapters';
import { encodeDrawing, puzzleCode, readBuiltInChallenge, readChallenge, shapes } from './game/challenge';
import { el, node, button, sticker, coverCard, ribbon, notebook, chapterMap } from './notebookUI';
import { invite, inviteText, stores } from './services/community';
import { currentRushWeek, showRushRankings, startGameCenter } from './rushRankings';
import {
  buy,
  offers,
  ownsBooks,
  setupShop,
  storeEnabled,
  previewBooks,
  isPending,
  checkoutBusy,
  type Offer,
  type ProductId,
} from './services/shop';
import './style.css';
import { ChromaPressEngine, renderTargetThumbnail } from './game/engine';
import {
  computeStars,
  getChromaPosterLevel,
  getFreePressSandbox,
  getPressRushPoster,
  getRotatedOffsets,
  INK_BLEACH,
  INK_TAPE,
  TOTAL_HANDCRAFTED_POSTERS,
  type ChromaPosterLevel,
  type MirrorMode,
  type StampTool,
} from './game/levels';
import { getRisoPaletteForLevel, RISO_PALETTES, rewardPalettes } from './game/palettes';
import {
  getTotalStars,
  chapterProgress,
  loadSave,
  persistSave,
  recordWin,
  covers,
  seasonArt,
  recordRushScore,
  type SaveData,
} from './game/storage';
import {
  adPrivacyEvents,
  adPrivacyState,
  isAdsRemoved,
  openPrivacyOptions,
  initAds,
  maybeShowInterstitialAfterLevel,
  setAdsMuted,
  showRewarded,
} from './services/ads';
import {
  isSoundEnabled,
  playPosterComplete,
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

const save: SaveData = loadSave();
let activeLevel: ChromaPosterLevel = save.started
  ? getChromaPosterLevel(save.currentLevel, save.themeId)
  : illustration(0, save.themeId, true);
let adPending = 0;
let rushWeek = currentRushWeek();
let lastDay = getTodayKey();
let requestingHint = false;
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

const localDoodles = Capacitor.getPlatform() === 'ios';
const readInvite = localDoodles ? readBuiltInChallenge : readChallenge;
const doodlePrompt = localDoodles ? 'Doodles stay on this device.' : 'Create a print, then invite a friend.';

// Sandbox shape cycling
let sandboxMirrorIdx = 0;
let refreshShopSheet: (() => void) | undefined;
const privacySection = createPrivacySection();
const gameCenterReady = startGameCenter();
const shopReady = setupShop(() => {
  updateNavState();
  refreshShopSheet?.();
}).catch(() => {});
// Keep consent prompts behind Game Center and give StoreKit time to restore ad-free play.
const ownershipReady = Promise.race([shopReady, new Promise<void>((resolve) => setTimeout(resolve, 4000))]);
void initAds(Promise.all([gameCenterReady, ownershipReady])).then(() => setAdsMuted(!isSoundEnabled()));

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

function getFtueDomTargets(
  selectedIdx: number,
  rot: 0 | 1 | 2 | 3
): { pulseToolIdx: number | null; pulseRotate: boolean; pulseUndo: boolean } {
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
  if (activeLevel.levelNumber === 2 && rot % 2 !== guide.step.rot % 2) {
    return { pulseToolIdx: null, pulseRotate: true, pulseUndo: false };
  }
  return { pulseToolIdx: null, pulseRotate: false, pulseUndo: false };
}

function renderStampTray(selectedIdx: number, rot: 0 | 1 | 2 | 3): void {
  const { pulseToolIdx, pulseRotate, pulseUndo } = getFtueDomTargets(selectedIdx, rot);
  stampTrayEl.classList.toggle('compact', activeLevel.tools.length === 6);
  stampTrayEl.innerHTML = '';
  activeLevel.tools.forEach((tool, idx) => {
    const btn = document.createElement('button');
    btn.className = `stamp-card${idx === selectedIdx ? ' selected' : ''}${idx === pulseToolIdx ? ' ftue-pulse' : ''}`;
    btn.disabled = engine.spent(idx);
    btn.setAttribute('aria-pressed', String(idx === selectedIdx));
    btn.title = idx === selectedIdx ? 'Tap again to rotate 90°' : `Select ${tool.label}`;

    const mini = document.createElement('canvas');
    mini.className = 'stamp-mini-canvas';
    drawStampMiniCanvas(mini, tool, idx === selectedIdx ? rot : 0, activeLevel);

    const lbl = document.createElement('span');
    lbl.className = 'stamp-label';
    lbl.textContent = tool.label + (btn.disabled ? ' ✓' : '');

    btn.append(mini, lbl);
    btn.addEventListener('click', () => {
      engine.selectTool(idx);
    });
    stampTrayEl.appendChild(btn);
  });
  const selected = stampTrayEl.children[selectedIdx] as HTMLElement;
  if (selected)
    stampTrayEl.scrollLeft =
      selected.offsetLeft - stampTrayEl.offsetLeft - (stampTrayEl.clientWidth - selected.clientWidth) / 2;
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
  const prev = save.weeklyScores[rushWeek] ?? 0;
  recordRushScore(save, rushScore, rushWeek, getTodayKey());
  el('reward').replaceChildren(
    node(
      'p',
      prev < 1200 && rushScore >= 1200
        ? 'Lightning cover earned!'
        : 'Weekly best ' + save.weeklyScores[rushWeek]
    ),
    button('Weekly Rush', openRush),
    button('Sketchbook', openNotebook)
  );
  const stars = rushClearedCount >= 8 ? 3 : rushClearedCount >= 4 ? 2 : 1;

  victoryKickerEl.textContent = '⚡ PRESS RUSH COMPLETE';
  victoryTitleEl.textContent = `${rushScore.toLocaleString()} PTS`;
  victoryStatsEl.textContent = `${rushClearedCount} Prints · Max x${rushMaxCombo} · Best ${save.bestRushScore.toLocaleString()}`;
  btnReplay.textContent = 'Pages';
  btnNext.textContent = 'RUSH AGAIN ⚡';
  victoryOverlayEl.classList.remove('hidden');
  animateStars(stars, true);
}

function startPressRush(): void {
  stopRushTimer();
  rushActive = true;
  rushCompleteModal = false;
  rushWeek = currentRushWeek();
  rushTimeLeft = 60;
  lastWholeSec = 60;
  rushScore = 0;
  rushCombo = 1;
  rushMaxCombo = 1;
  rushClearedCount = 0;
  rushStageIndex = 0;
  updateRushHud();

  loadPoster(getPressRushPoster(0, save.themeId, dayNumber(rushWeek)));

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
    const id = window.setTimeout(
      () => {
        els[i]?.classList.add('earned');
        playStarChime(i);
      },
      160 + i * 160
    );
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
  dailyBtnLabel.textContent = todayDone ? 'Daily ✓' : 'Daily';
  rushBarEl.classList.toggle('hidden', !isRush);
  sandboxBarEl.classList.toggle('hidden', !isSandbox);
  targetStripEl.classList.toggle('hidden', isSandbox);
  btnHint.disabled = isSandbox || isRush || requestingHint;
  btnHint.textContent =
    save.usedHint === getTodayKey() && !isAdsRemoved() && Capacitor.isNativePlatform() ? '▶ Hint' : '◎ Hint';
  el('app').classList.toggle('hook', activeLevel.illustration === 0);
  ribbon(save, activeLevel);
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
    const tool = activeLevel.tools[selectedToolIndex];
    const prompt =
      activeLevel.illustration === 0 && selectedToolIndex === 2 && rotation === 0
        ? 'Tap the page to place the blue T.'
        : 'Tap or drag to stamp. Tap a tool twice to turn.';
    el('instruction').textContent = activeLevel.isSandbox
      ? doodlePrompt
      : matchPct === 100
        ? 'A perfect match!'
        : !pressesLeft
          ? 'Try lifting a stamp.'
          : activeLevel.illustration !== undefined
            ? prompt
            : tool.ink === INK_TAPE
              ? 'Tape shields paper for one stamp.'
              : 'Tap the goal to peek. Drag to preview.';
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
      loadPoster(getPressRushPoster(rushStageIndex, save.themeId, dayNumber(rushWeek)));
      statusPillEl.textContent = `⚡ +${pts} PTS · +${timeAdd}s · x${rushCombo} COMBO!`;
      return;
    }

    outOfPressesModal = false;
    rushCompleteModal = false;

    const stars = computeStars(presses, activeLevel.parPresses);
    const level = activeLevel;
    const today = getTodayKey();
    const first = campaign(level) && !save.records[level.levelNumber];
    const firstDaily =
      level.isDaily && level.dailyDateKey && !save.dailyCompletedDates.includes(level.dailyDateKey);
    const before = covers(save);
    save.started = true;
    recordWin(save, level, presses, stars, today);
    const unlocked = covers(save).filter((c) => !before.some((old) => old.id === c.id));
    victoryKickerEl.textContent = level.challenge
      ? 'Challenge complete'
      : level.isDaily
        ? 'Daily complete'
        : 'Print complete';
    victoryTitleEl.textContent = level.illustration === 0 ? 'Blue + yellow = green!' : level.title;
    victoryStatsEl.textContent =
      presses + ' stamps · Par ' + level.parPresses + ' · ' + save.streak + ' day streak';
    const reward = el('reward');
    reward.replaceChildren(sticker(level.target.join('')));
    const chapter = campaign(level) ? chapterFor(level.levelNumber) : undefined;
    const finale = chapter && level.levelNumber % PAGES_PER_CHAPTER === 0;
    if (
      first &&
      chapter &&
      chapterProgress(save, Math.floor((level.levelNumber - 1) / PAGES_PER_CHAPTER)) === PAGES_PER_CHAPTER
    ) {
      victoryKickerEl.textContent =
        level.levelNumber === TOTAL_HANDCRAFTED_POSTERS ? 'Campaign complete' : 'Chapter complete';
      reward.append(
        sticker(chapter.badge),
        node('p', chapter.name + ' sticker earned! Pin it in your sketchbook.')
      );
    }
    if (finale) {
      const nextChapter = chapterFor(level.levelNumber + 1);
      reward.append(
        node(
          'p',
          nextChapter
            ? 'Up next · ' + nextChapter.name
            : 'Endless play is open. New puzzles start on the next page.'
        )
      );
    }
    for (const c of unlocked) {
      if (c.id.startsWith('book')) reward.append(node('p', 'New crayons available in the Crayon Box.'));
      reward.append(
        coverCard(c),
        button(
          'Use ' + c.name,
          () => {
            save.cover = c.id;
            persistSave(save);
            ribbon(save, level);
            openNotebook();
          },
          'gold'
        )
      );
    }
    if (level.isDaily) {
      const count = weeklyDates(save.dailyCompletedDates, today).length;
      const tomorrow = dailyPage(moveDay(today, 1), save.themeId);
      const month = (level.dailyDateKey ?? today).slice(0, 7);
      const seasonal = seasonArt(month);
      const days = save.dailyCompletedDates.filter((d) => d.startsWith(month)).length;
      if (firstDaily && days <= 6) {
        reward.append(
          sticker(seasonal.art[days - 1]),
          node('p', seasonal.name + ' sticker ' + days + ' of 6 earned!')
        );
      }
      const nextPrint =
        tomorrow.illustration !== undefined
          ? tomorrow.title
          : tomorrow.mirror === 'horizontal'
            ? 'Horizontal fold'
            : tomorrow.mirror === 'vertical'
              ? 'Vertical fold'
              : tomorrow.tools.some((t) => t.ink === INK_BLEACH)
                ? 'Eraser puzzle'
                : 'Color mixing';
      reward.append(node('p', count + ' Daily wins this week. Tomorrow · ' + nextPrint));
    } else if (level.illustration === 0 && !save.pictures.includes(1) && !save.pictures.includes(2)) {
      reward.append(
        node(
          'p',
          'Your flower is in Pocket Garden. Solve a Daily on any 3 days this week to earn the Meadow cover.'
        )
      );
    }
    if (first && level.levelNumber % 5 === 0) {
      const id = mysteryFor(level.levelNumber);
      reward.append(button('Open mystery print ✦', () => loadPoster(illustration(id, save.themeId)), 'gold'));
    }
    const options = node('div', '', 'group');
    options.append(button('Sketchbook', openNotebook));
    if (level.illustration === undefined || level.illustration < freeBooks * 3) {
      options.append(button('Invite a friend ↗', () => openInvite(puzzleCode(level), presses)));
    }
    if (!level.isDaily && !save.dailyCompletedDates.includes(today)) {
      options.append(button('Play Daily', () => loadPoster(dailyPage(today, save.themeId))));
    }
    if (level.challenge) appendStoreLinks(options);
    reward.append(options);
    btnReplay.textContent = 'Replay';
    btnNext.textContent = finale
      ? level.levelNumber === TOTAL_HANDCRAFTED_POSTERS
        ? 'Endless →'
        : 'Next chapter →'
      : campaign(level)
        ? 'Turn page →'
        : 'Continue →';
    victoryOverlayEl.classList.remove('hidden');
    animateStars(stars, true);
    updateNavState();
    adPending = first ? level.levelNumber : 0;
  },
  onOutOfPresses() {
    if (activeLevel.isRush) {
      if (!rushActive) return;
      rushCombo = 1;
      rushTimeLeft = Math.max(0.5, rushTimeLeft - 2);
      updateRushHud();
      rushStageIndex += 1;
      loadPoster(getPressRushPoster(rushStageIndex, save.themeId, dayNumber(rushWeek)));
      statusPillEl.textContent = 'Combo reset · Next Rush print!';
      return;
    }
    el('reward').replaceChildren(button('Free rescue hint', () => rescue(true), 'gold'));
    outOfPressesModal = true;
    rushCompleteModal = false;
    victoryKickerEl.textContent = 'OUT OF PRESSES';
    animateStars(0, false);
    victoryTitleEl.textContent = 'One more try?';
    victoryStatsEl.textContent = 'Undo the last stamp or get a free hint from a safe position.';
    btnReplay.textContent = '↶ Undo';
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
  adPending = 0;
  if (campaign(level)) {
    save.started = true;
    save.currentLevel = level.levelNumber;
    persistSave(save);
  }

  levelBadgeEl.textContent = level.isRush
    ? '⚡ RUSH'
    : level.isSandbox
      ? 'DOODLE'
      : level.isDaily
        ? 'DAILY'
        : level.challenge
          ? 'FRIEND'
          : level.illustration !== undefined
            ? 'ILLUSTRATED'
            : `PAGE ${String(level.levelNumber).padStart(2, '0')}`;
  levelSubtitleEl.textContent = level.title;
  statusPillEl.textContent = level.hintText;

  engine.setShowGhostOverlay(false);
  btnPeekTarget.classList.remove('peeking');
  peekLabelEl.textContent = 'GOAL';

  victoryOverlayEl.classList.add('hidden');
  closeSheet();
  updateNavState();
  engine.loadLevel(level, turnPage);
  if (!level.isSandbox) {
    renderTargetThumbnail(targetThumbEl, level);
  }
}

function openSheet(title: string): void {
  refreshShopSheet = undefined;
  sheetBodyEl.scrollTop = 0;
  victoryOverlayEl.inert = true;
  sheetTitleEl.textContent = title;
  sheetOverlayEl.classList.remove('hidden');
}

function closeSheet(): void {
  refreshShopSheet = undefined;
  victoryOverlayEl.inert = false;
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
  openSheet(`Chapters · ★ ${getTotalStars(save)}`);
  chapterMap(sheetBodyEl, save, loadPoster);
}

function soundCheck() {
  const section = node('div', '', 'sound-check');
  if (!window.AudioContext && !('webkitAudioContext' in window)) {
    section.append(node('p', 'Web Audio is unavailable in this browser.'));
    return section;
  }
  const actions = node('div', '', 'group');
  const test = button(isSoundEnabled() ? 'Test sound' : 'Enable SFX to test', playPosterComplete);
  test.disabled = !isSoundEnabled();
  actions.append(test);
  section.append(actions);

  // Keep the device's normal audio policy unless the player explicitly asks to use media playback.
  const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
  const appleMobile =
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (appleMobile && !Capacitor.isNativePlatform()) {
    const note = node('p', 'If sound is missing, turn off Silent Mode and check your media volume.');
    section.append(note);
    if (session && ['auto', 'ambient', 'playback'].includes(session.type)) {
      const label = () => 'Play in Silent Mode · ' + (session.type === 'playback' ? 'On' : 'Off');
      const route = button(label(), () => {
        const next = session.type === 'playback' ? 'auto' : 'playback';
        try {
          session.type = next;
          if (session.type !== next) throw Error('Audio mode unavailable');
          route.textContent = label();
          route.setAttribute('aria-pressed', String(next === 'playback'));
          resumeGameAudio();
          if (isSoundEnabled()) playPosterComplete();
        } catch {
          route.remove();
          note.textContent = 'This browser needs Silent Mode off. Check your media volume and try again.';
        }
      });
      route.setAttribute('aria-pressed', String(session.type === 'playback'));
      actions.append(route);
      note.textContent =
        'Playing in Silent Mode uses media volume and may pause other audio. This setting resets on reload.';
    }
  }
  return section;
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
    ...[...RISO_PALETTES, ...rewardPalettes.filter((p) => covers(save).some((c) => c.id === p.id))].map(
      (p) => ({
        id: p.id,
        name: p.name,
        swatches: [p.mixes[1], p.mixes[2], p.mixes[4], p.mixes[5]],
      })
    ),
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
      save.themeId = opt.id;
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

  const shortcuts = node('div', '', 'group');
  shortcuts.append(
    button('Sketchbook', openNotebook),
    button('Enter invite', enterInvite),
    button('Weekly Rush', openRush)
  );
  sheetBodyEl.append(shortcuts);
  showStore();
  sheetBodyEl.append(audioHeader, toggles, soundCheck(), privacySection, inkHeader, list);
}

// Reuse one section so changes during startup, reconnects and purchases update the open drawer.
function createPrivacySection() {
  const section = node('section', '', 'privacy-section');
  const privacy = node('div', '', 'group privacy-links');
  const policy = document.createElement('a');
  policy.className = 'paper-btn';
  policy.textContent = 'Privacy Policy';
  policy.href = 'https://irontidestudios.com/privacy/';
  policy.rel = 'noopener noreferrer';
  // Capacitor opens external navigation in the system browser.
  if (!Capacitor.isNativePlatform()) policy.target = '_blank';
  privacy.append(policy);
  section.append(node('h4', 'Privacy'), privacy);
  if (!Capacitor.isNativePlatform()) return section;

  const options = button('Ad privacy options', () => void openPrivacyOptions());
  const retry = button('Retry privacy check', () => void initAds());
  const note = node('p');
  note.setAttribute('role', 'status');
  privacy.append(options, retry);
  section.append(note);
  function render() {
    const state = adPrivacyState();
    options.hidden = state !== 'ready' && state !== 'opening' && state !== 'failed';
    options.disabled = state === 'opening';
    options.textContent = state === 'opening' ? 'Opening…' : 'Ad privacy options';
    retry.hidden = state !== 'unavailable';
    note.textContent = {
      'ad-free': 'Ads are off on this device.',
      offline: 'You’re offline. Reconnect to check ad privacy options.',
      checking: 'Checking ad privacy options…',
      'not-required': 'Google has no additional ad privacy options for this device.',
      unavailable: 'Couldn’t check ad privacy options. Please try again.',
      ready: '',
      opening: 'Opening ad privacy options…',
      failed: 'Couldn’t open ad privacy options. Tap the button to try again.',
    }[state];
    note.hidden = !note.textContent;
    if (state === 'failed' && section.isConnected) note.scrollIntoView({ block: 'nearest' });
  }
  adPrivacyEvents.addEventListener('change', render);
  render();
  return section;
}

function campaign(level: ChromaPosterLevel) {
  return (
    !level.isDaily &&
    !level.isRush &&
    !level.isSandbox &&
    level.illustration === undefined &&
    !level.challenge
  );
}
function openNotebook() {
  openSheet('My sketchbook');
  let premium: boolean | undefined;
  refreshShopSheet = () => {
    if (premium === ownsBooks()) return;
    const top = sheetBodyEl.scrollTop;
    premium = ownsBooks();
    sheetBodyEl.replaceChildren();
    notebook(
      sheetBodyEl,
      save,
      premium,
      loadPoster,
      openNotebook,
      enterInvite,
      openStudioDrawer,
      openRush,
      previewBooks
    );
    sheetBodyEl.scrollTop = top;
  };
  refreshShopSheet();
  ribbon(save, activeLevel);
}
function inviteError(input: string) {
  return localDoodles && input.includes('WB1-d')
    ? 'Doodle codes can’t be opened here. Try a built-in puzzle invite.'
    : 'This invite is incomplete or invalid.';
}
function enterInvite() {
  openSheet(localDoodles ? 'Play a Waxbook puzzle' : 'Play a friend’s print');
  const input = document.createElement('input');
  input.placeholder = 'Paste an invite or WB1 code';
  input.maxLength = 2048;
  const error = node('p');
  error.setAttribute('role', 'status');
  const play = button(
    'Play challenge',
    () => {
      try {
        loadPoster(readInvite(input.value, save.themeId));
      } catch {
        error.textContent = inviteError(input.value);
      }
    },
    'gold'
  );
  sheetBodyEl.replaceChildren(input, play, error);
  if (localDoodles) sheetBodyEl.prepend(node('p', 'Enter a page, picture or Daily puzzle invite.'));
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') play.click();
  });
  input.focus();
}
function openInvite(code: string, presses: number) {
  const level = readInvite(code, save.themeId);
  openSheet('Invite a friend');
  const caption =
    level.illustration === 0
      ? 'I made green in 3 stamps. Can you?'
      : `Can you match my Waxbook print in ${presses} stamps?`;
  const message = inviteText(code, caption);
  const preview = document.createElement('textarea');
  preview.readOnly = true;
  preview.rows = 3;
  preview.value = message;
  preview.onclick = () => preview.select();
  const notice = node('p');
  const actions = node('div', '', 'group');
  actions.append(
    button(
      'Share',
      async () => {
        try {
          await invite(message);
          notice.textContent = 'Invite ready.';
        } catch (e) {
          if ((e as Error).name !== 'AbortError') {
            preview.select();
            notice.textContent = 'Copy the selected invite.';
          }
        }
      },
      'gold'
    ),
    button('Copy', async () => {
      try {
        await navigator.clipboard.writeText(message);
        notice.textContent = 'Copied!';
      } catch {
        preview.select();
        notice.textContent = 'Copy the selected invite.';
      }
    }),
    button('Try it', () => loadPoster(level))
  );
  sheetBodyEl.replaceChildren(
    sticker(level.target.join('')),
    node('p', 'Your friend sees the goal and stamps. Your moves stay hidden during play.'),
    preview,
    actions,
    notice
  );
}
function openRush() {
  const week = currentRushWeek();
  openSheet('Weekly Rush');
  const best = save.weeklyScores[week] ?? 0;
  const ranks = node('div');
  const actions = node('div', '', 'group');
  actions.append(button('Start Rush', startPressRush, 'gold'));
  sheetBodyEl.replaceChildren(
    node(
      'p',
      '60 seconds. Everyone gets the same sequence this week. Clear prints to earn extra time. Reach 1,200 points to earn Lightning.'
    ),
    node('h4', 'Weekly best ' + best + ' · All time ' + save.bestRushScore),
    actions,
    ranks
  );
  showRushRankings(ranks, actions, week, best, openRush);
}
function appendStoreLinks(container: HTMLElement) {
  for (const [name, url] of stores) {
    const link = document.createElement('a');
    link.className = 'paper-btn';
    link.textContent = name;
    link.href = url;
    container.append(link);
  }
}

function showStore() {
  const section = node('section', '', 'store');
  sheetBodyEl.append(section);
  section.append(node('h4', 'Notebook extras'));
  const openBooks = () => {
    openNotebook();
    el('premium-books').scrollIntoView({ block: 'start' });
  };
  if (!storeEnabled) {
    const actions = node('div', '', 'group');
    const details = node('div');
    details.id = 'remove-ads-info';
    details.hidden = true;
    details.append(
      node(
        'p',
        'In the iOS and Android apps, one purchase removes ads and gives you unlimited hints. You can also claim the Sunshine cover without watching an ad.'
      )
    );
    if (stores.length) {
      const links = node('div', '', 'group');
      appendStoreLinks(links);
      details.append(links);
    }
    const removeAds = button('Remove ads', () => {
      details.hidden = !details.hidden;
      removeAds.setAttribute('aria-expanded', String(!details.hidden));
    });
    removeAds.setAttribute('aria-controls', details.id);
    removeAds.setAttribute('aria-expanded', 'false');
    const info = node('span', ' ⓘ');
    info.setAttribute('aria-hidden', 'true');
    removeAds.append(info);
    actions.append(
      button(previewBooks ? 'Play premium books' : 'Preview premium books', openBooks),
      removeAds
    );
    section.append(
      node(
        'p',
        previewBooks
          ? 'Paper Lanterns and Winter Walk are free to preview here.'
          : 'Paper Lanterns and Winter Walk are available as a one-time purchase in the iOS and Android apps.'
      ),
      node('p', 'This browser game is already ad-free.'),
      actions,
      details
    );
    return;
  }
  const products = node('div', '', 'group');
  const result = node('p');
  result.setAttribute('role', 'status');
  section.append(node('p', 'One-time purchases'), products, result);
  const bonus = button('', async () => {
    bonus.disabled = true;
    const granted = await showRewarded();
    if (granted) {
      if (!save.extras.includes('sunshine')) save.extras.push('sunshine');
      save.cover = 'sunshine';
      persistSave(save);
      ribbon(save, activeLevel);
      bonus.textContent = 'Sunshine equipped';
    } else {
      bonus.disabled = false;
      bonus.textContent = 'Ad unavailable · Retry';
    }
  });
  if (!save.extras.includes('sunshine')) section.append(bonus);
  let catalog: Offer[] | undefined;
  let awaitingPayment: ProductId | undefined;
  const purchase = async (id?: ProductId) => {
    awaitingPayment = undefined;
    result.textContent = id ? 'Waiting for the store…' : 'Checking purchases…';
    try {
      const status = await buy(id);
      if (status === 'cancelled') result.textContent = 'Purchase cancelled.';
      else if (status === 'pending') {
        awaitingPayment = id;
        result.textContent = 'Waiting for payment confirmation.';
      } else if (id) result.textContent = id === 'no_ads' ? 'Ads removed.' : 'Both books unlocked!';
      else
        result.textContent =
          ownsBooks() || isAdsRemoved() ? 'Purchases restored.' : 'No completed purchases found.';
    } catch {
      result.textContent = id
        ? 'Could not confirm the purchase. Try Restore purchases.'
        : 'Could not restore purchases. Check your connection and try again.';
    }
  };
  const render = () => {
    const busy = checkoutBusy();
    products.replaceChildren();
    if (!bonus.disabled)
      bonus.textContent = isAdsRemoved() ? 'Claim Sunshine cover' : 'Watch an ad for Sunshine';
    for (const id of ['premium_books', 'no_ads'] as const) {
      const books = id === 'premium_books';
      const name = books ? 'Paper Lanterns + Winter Walk' : 'Remove ads';
      const owned = books ? ownsBooks() : isAdsRemoved();
      const price = catalog?.find((item) => item.id === id)?.price;
      if (owned) {
        products.append(books ? button('Play premium books', openBooks, 'gold') : node('span', '✓ Ad-free'));
      } else {
        const state = isPending(id) ? 'Pending' : (price ?? (catalog ? 'Unavailable' : 'Loading…'));
        const item = button(name + ' · ' + state, () => void purchase(id), books ? 'gold' : '');
        item.disabled = busy || !price || isPending(id);
        products.append(item);
      }
    }
    const restore = button('Restore purchases', () => void purchase());
    restore.disabled = busy;
    products.append(restore);
    if (awaitingPayment && !isPending(awaitingPayment)) {
      result.textContent = '';
      awaitingPayment = undefined;
    }
  };
  refreshShopSheet = render;
  render();
  void offers()
    .catch(() => [])
    .then((items) => {
      catalog = items;
      render();
    });
}
function rescue(hint: boolean) {
  outOfPressesModal = false;
  victoryOverlayEl.classList.add('hidden');
  engine.undo();
  if (hint) useHint();
}
function useHint() {
  const before = engine.getCurrentState().presses;
  if (!engine.triggerHint()) return false;
  el('instruction').textContent =
    (engine.getCurrentState().presses < before ? 'Rewound to a safe spot. ' : '') +
    'Stamp the outlined shape.';
  return true;
}

// Event bindings
btnStudioMenu.addEventListener('click', openStudioDrawer);
btnLevelHeader.addEventListener('click', openGalleryMap);
btnLevels.addEventListener('click', openGalleryMap);

btnUndo.addEventListener('click', () => {
  engine.undo();
});

btnReset.addEventListener('click', () => {
  unlockAudio();
  playUiTap();
  triggerUiTap();
  if (activeLevel.isSandbox) {
    engine.clearSandboxSheet();
    return;
  }
  loadPoster({ ...activeLevel, intro: false });
});

btnRotate.addEventListener('click', () => engine.rotateSelected());

btnPeekTarget.addEventListener('click', () => {
  unlockAudio();
  playUiTap();
  triggerUiTap();
  const next = !engine.isGhostOverlayActive();
  engine.setShowGhostOverlay(next);
  btnPeekTarget.classList.toggle('peeking', next);
  peekLabelEl.textContent = next ? 'ON' : 'GOAL';
});

btnHint.addEventListener('click', async () => {
  if (btnHint.disabled || requestingHint) return;
  unlockAudio();
  triggerUiTap();
  const today = getTodayKey();
  const free = save.usedHint !== today || isAdsRemoved() || !Capacitor.isNativePlatform();
  if (
    !free &&
    !window.confirm('Watch a rewarded ad for an extra hint? You can always peek at the goal for free.')
  )
    return;
  const generation = engine.getGeneration();
  requestingHint = true;
  btnHint.disabled = true;
  try {
    if (!free) {
      const granted = await showRewarded();
      if (generation !== engine.getGeneration()) return;
      if (!granted) {
        el('instruction').textContent = 'Ad unavailable. Tap the goal for a free peek.';
        return;
      }
    }
    if (useHint()) {
      save.usedHint = today;
      persistSave(save);
    }
  } finally {
    requestingHint = false;
    updateNavState();
  }
});
btnRush.addEventListener('click', openRush);

btnRushSkip.addEventListener('click', () => {
  if (!rushActive) return;
  unlockAudio();
  playUiTap();
  triggerUiTap();
  rushCombo = 1;
  rushTimeLeft = Math.max(0.5, rushTimeLeft - 3);
  updateRushHud();
  rushStageIndex += 1;
  loadPoster(getPressRushPoster(rushStageIndex, save.themeId, dayNumber(rushWeek)));
  statusPillEl.textContent = 'Skipped (−3s) · Fresh Rush print!';
});

btnDaily.addEventListener('click', () => {
  unlockAudio();
  playUiTap();
  triggerUiTap();
  loadPoster(dailyPage(getTodayKey(), save.themeId));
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
  const tool = activeLevel.tools[st.selectedToolIndex];
  const cycle = tool.secondaryInk ? shapes : shapes.slice(0, -1);
  const nextShape = cycle[(cycle.indexOf(tool.shape) + 1) % cycle.length];
  engine.setSandboxToolShape(st.selectedToolIndex, nextShape);
  activeLevel.tools[st.selectedToolIndex] = {
    ...activeLevel.tools[st.selectedToolIndex],
    shape: nextShape,
  };
  playUiTap();
  triggerUiTap();
  renderStampTray(st.selectedToolIndex, st.rotation);
});

el('album').onclick = openNotebook;
if (localDoodles) {
  el('btn-create').remove();
} else {
  el('btn-create').onclick = () => {
    try {
      const moves = engine.drawing();
      openInvite(encodeDrawing(moves), moves.length);
    } catch (err) {
      el('instruction').textContent = (err as Error).message;
    }
  };
}
btnSbClear.addEventListener('click', () => engine.clearSandboxSheet());

btnReplay.addEventListener('click', () => {
  unlockAudio();
  playUiTap();
  triggerUiTap();
  if (outOfPressesModal) {
    rescue(false);
    return;
  }
  if (rushCompleteModal) {
    loadPoster(getChromaPosterLevel(save.currentLevel, save.themeId));
    return;
  }
  loadPoster({ ...activeLevel, intro: false });
});

btnNext.addEventListener('click', () => {
  unlockAudio();
  playUiTap();
  triggerUiTap();
  if (rushCompleteModal) {
    startPressRush();
    return;
  }
  if (outOfPressesModal) {
    loadPoster({ ...activeLevel, intro: false });
    return;
  }
  const next = campaign(activeLevel) ? activeLevel.levelNumber + 1 : save.highestUnlocked;
  const ad = adPending;
  loadPoster(getChromaPosterLevel(next, save.themeId));
  if (ad) void maybeShowInterstitialAfterLevel(ad);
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

// Mobile browsers can require the end of a tap before allowing Web Audio.
// Capture it before the game handles the stamp, including taps that suppress click.
function resumeGameAudio() {
  unlockAudio();
  startStudioMusic();
}
const gestureOptions = { capture: true, passive: true };
window.addEventListener(
  'pointerdown',
  (event) => {
    if (event.pointerType === 'mouse') resumeGameAudio();
  },
  gestureOptions
);
for (const event of ['pointerup', 'touchend', 'click', 'keydown']) {
  window.addEventListener(event, resumeGameAudio, gestureOptions);
}

// Boot into active notebook page (no page-turn animation on initial load)
function acceptHash(launch = false) {
  if (location.hash.startsWith('#WB1-')) {
    try {
      loadPoster(readInvite(location.hash, save.themeId), false);
      return;
    } catch {
      if (launch) loadPoster(activeLevel, false);
      el('instruction').textContent = inviteError(location.hash);
      return;
    }
  }
  if (launch) loadPoster(activeLevel, false);
}
acceptHash(true);
if (!activeLevel.intro) save.started = true;
persistSave(save);
window.addEventListener('hashchange', () => acceptHash());
function refreshDay() {
  if (lastDay === getTodayKey()) return;
  lastDay = getTodayKey();
  updateNavState();
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) refreshDay();
});
window.setInterval(refreshDay, 60000);
