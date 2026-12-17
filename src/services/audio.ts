// Tactile Risograph Printshop procedural audio: woodblock clicks, hydraulic stamp thuds, paper rustle & studio chimes

const SOUND_PREF_KEY = 'waxbook_sound_v1';

function loadSoundPref(): boolean {
  try {
    return localStorage.getItem(SOUND_PREF_KEY) !== '0';
  } catch {
    return true;
  }
}

let ctx: AudioContext | null = null;
let noiseBuffer: AudioBuffer | null = null;
let soundEnabled = loadSoundPref();

function ensureContext(): AudioContext | null {
  if (!soundEnabled || typeof window === 'undefined') return null;
  if (ctx && (ctx.state === 'closed' || (ctx.state as string) === 'interrupted')) {
    try {
      if (ctx.state !== 'closed') void ctx.close().catch(() => {});
    } catch {
      // ignore
    }
    ctx = null;
  }
  if (!ctx) {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    try {
      ctx = new AudioCtx();
      createNoiseBuffer(ctx);
    } catch {
      // A blocked audio context must not prevent stamping or a later retry.
      ctx = null;
      return null;
    }
  }
  if (ctx.state !== 'running') {
    void ctx.resume().catch(() => {});
  }
  return ctx;
}

function createNoiseBuffer(audioCtx: AudioContext): void {
  const length = Math.floor(audioCtx.sampleRate * 0.25);
  const buffer = audioCtx.createBuffer(1, length, audioCtx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  noiseBuffer = buffer;
}

export function unlockAudio(): void {
  ensureContext();
}

export function isSoundEnabled(): boolean {
  return soundEnabled;
}

export function setSoundEnabled(next: boolean): void {
  soundEnabled = next;
  try {
    localStorage.setItem(SOUND_PREF_KEY, next ? '1' : '0');
  } catch {
    // ignore
  }
}

/**
 * Heavy weighted hydraulic rubber-stamp THUNK + wet ink press onto cotton paper!
 */
export function playStampPress(isDual = false): void {
  const audioCtx = ensureContext();
  if (!audioCtx || !noiseBuffer) return;

  const now = audioCtx.currentTime;

  // 1. Deep weighted wooden press body thump
  const sub = audioCtx.createOscillator();
  const subG = audioCtx.createGain();
  sub.type = 'sine';
  sub.frequency.setValueAtTime(155, now);
  sub.frequency.exponentialRampToValueAtTime(46, now + 0.11);
  subG.gain.setValueAtTime(0.001, now);
  subG.gain.linearRampToValueAtTime(0.32, now + 0.006);
  subG.gain.exponentialRampToValueAtTime(0.0008, now + 0.15);
  sub.connect(subG);
  subG.connect(audioCtx.destination);
  sub.start(now);
  sub.stop(now + 0.17);

  // 2. Matte rubber slap + wet ink soak transient
  const src = audioCtx.createBufferSource();
  src.buffer = noiseBuffer;
  const bp = audioCtx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(680, now);
  bp.frequency.exponentialRampToValueAtTime(240, now + 0.08);
  bp.Q.value = 1.6;
  const ng = audioCtx.createGain();
  ng.gain.setValueAtTime(0.24, now);
  ng.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
  src.connect(bp);
  bp.connect(ng);
  ng.connect(audioCtx.destination);
  src.start(now);
  src.stop(now + 0.1);

  // 3. Subtle tonal print-register chime (or harmonic pair for duo/mirror stamps)
  const tones = isDual ? [440, 659.25] : [392];
  tones.forEach((f, idx) => {
    const start = now + 0.015 + idx * 0.025;
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(f, start);
    g.gain.setValueAtTime(0.001, start);
    g.gain.linearRampToValueAtTime(0.075, start + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0007, start + 0.14);
    osc.connect(g);
    g.connect(audioCtx.destination);
    osc.start(start);
    osc.stop(start + 0.16);
  });
}

/**
 * Crisp hardwood stamp block 90-degree detent click!
 */
export function playBlockRotate(): void {
  const audioCtx = ensureContext();
  if (!audioCtx) return;
  const now = audioCtx.currentTime;

  const osc = audioCtx.createOscillator();
  const g = audioCtx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(840, now);
  osc.frequency.exponentialRampToValueAtTime(360, now + 0.032);
  g.gain.setValueAtTime(0.001, now);
  g.gain.linearRampToValueAtTime(0.14, now + 0.003);
  g.gain.exponentialRampToValueAtTime(0.0008, now + 0.042);
  osc.connect(g);
  g.connect(audioCtx.destination);
  osc.start(now);
  osc.stop(now + 0.05);
}

/**
 * Feather-light wooden registration tick as stamp snaps from cell to cell.
 */
export function playGridHover(): void {
  const audioCtx = ensureContext();
  if (!audioCtx) return;
  const now = audioCtx.currentTime;

  const osc = audioCtx.createOscillator();
  const g = audioCtx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(620, now);
  osc.frequency.exponentialRampToValueAtTime(420, now + 0.016);
  g.gain.setValueAtTime(0.001, now);
  g.gain.linearRampToValueAtTime(0.036, now + 0.002);
  g.gain.exponentialRampToValueAtTime(0.0008, now + 0.02);
  osc.connect(g);
  g.connect(audioCtx.destination);
  osc.start(now);
  osc.stop(now + 0.024);
}

/**
 * Dry kraft masking tape peel rustle!
 */
export function playTapePeel(): void {
  const audioCtx = ensureContext();
  if (!audioCtx || !noiseBuffer) return;
  const now = audioCtx.currentTime;

  const src = audioCtx.createBufferSource();
  src.buffer = noiseBuffer;
  const hp = audioCtx.createBiquadFilter();
  hp.type = 'bandpass';
  hp.frequency.setValueAtTime(2400, now);
  hp.frequency.linearRampToValueAtTime(4400, now + 0.14);
  hp.Q.value = 1.4;

  const g = audioCtx.createGain();
  g.gain.setValueAtTime(0.001, now);
  g.gain.linearRampToValueAtTime(0.15, now + 0.02);
  g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

  src.connect(hp);
  hp.connect(g);
  g.connect(audioCtx.destination);
  src.start(now);
  src.stop(now + 0.18);
}

/**
 * Effervescent solvent lift fizz when pressing a Bleach plate!
 */
export function playBleachFizz(): void {
  const audioCtx = ensureContext();
  if (!audioCtx || !noiseBuffer) return;
  const now = audioCtx.currentTime;

  const src = audioCtx.createBufferSource();
  src.buffer = noiseBuffer;
  const hp = audioCtx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.setValueAtTime(3400, now);

  const g = audioCtx.createGain();
  g.gain.setValueAtTime(0.001, now);
  g.gain.linearRampToValueAtTime(0.13, now + 0.015);
  g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);

  src.connect(hp);
  hp.connect(g);
  g.connect(audioCtx.destination);
  src.start(now);
  src.stop(now + 0.22);

  const osc = audioCtx.createOscillator();
  const og = audioCtx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(520, now);
  osc.frequency.exponentialRampToValueAtTime(1120, now + 0.14);
  og.gain.setValueAtTime(0.001, now);
  og.gain.linearRampToValueAtTime(0.08, now + 0.01);
  og.gain.exponentialRampToValueAtTime(0.0008, now + 0.16);
  osc.connect(og);
  og.connect(audioCtx.destination);
  osc.start(now);
  osc.stop(now + 0.18);
}

