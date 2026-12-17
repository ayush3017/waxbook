import {
  buildConstructedPoster,
  getDailyPosterLevel,
  type ChromaPosterLevel,
  type StampTool,
  type SolutionStep,
} from './levels.ts';
import { getRisoPaletteForLevel } from './palettes.ts';
import { dayNumber } from './calendar.ts';

export const books = [
  ['Pocket Garden', 'Meadow', '#19554c'],
  ['Underwater World', 'Lagoon', '#145777'],
  ['Midnight Dreams', 'Twilight', '#493572'],
  ['Sweet Treats', 'Sorbet', '#a53458'],
  ['Outer Space', 'Orbit', '#243557'],
  ['Cozy Animals', 'Cinnamon', '#8f4a34'],
  ['Paper Lanterns', 'Festival', '#9c342c'],
  ['Winter Walk', 'Snowfall', '#345982'],
] as const;
export const freeBooks = 6;

// Each design is a small print separated into its blue, pink and yellow layers.
// Every piece can actually be stamped with the engine's normal rotation and clamping rules.
export const prints = [
  ['First bloom', '00200 02220 00200 05550 00500'],
  ['Strawberry', '00500 05550 22222 24242 02220'],
  ['Toadstool', '00600 06460 64646 00400 00400'],
  ['Goldfish', '00000 06601 67661 06601 00000'],
  ['Jellyfish', '03330 32223 37373 01010 10101'],
  ['Little crab', '60006 06060 67676 06660 60006'],
  ['Crescent', '00440 04400 04402 04400 00440'],
  ['Lucky star', '00400 44644 04640 04640 04040'],
  ['Dream cloud', '00300 03130 31113 00000 01010'],
  ['Ice pop', '02220 02620 06660 06660 00400'],
  ['Cupcake', '00200 03330 32323 06660 06460'],
  ['Candy heart', '02020 22222 22622 02220 00200'],
  ['Rocket', '00200 02120 02120 22322 04640'],
  ['Saturn', '00330 03334 44444 43330 03300'],
  ['Visitor', '50005 05550 57575 55555 05050'],
  ['Ginger cat', '60006 66666 67676 66266 06660'],
  ['Paw print', '03030 30303 00200 02220 22022'],
  ['Little owl', '30003 33333 34343 33633 04040'],
  ['Lantern', '00700 06660 62426 06660 00400'],
  ['Paper fan', '22222 62626 06660 00400 00700'],
  ['Firework', '10401 02020 44644 02020 10401'],
  ['Fir tree', '00500 05550 00500 55555 00600'],
  ['Mittens', '02200 02220 22220 02220 01110'],
  ['Snowflake', '10101 01110 11311 01110 10101'],
] as const;

export function illustration(id: number, theme: string, intro = false, variant = 0): ChromaPosterLevel {
  const [title, pixels] = prints[id];
  const target = [...pixels.replaceAll(' ', '')].map((digit) => {
    const ink = Number(digit);
    return ((ink << variant) | (ink >> (3 - variant))) & 7;
  });
  const tools: StampTool[] = [];
  const solution: SolutionStep[] = [];
  const names = { 1: 'Blue', 2: 'Pink', 4: 'Yellow' };
  for (const ink of [2, 4, 1] as const) {
    const cells = target.flatMap((value, i) => (value & ink ? [i] : []));
    if (!cells.length) continue;
    // Split large layers into two stamps so the print is still a placement puzzle.
    const pieces =
      cells.length > 7
        ? [cells.slice(0, Math.ceil(cells.length / 2)), cells.slice(Math.ceil(cells.length / 2))]
        : [cells];
    for (const piece of pieces) {
      const col = Math.min(...piece.map((i) => i % 5));
      const row = Math.floor(piece[0] / 5);
      const cut = piece.map((i) => (i - row * 5 - col).toString(36)).join('');
      const toolIndex = tools.length;
      const shape = id === 0 ? (ink === 2 ? 'plus' : 'T4') : (`cut:${cut}` as const);
      tools.push({ id: 'art' + toolIndex, ink, shape, label: names[ink], uses: 1 });
      solution.push({ toolIndex, col: id === 0 ? 2 : col, row: id === 0 && ink === 2 ? 1 : row, rot: 0 });
    }
  }
  const level = buildConstructedPoster({
    levelNumber: 10000 + id,
    title,
    gridSize: 5,
    palette: getRisoPaletteForLevel(1, theme),
    tools,
    solution,
    extraBudget: 0,
    hintText:
      id === 0
        ? 'Can you make green without a green stamp?'
        : 'Use each stamp once. Layer colors to match the goal.',
  });
  return { ...level, illustration: id, intro };
}

export function dailyPage(day: string, theme: string): ChromaPosterLevel {
  const n = dayNumber(day);
  // A new Sunday illustration. Cycle inks on the next tour of the books.
  if (n % 7 === 3) {
    const week = Math.floor(n / 7);
    const id = week % (freeBooks * 3);
    const variant = Math.floor(week / (freeBooks * 3)) % 3;
    // The flower's copy and blue T depend on its original palette.
    if (id !== 0 || variant === 0) {
      return { ...illustration(id, theme, false, variant), isDaily: true, dailyDateKey: day };
    }
  }
  const level = getDailyPosterLevel(day, theme);
  return { ...level, title: 'Daily print', hintText: level.hintText.replace('studio target', 'goal') };
}

export function mysteryFor(page: number): number {
  return (Math.floor(page / 5) + 2) % (freeBooks * 3);
}
