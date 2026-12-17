// Calendar arithmetic uses UTC days for local date labels so DST never shifts a reward.
export function getTodayKey(now = new Date()): string {
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-');
}

export function dayNumber(key: string): number {
  return Date.parse(key + 'T00:00:00Z') / 86400000;
}

export function moveDay(key: string, delta: number): string {
  return new Date((dayNumber(key) + delta) * 86400000).toISOString().slice(0, 10);
}

export function weekOf(key: string): string {
  return moveDay(key, -((dayNumber(key) + 3) % 7));
}

// Play Games resets at Sunday 00:00 in a fixed UTC−7 zone, including in winter.
// Game Center's recurring board uses the same instant. Daily rewards stay local.
export function nativeRushStart(now = Date.now()): number {
  const first = Date.UTC(1970, 0, 4, 7);
  const week = 7 * 86400000;
  return first + Math.floor((now - first) / week) * week;
}

export function streakOf(dates: string[], today: string): number {
  const days = new Set(dates);
  const last = days.has(today) ? today : moveDay(today, -1);
  let count = 0;
  while (days.has(moveDay(last, -count))) count++;
  return count;
}

export function weeklyDates(dates: string[], today: string): string[] {
  const week = weekOf(today);
  return [...new Set(dates)].filter((d) => weekOf(d) === week && d <= today).sort();
}
