// Warm upbeat lo-fi print-studio Rhodes & marimba groove (104 BPM) tucked cleanly under tactile stamp SFX

let audioCtx: AudioContext | null = null;
let masterGain: GainNode | null = null;
let noiseBuffer: AudioBuffer | null = null;

const MASTER_VOLUME = 0.26;
const MUSIC_PREF_KEY = 'waxbook_music_v1';

function loadMusicPref(): boolean {
  try {
    return localStorage.getItem(MUSIC_PREF_KEY) !== '0';
  } catch {
    return true;
  }
}

let musicEnabled = loadMusicPref();
let started = false;
let step = 0;
let lifecycleBound = false;
let lastAudioTime = -1;
let stalledTicks = 0;
let lastResumeAttemptMs = 0;

// Sunny studio jazz-hop progression: Gmaj7 -> Em9 -> Cmaj7 -> D13
const CHORDS: number[][] = [
  [196.0, 246.94, 293.66, 369.99], // Gmaj7
  [164.81, 246.94, 293.66, 369.99], // Em9
  [130.81, 196.0, 246.94, 329.63], // Cmaj7
  [146.83, 220.0, 261.63, 329.63], // D9sus
];
const MELODY = [587.33, 659.25, 739.99, 880.0, 739.99, 659.25, 587.33, 493.88];

function getAudioContextCtor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  return (
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext ||
    null
  );
}

function buildGraph(): AudioContext | null {
  const AudioCtx = getAudioContextCtor();
  if (!AudioCtx) return null;

  if (audioCtx) {
    try {
      audioCtx.onstatechange = null;
      if (audioCtx.state !== 'closed') {
        void audioCtx.close().catch(() => {});
      }
    } catch {
      // ignore teardown errors
    }
  }

  const nextCtx = new AudioCtx();
  audioCtx = nextCtx;
  lastAudioTime = -1;
  stalledTicks = 0;

  masterGain = nextCtx.createGain();
  masterGain.gain.value = musicEnabled ? MASTER_VOLUME : 0.0001;
  masterGain.connect(nextCtx.destination);

  const len = Math.floor(nextCtx.sampleRate * 0.04);
  noiseBuffer = nextCtx.createBuffer(1, len, nextCtx.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

  nextCtx.onstatechange = () => {
    if (audioCtx !== nextCtx) return;
    if (
      started &&
      musicEnabled &&
      typeof document !== 'undefined' &&
      !document.hidden &&
      nextCtx.state !== 'running'
    ) {
      window.setTimeout(() => resumeAudioContext(false), 150);
    }
  };

  return nextCtx;
}

function playSilentUnlockPulse(ctx: AudioContext): void {
  try {
    const buf = ctx.createBuffer(1, 1, ctx.sampleRate);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(ctx.destination);
    src.start(0);
  } catch {
    // ignore
  }
}

function resumeAudioContext(fromGesture: boolean): void {
  if (!started || !musicEnabled) return;
  if (typeof document !== 'undefined' && document.hidden) return;

  if (!audioCtx || audioCtx.state === 'closed') {
    buildGraph();
  }
  if (!audioCtx) return;

  if (fromGesture && (audioCtx.state as string) === 'interrupted') {
    const rebuilt = buildGraph();
    if (rebuilt) {
      playSilentUnlockPulse(rebuilt);
      void rebuilt.resume().catch(() => {});
    }
    return;
  }

  if (audioCtx.state !== 'running') {
    const nowMs = Date.now();
    if (!fromGesture && nowMs - lastResumeAttemptMs < 120) return;
    lastResumeAttemptMs = nowMs;

    const targetCtx = audioCtx;
    if (fromGesture) {
      playSilentUnlockPulse(targetCtx);
    }
    void targetCtx
      .resume()
      .then(() => {
        if (audioCtx === targetCtx && fromGesture && targetCtx.state !== 'running') {
          const rebuilt = buildGraph();
          if (rebuilt) {
            playSilentUnlockPulse(rebuilt);
            void rebuilt.resume().catch(() => {});
          }
        }
      })
      .catch(() => {
        if (audioCtx === targetCtx && fromGesture) {
          const rebuilt = buildGraph();
          if (rebuilt) {
            playSilentUnlockPulse(rebuilt);
            void rebuilt.resume().catch(() => {});
          }
        }
      });
  }
}

function bindLifecycle(): void {
  if (lifecycleBound || typeof window === 'undefined' || typeof document === 'undefined') return;
  lifecycleBound = true;

  const scheduleForegroundResume = () => {
    if (!started || !musicEnabled || document.hidden) return;
    stalledTicks = 0;
    resumeAudioContext(false);
    window.setTimeout(() => resumeAudioContext(false), 250);
    window.setTimeout(() => resumeAudioContext(false), 750);
  };

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      stalledTicks = 0;
      if (audioCtx && audioCtx.state === 'running') {
        void audioCtx.suspend().catch(() => {});
      }
    } else {
      scheduleForegroundResume();
    }
  });

  window.addEventListener('pageshow', scheduleForegroundResume);
  window.addEventListener('focus', scheduleForegroundResume);

  const onUserGesture = () => {
    if (!started || !musicEnabled) return;
    if (stalledTicks > 0) {
      const rebuilt = buildGraph();
      if (rebuilt) {
        playSilentUnlockPulse(rebuilt);
        void rebuilt.resume().catch(() => {});
      }
      return;
    }
    if (!audioCtx || audioCtx.state !== 'running') {
      resumeAudioContext(true);
    }
  };
  window.addEventListener('pointerdown', onUserGesture, { passive: true, capture: true });
  window.addEventListener('touchstart', onUserGesture, { passive: true, capture: true });
}

