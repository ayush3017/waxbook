import { getTodayKey, streakOf, weekOf } from './calendar.ts';
import { books, freeBooks, mysteryFor, prints } from './illustrations.ts';
import { legacyPoster, type ChromaPosterLevel } from './levels.ts';
import { chapterFor, PAGES_PER_CHAPTER } from './chapters.ts';

export interface SaveData {
  currentLevel: number;
  highestUnlocked: number;
  streak: number;
  themeId: string;
  campaignVersion: number;
  records: Record<number, { stars: number; bestPresses: number; legacyArt?: string }>;
  dailyCompletedDates: string[];
  dailyArt: Record<string, string>;
  playDates: string[];
  bestRushScore: number;
  weeklyScores: Record<string, number>;
  pictures: number[];
  guestArt: string[];
  slots: (string | null)[];
  cover: string;
  usedHint?: string;
  extras: string[];
  started: boolean;
}

const key = 'chromapress_save_v1';

export function migrate(raw: Partial<SaveData>, today: string): SaveData {
  const dates = [...new Set(raw.dailyCompletedDates ?? [])].filter(
    (d) =>
      /^\d{4}-\d\d-\d\d$/.test(d) &&
      Number.isFinite(Date.parse(d + 'T00:00:00Z')) &&
      new Date(d + 'T00:00:00Z').toISOString().startsWith(d)
  );
  const playDates = [...new Set([...(raw.playDates ?? []), ...dates])];
  const records = { ...raw.records };
  // Keep prior stars, page access and collected art. A seeded puzzle's best
  // move count shouldn't compete with the new design on that page.
  if (!raw.campaignVersion) {
    for (const key of Object.keys(records)) {
      const page = Number(key);
      if (chapterFor(page)?.pages) {
        records[page] = { ...records[page], legacyArt: legacyPoster(page).target.join('') };
      }
    }
  }
  return {
    currentLevel: raw.currentLevel ?? 1,
    highestUnlocked: Math.max(raw.highestUnlocked ?? 1, 1),
    themeId: raw.themeId ?? 'auto',
    campaignVersion: 2,
    records,
    dailyCompletedDates: dates,
    dailyArt: raw.dailyArt ?? {},
    playDates,
    streak: streakOf(playDates, today),
    bestRushScore: raw.bestRushScore ?? 0,
    weeklyScores: raw.weeklyScores ?? {},
    pictures: raw.pictures ?? [],
    guestArt: raw.guestArt ?? [],
    slots: raw.slots ?? Array(6).fill(null),
    cover: raw.cover ?? 'classic',
    usedHint: raw.usedHint,
    extras: raw.extras ?? [],
    started: raw.started ?? Boolean(raw.currentLevel || dates.length),
  };
}

export function loadSave(): SaveData {
  try {
    return migrate(JSON.parse(localStorage.getItem(key) || '{}'), getTodayKey());
  } catch {
    return migrate({}, getTodayKey());
  }
}

export function persistSave(data: SaveData): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch {
    console.warn('Could not save notebook on this device');
  }
}

function addOnce<T>(list: T[], item: T): void {
  if (!list.includes(item)) list.push(item);
}

export function markDay(save: SaveData, day: string) {
  addOnce(save.playDates, day);
  save.streak = streakOf(save.playDates, day);
}

export function recordWin(
  save: SaveData,
  level: ChromaPosterLevel,
  presses: number,
  stars: number,
  today: string
) {
  markDay(save, today);
  const art = level.target.join('');
  if (level.isDaily && level.dailyDateKey) {
    addOnce(save.dailyCompletedDates, level.dailyDateKey);
    save.dailyArt[level.dailyDateKey] = art;
    const month = level.dailyDateKey.slice(0, 7);
    const earned = save.dailyCompletedDates.filter((d) => d.startsWith(month)).length;
    for (const tile of seasonArt(month).art.slice(0, earned)) addOnce(save.guestArt, tile);
  }
  if (level.illustration !== undefined) {
    addOnce(save.pictures, level.illustration);
  } else if (level.challenge) {
    addOnce(save.guestArt, art);
  } else if (!level.isDaily) {
    const n = level.levelNumber;
    const prev = save.records[n];
    if (prev?.legacyArt) addOnce(save.guestArt, prev.legacyArt);
    save.records[n] = {
      stars: Math.max(prev?.stars ?? 0, stars),
      bestPresses: prev?.legacyArt ? presses : Math.min(prev?.bestPresses ?? presses, presses),
    };
    save.highestUnlocked = Math.max(save.highestUnlocked, n + 1);
  }
  if (!save.slots.includes(art)) {
    const empty = save.slots.indexOf(null);
    if (empty >= 0) save.slots[empty] = art;
  }
  persistSave(save);
}

