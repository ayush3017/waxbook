export interface PosterRecord {
  stars: number; // 1..3
  bestPresses: number;
}

export interface SaveData {
  currentLevel: number;
  highestUnlocked: number;
  streak: number;
  themeId: string;
  records: Record<number, PosterRecord>;
  dailyCompletedDates: string[];
  bestRushScore: number;
}

const SAVE_KEY = 'chromapress_save_v1';

// Unlock all 30 handcrafted posters during playtesting; flip to 1 before store packaging.
const INITIAL_UNLOCKED_LEVEL = 30;

const DEFAULT_SAVE: SaveData = {
  currentLevel: 1,
  highestUnlocked: INITIAL_UNLOCKED_LEVEL,
  streak: 0,
  themeId: 'auto',
  records: {},
  dailyCompletedDates: [],
  bestRushScore: 0,
};

export function getTodayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return { ...DEFAULT_SAVE };
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    return {
      ...DEFAULT_SAVE,
      ...parsed,
      highestUnlocked: Math.max(INITIAL_UNLOCKED_LEVEL, parsed.highestUnlocked ?? INITIAL_UNLOCKED_LEVEL),
      records: parsed.records ?? {},
      dailyCompletedDates: parsed.dailyCompletedDates ?? [],
    };
  } catch {
    return { ...DEFAULT_SAVE };
  }
}

export function persistSave(data: SaveData): void {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota issues
  }
}

export function recordPosterWin(
  data: SaveData,
  levelNumber: number,
  presses: number,
  stars: number
): SaveData {
  const prev = data.records[levelNumber];
  const nextRec: PosterRecord = {
    stars: prev ? Math.max(prev.stars, stars) : stars,
    bestPresses: prev ? Math.min(prev.bestPresses, presses) : presses,
  };
  const next: SaveData = {
    ...data,
    streak: data.streak + 1,
    highestUnlocked: Math.max(data.highestUnlocked, levelNumber + 1),
    records: { ...data.records, [levelNumber]: nextRec },
  };
  persistSave(next);
  return next;
}

export function recordRushScore(data: SaveData, score: number): SaveData {
  if (score <= data.bestRushScore) return data;
  const next: SaveData = { ...data, bestRushScore: score };
  persistSave(next);
  return next;
}

export function recordDailyWin(data: SaveData, dateKey: string): SaveData {
  const dates = data.dailyCompletedDates.includes(dateKey)
    ? data.dailyCompletedDates
    : [...data.dailyCompletedDates, dateKey];
  const next: SaveData = {
    ...data,
    streak: data.streak + 1,
    dailyCompletedDates: dates,
  };
  persistSave(next);
  return next;
}

export function getTotalStars(data: SaveData): number {
  return Object.values(data.records).reduce((sum, r) => sum + r.stars, 0);
}