function ensureGraph(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  bindLifecycle();
  if (!audioCtx || audioCtx.state === 'closed') {
    buildGraph();
  }
  if (audioCtx && audioCtx.state !== 'running') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playRhodesChord(now: number, freqs: number[]): void {
  if (!audioCtx || !masterGain) return;
  const lp = audioCtx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(1150, now);
  lp.frequency.exponentialRampToValueAtTime(540, now + 1.4);

  const cg = audioCtx.createGain();
  cg.gain.setValueAtTime(0.0001, now);
  cg.gain.linearRampToValueAtTime(0.18, now + 0.03);
  cg.gain.exponentialRampToValueAtTime(0.0008, now + 1.5);
  lp.connect(cg);
  cg.connect(masterGain);

  freqs.forEach((f, idx) => {
    const osc = audioCtx!.createOscillator();
    osc.type = idx === 0 ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(f, now);
    const vg = audioCtx!.createGain();
    vg.gain.value = idx === 0 ? 0.36 : 0.22;
    osc.connect(vg);
    vg.connect(lp);
    osc.start(now);
    osc.stop(now + 1.55);
  });
}

function playMarimba(now: number, freq: number): void {
  if (!audioCtx || !masterGain) return;
  const osc = audioCtx.createOscillator();
  const g = audioCtx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, now);
  g.gain.setValueAtTime(0.0001, now);
  g.gain.linearRampToValueAtTime(0.075, now + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0007, now + 0.26);
  osc.connect(g);
  g.connect(masterGain);
  osc.start(now);
  osc.stop(now + 0.28);
}

function playBrush(now: number, accent: boolean): void {
  if (!audioCtx || !masterGain || !noiseBuffer) return;
  const src = audioCtx.createBufferSource();
  src.buffer = noiseBuffer;
  const hp = audioCtx.createBiquadFilter();
  hp.type = 'bandpass';
  hp.frequency.value = accent ? 4800 : 6200;
  const g = audioCtx.createGain();
  g.gain.setValueAtTime(0.0001, now);
  g.gain.linearRampToValueAtTime(accent ? 0.05 : 0.025, now + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0006, now + 0.035);
  src.connect(hp);
  hp.connect(g);
  g.connect(masterGain);
  src.start(now);
  src.stop(now + 0.042);
}

function tickGroove(): void {
  if (!musicEnabled || !audioCtx || !masterGain) return;
  if (typeof document !== 'undefined' && document.hidden) return;
  if (audioCtx.state !== 'running') {
    const nowMs = Date.now();
    if (nowMs - lastResumeAttemptMs >= 1000) {
      resumeAudioContext(false);
    }
    return;
  }

  const now = audioCtx.currentTime;
  if (lastAudioTime >= 0 && now === lastAudioTime) {
    stalledTicks += 1;
    if (stalledTicks >= 4) {
      stalledTicks = 0;
      const rebuilt = buildGraph();
      if (rebuilt) void rebuilt.resume().catch(() => {});
    }
    return;
  }
  stalledTicks = 0;
  lastAudioTime = now;

  const bar = Math.floor(step / 8) % CHORDS.length;
  const sub = step % 8;

  // Warm Rhodes stabs on beat 1 and syncopated "and of 3"
  if (sub === 0 || sub === 5) {
    playRhodesChord(now, CHORDS[bar]);
  }
  // Soft jazzy brush swing on offbeats
  if (sub % 2 === 1) {
    playBrush(now, sub === 3 || sub === 7);
  }
  // Occasional woody marimba melody note
  if (sub === 2 || sub === 6 || (sub === 7 && bar % 2 === 1)) {
    playMarimba(now, MELODY[(bar * 2 + sub) % MELODY.length]);
  }

  step = (step + 1) % 32;
}

export function startStudioMusic(): void {
  const ctx = ensureGraph();
  if (!ctx) return;
  if (!started) {
    started = true;
    window.setInterval(tickGroove, 288); // 104 BPM 8th-note groove
  }
  resumeAudioContext(true);
}

export function isMusicEnabled(): boolean {
  return musicEnabled;
}

export function setMusicEnabled(next: boolean): void {
  musicEnabled = next;
  try {
    localStorage.setItem(MUSIC_PREF_KEY, next ? '1' : '0');
  } catch {
    // ignore
  }
  const ctx = ensureGraph();
  if (ctx && masterGain) {
    const now = ctx.currentTime;
    masterGain.gain.cancelScheduledValues(now);
    masterGain.gain.setTargetAtTime(next ? MASTER_VOLUME : 0.0001, now, 0.14);
  }
  if (next && !started) {
    startStudioMusic();
  } else if (next) {
    resumeAudioContext(true);
  }
}