export function recordRushScore(save: SaveData, score: number, week: string, today: string) {
  if (score > 0) markDay(save, today);
  save.bestRushScore = Math.max(save.bestRushScore, score);
  save.weeklyScores[week] = Math.max(save.weeklyScores[week] ?? 0, score);
  persistSave(save);
}

export const getTotalStars = (save: SaveData) => Object.values(save.records).reduce((n, r) => n + r.stars, 0);

export function chapterProgress(save: SaveData, index: number): number {
  const start = index * PAGES_PER_CHAPTER + 1;
  let cleared = 0;
  for (let n = start; n < start + PAGES_PER_CHAPTER; n++) if (save.records[n]) cleared++;
  return cleared;
}

export function available(save: SaveData, id: number): boolean {
  return (
    id < 3 ||
    save.pictures.includes(id) ||
    (id < freeBooks * 3 && Object.keys(save.records).some((n) => +n % 5 === 0 && mysteryFor(+n) === id))
  );
}

// A monthly sticker sheet is filled in order by distinct Daily wins.
export const seasons = [
  ['Polar Night', 2],
  ['Candy Hearts', 3],
  ['Spring Buds', 0],
  ['Rainy Days', 2],
  ['Wildflowers', 0],
  ['Tide Pools', 1],
  ['Beach Picnic', 3],
  ['Meteor Shower', 4],
  ['Forest Friends', 5],
  ['Night Owls', 5],
  ['Stargazing', 4],
  ['Frosted Sea', 1],
] as const;
export function seasonArt(month: string) {
  const [name, book] = seasons[Number(month.slice(-2)) - 1];
  const art = Array.from({ length: 6 }, (_, i) =>
    prints[book * 3 + (i % 3)][1]
      .replaceAll(' ', '')
      .replace(/[1-7]/g, (d) => (i < 3 ? d : String(((+d << 1) | (+d >> 2)) & 7)))
  );
  return { name, book, art };
}

export interface Cover {
  id: string;
  name: string;
  color: string;
  art: number;
}
export function covers(save: SaveData): Cover[] {
  const all: Cover[] = [{ id: 'classic', name: 'Classic', color: '#443a39', art: 0 }];
  const weeks = new Map<string, number>();
  const months = new Map<string, number>();
  for (const d of save.dailyCompletedDates) {
    const week = weekOf(d),
      month = d.slice(0, 7);
    weeks.set(week, (weeks.get(week) ?? 0) + 1);
    months.set(month, (months.get(month) ?? 0) + 1);
  }
  let weekNo = 0;
  for (const week of [...weeks.keys()].sort()) {
    if (weeks.get(week)! < 3) continue;
    if (weekNo === 0) all.push({ id: 'meadow', name: 'Meadow', color: books[0][2], art: 0 });
    else {
      const set = weekNo % freeBooks;
      all.push({
        id: 'week-' + week,
        name: books[set][1] + ' · ' + week,
        color: books[set][2],
        art: set * 3,
      });
    }
    weekNo++;
  }
  books.forEach(([, name, color], i) => {
    if ([0, 1, 2].every((j) => save.pictures.includes(i * 3 + j))) {
      all.push({
        id: 'book' + i,
        name: i === 0 ? 'Rosewood' : name,
        color: i === 0 ? '#90435d' : color,
        art: i * 3 + 1,
      });
    }
  });
  for (const [month, count] of months) {
    if (count >= 6) {
      const { book, name } = seasonArt(month);
      all.push({ id: month, name: name + ' · ' + month, color: books[book][2], art: book * 3 + 2 });
    }
  }
  if (Object.values(save.weeklyScores).some((score) => score >= 1200)) {
    all.push({ id: 'rush', name: 'Lightning', color: '#522e8c', art: 7 });
  }
  if (save.extras.includes('sunshine'))
    all.push({ id: 'sunshine', name: 'Sunshine', color: '#ab5117', art: 3 });
  return all;
}