/**
 * Crisp realistic notebook page-turn paper swish when flipping to the next puzzle!
 */
export function playPageTurn(): void {
  const audioCtx = ensureContext();
  if (!audioCtx || !noiseBuffer) return;
  const now = audioCtx.currentTime;

  const src = audioCtx.createBufferSource();
  src.buffer = noiseBuffer;
  const bp = audioCtx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(1100, now);
  bp.frequency.exponentialRampToValueAtTime(2800, now + 0.09);
  bp.frequency.exponentialRampToValueAtTime(780, now + 0.22);
  bp.Q.value = 1.1;

  const g = audioCtx.createGain();
  g.gain.setValueAtTime(0.001, now);
  g.gain.linearRampToValueAtTime(0.22, now + 0.045);
  g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

  src.connect(bp);
  bp.connect(g);
  g.connect(audioCtx.destination);
  src.start(now);
  src.stop(now + 0.25);
}

/**
 * Quick sheet-undo paper flip swish.
 */
export function playUndo(): void {
  const audioCtx = ensureContext();
  if (!audioCtx) return;
  const now = audioCtx.currentTime;

  const osc = audioCtx.createOscillator();
  const g = audioCtx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(480, now);
  osc.frequency.exponentialRampToValueAtTime(240, now + 0.075);
  g.gain.setValueAtTime(0.001, now);
  g.gain.linearRampToValueAtTime(0.09, now + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0008, now + 0.09);
  osc.connect(g);
  g.connect(audioCtx.destination);
  osc.start(now);
  osc.stop(now + 0.1);
}

/**
 * Warm analog print-studio major-9th completion chord!
 */
export function playPosterComplete(): void {
  const audioCtx = ensureContext();
  if (!audioCtx) return;
  const now = audioCtx.currentTime;
  const notes = [392.0, 493.88, 587.33, 739.99, 880.0]; // Gmaj9

  notes.forEach((freq, i) => {
    const start = now + i * 0.052;
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = i === 0 ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(freq, start);
    g.gain.setValueAtTime(0.0008, start);
    g.gain.linearRampToValueAtTime(0.115, start + 0.018);
    g.gain.exponentialRampToValueAtTime(0.0007, start + 0.85);
    osc.connect(g);
    g.connect(audioCtx.destination);
    osc.start(start);
    osc.stop(start + 0.9);
  });
}

export function playStarChime(starIndex: number): void {
  const audioCtx = ensureContext();
  if (!audioCtx) return;
  const now = audioCtx.currentTime;
  const notes = [587.33, 739.99, 880.0];
  const osc = audioCtx.createOscillator();
  const g = audioCtx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(notes[starIndex % notes.length], now);
  g.gain.setValueAtTime(0.001, now);
  g.gain.linearRampToValueAtTime(0.095, now + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0007, now + 0.3);
  osc.connect(g);
  g.connect(audioCtx.destination);
  osc.start(now);
  osc.stop(now + 0.33);
}

export function playRushTick(urgent: boolean): void {
  const audioCtx = ensureContext();
  if (!audioCtx) return;
  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const g = audioCtx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(urgent ? 940 : 580, now);
  g.gain.setValueAtTime(0.001, now);
  g.gain.linearRampToValueAtTime(urgent ? 0.085 : 0.04, now + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0008, now + 0.042);
  osc.connect(g);
  g.connect(audioCtx.destination);
  osc.start(now);
  osc.stop(now + 0.05);
}

export function playUiTap(): void {
  const audioCtx = ensureContext();
  if (!audioCtx) return;
  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const g = audioCtx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(680, now);
  osc.frequency.exponentialRampToValueAtTime(440, now + 0.022);
  g.gain.setValueAtTime(0.001, now);
  g.gain.linearRampToValueAtTime(0.06, now + 0.003);
  g.gain.exponentialRampToValueAtTime(0.0008, now + 0.028);
  osc.connect(g);
  g.connect(audioCtx.destination);
  osc.start(now);
  osc.stop(now + 0.032);
}
