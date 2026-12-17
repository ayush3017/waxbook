import { books, freeBooks, prints, illustration, dailyPage } from './game/illustrations';
import { chapters, PAGES_PER_CHAPTER, TOTAL_HANDCRAFTED_POSTERS } from './game/chapters';
import { getChromaPosterLevel, type ChromaPosterLevel } from './game/levels';
import { getTodayKey, moveDay, streakOf, weeklyDates, weekOf } from './game/calendar';
import {
  available,
  covers,
  chapterProgress,
  seasonArt,
  persistSave,
  type SaveData,
  type Cover,
} from './game/storage';
import { RISO_PALETTES } from './game/palettes';

export const el = (id: string) => document.getElementById(id)!;
export function node(tag: string, text = '', cls = '') {
  const element = document.createElement(tag);
  element.textContent = text;
  element.className = cls;
  return element;
}
export function button(label: string, fn: () => void, cls = '') {
  const b = document.createElement('button');
  b.className = 'paper-btn ' + cls;
  b.textContent = label;
  b.onclick = fn;
  return b;
}
export function pixel(art: string, hidden = false) {
  const n = Math.sqrt(art.length);
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'pixel');
  svg.setAttribute('viewBox', '0 0 ' + n * 10 + ' ' + n * 10);
  svg.setAttribute('aria-hidden', 'true');
  let body = '';
  for (let i = 0; i < art.length; i++) {
    if (!Number(art[i])) continue;
    const fill = hidden ? '#d0c9bc' : RISO_PALETTES[0].mixes[Number(art[i])];
    body +=
      '<g transform="translate(' +
      (i % n) * 10 +
      ' ' +
      Math.floor(i / n) * 10 +
      ')"><rect x=".2" y=".2" width="9.6" height="9.6" rx="1" fill="' +
      fill +
      '"/><path d="M.5 5 4 .5M.5 9 7 .5M4 9.5 9.5 2.5M7 9.5 9.5 6" stroke="white" stroke-opacity=".25" stroke-width=".9"/></g>';
  }
  svg.innerHTML = body;
  return svg;
}
export function sticker(art: string, missing = false) {
  const frame = node('span', '', 'sticker' + (missing ? ' missing' : ''));
  frame.append(pixel(art, missing));
  return frame;
}
export const picture = (id: number) => prints[id][1].replaceAll(' ', '');
export function coverCard(cover: Cover) {
  const c = node('div', 'Waxbook', 'cover');
  c.style.setProperty('--cover', cover.color);
  c.append(pixel(picture(cover.art)), node('small', cover.name));
  return c;
}
export function ribbon(save: SaveData, level: ChromaPosterLevel) {
  const today = getTodayKey();
  const daily = level.isDaily,
    id = level.illustration,
    book = Math.floor((id ?? 0) / 3);
  const group = node('span', '', 'strip');
  const dates = weeklyDates(save.dailyCompletedDates, today);
  const summary = node('span', '', 'summary');
  const activity = streakOf(save.playDates, today);
  const cover = covers(save).find((c) => c.id === save.cover);
  el('app').style.setProperty('--cover', cover?.color ?? '#443a39');
  el('app').classList.toggle('decorated', Boolean(cover && cover.id !== 'classic'));
  let label = 'My sketchbook';
  if (daily) {
    label = 'Daily  /  This week';
    for (let i = 0; i < 3; i++) {
      const day = dates[i];
      group.append(
        sticker(day ? (save.dailyArt[day] ?? dailyPage(day, 'auto').target.join('')) : picture(i), !day)
      );
    }
    summary.textContent = dates.length + ' of 7 days';
    summary.append(node('span', dates.length >= 3 ? 'Weekly set complete' : '3 days earn Meadow'));
  } else if (id !== undefined) {
    label = books[book][0] + '  /  Sketchbook';
    let count = 0;
    for (const i of [book * 3 + 1, book * 3 + 2, book * 3]) {
      const got = save.pictures.includes(i);
      if (got) count++;
      group.append(sticker(picture(i), !got && (i === id || !available(save, i))));
    }
    summary.textContent = count + ' of 3 collected';
    summary.append(node('span', count === 3 ? 'Set complete!' : 'View sketchbook'));
  } else {
    const samples = save.slots.filter(Boolean).slice(0, 3);
    for (let i = 0; i < 3; i++) group.append(sticker(samples[i] ?? picture(i), !samples[i]));
    const index = Math.floor((level.levelNumber - 1) / PAGES_PER_CHAPTER);
    const chapter = !level.challenge && !level.isRush && !level.isSandbox && chapters[index];
    if (chapter) {
      const count = chapterProgress(save, index);
      label = 'Chapter ' + (index + 1) + '  /  ' + chapter.name;
      summary.textContent = count + ' of ' + PAGES_PER_CHAPTER + ' pages';
      summary.append(node('span', count === PAGES_PER_CHAPTER ? 'Sticker earned!' : 'View sketchbook'));
    } else {
      summary.textContent = activity ? activity + ' day streak' : 'Start a collection';
      summary.append(node('span', dates.length + ' Daily wins this week'));
    }
  }
  group.append(summary, node('span', '›', 'arrow'));
  el('album').replaceChildren(node('span', label, 'eyebrow'), group);
}

export function chapterMap(body: HTMLElement, save: SaveData, play: (level: ChromaPosterLevel) => void) {
  const startPage = (n: number) => play(getChromaPosterLevel(n, save.themeId));
  const counts = chapters.map((_, i) => chapterProgress(save, i));
  const completed = counts.filter((n) => n === PAGES_PER_CHAPTER).length;
  const progress = node('div', '', 'campaign-progress');
  const total = node(
    'strong',
    counts.reduce((sum, n) => sum + n, 0) + ' / ' + TOTAL_HANDCRAFTED_POSTERS + ' pages'
  );
  total.append(node('small', completed + ' / ' + chapters.length + ' chapter stickers'));
  progress.append(
    total,
    button('Play ' + save.highestUnlocked + ' →', () => startPage(save.highestUnlocked), 'gold')
  );
  const map = node('div', '', 'chapter-map');
  body.replaceChildren(progress, map);

  const count = Math.max(chapters.length, Math.ceil(save.highestUnlocked / PAGES_PER_CHAPTER));
  for (let i = 0; i < count; i++) {
    const start = i * PAGES_PER_CHAPTER + 1;
    const end = start + PAGES_PER_CHAPTER - 1;
    const chapter = chapters[i];
    const title = chapter?.name ?? 'Endless ' + (i - chapters.length + 1);
    const cleared = counts[i] ?? chapterProgress(save, i);
    const complete = cleared === PAGES_PER_CHAPTER;
    const section = document.createElement('details');
    section.className = 'chapter-section';
    section.name = 'waxbook-chapters';
    const current = save.currentLevel >= start && save.currentLevel <= end;
    section.open = current;
    const header = node('summary', '', 'chapter-header');
    const label = node('span', title);
    label.prepend(node('small', 'CH ' + String(i + 1).padStart(2, '0') + ' · Pages ' + start + '–' + end));
    const icon = chapter ? sticker(chapter.badge) : node('span', '∞', 'sticker');
    if (complete) header.classList.add('complete');
    const state = complete
      ? '✓'
      : start > save.highestUnlocked
        ? 'Locked'
        : cleared + '/' + PAGES_PER_CHAPTER;
    header.append(icon, label, node('span', state, 'chapter-state'));
    const grid = node('div', '', 'level-grid');
    for (let n = start; n <= end; n++) {
      const unlocked = n <= save.highestUnlocked;
      const rec = save.records[n];
      const tile = document.createElement('button');
      tile.className = 'level-tile';
      tile.disabled = !unlocked;
      if (n === save.currentLevel) tile.setAttribute('aria-current', 'page');
      const name = 'Page ' + n;
      const status = rec
        ? rec.stars + ' stars' + (rec.legacyArt ? '' : ', best ' + rec.bestPresses + ' stamps')
        : unlocked
          ? 'Play'
          : 'Locked';
      tile.setAttribute('aria-label', name + ', ' + status);
      tile.title = unlocked ? name + ' · ' + status : 'Clear page ' + (n - 1) + ' to unlock';
      tile.append(
        node('span', String(n).padStart(2, '0'), 'level-tile-num'),
        node(
          'span',
          rec ? '★'.repeat(rec.stars) + '☆'.repeat(3 - rec.stars) : unlocked ? 'Play' : '·',
          'level-tile-stars'
        )
      );
      if (unlocked) tile.onclick = () => startPage(n);
      grid.append(tile);
    }
    section.append(header, grid);
    if (start > save.highestUnlocked)
      section.append(node('p', 'Clear page ' + (start - 1) + ' to open ' + title + '.'));
    map.append(section);
    // Use offsets inside the sheet so jumping to a later chapter never scrolls the game.
    const reveal = () => {
      if (section.open && section.isConnected) body.scrollTop = section.offsetTop - map.offsetTop;
    };
    if (current) reveal();
    section.addEventListener('toggle', reveal);
  }
}

export function notebook(
  body: HTMLElement,
  save: SaveData,
  premium: boolean,
  play: (level: ChromaPosterLevel) => void,
  redraw: () => void,
  enterCode: () => void,
  shop: () => void,
  rush: () => void,
  preview = false
) {
  const today = getTodayKey();
  const dates = weeklyDates(save.dailyCompletedDates, today);
  const season = seasonArt(today.slice(0, 7));
  const month = save.dailyCompletedDates.filter((d) => d.startsWith(today.slice(0, 7)));
  const group = node('div', '', 'group');
  group.append(
    button('Enter invite', enterCode),
    button('Weekly Rush', rush),
    button('Covers', () => el('covers').scrollIntoView({ block: 'nearest' })),
    button('Premium books', () => el('premium-books').scrollIntoView({ block: 'start' }), 'gold')
  );
  body.append(
    group,
    node('h4', 'This week  ·  ' + streakOf(save.playDates, today) + ' day streak'),
    node(
      'p',
      dates.length +
        ' Daily wins since Monday. Solve on any 3 days to unlock a cover. Six days earn this month’s special edition.'
    )
  );
  const week = node('div', '', 'week');
  for (let i = 0; i < 7; i++) {
    const date = moveDay(weekOf(today), i);
    const art = save.dailyArt[date] ?? dailyPage(date, 'auto').target.join('');
    const cell = node('div', 'MTWTFSS'[i]);
    cell.append(sticker(art, !dates.includes(date)));
    week.append(cell);
  }
  body.append(
    week,
    button(
      dates.includes(today) ? 'Play today again' : 'Play today’s Daily',
      () => play(dailyPage(today, save.themeId)),
      'gold'
    ),
    node('h4', season.name + ' · ' + Math.min(6, month.length) + '/6'),
    node('p', 'Earn a seasonal sticker on each of your first six Daily wins this month.')
  );
  const limited = node('div', '', 'week season');
  season.art.forEach((art, i) => limited.append(sticker(art, i >= month.length)));
  body.append(
    limited,
    node('h4', 'My sticker page'),
    node('p', 'Tap a space to place or swap a sticker. Your first six prints are pinned automatically.')
  );
  const slots = node('div', '', 'book-grid');
  function choose(slot: number) {
    const earned = [
      ...new Set([
        ...chapters
          .filter((_, i) => chapterProgress(save, i) === PAGES_PER_CHAPTER)
          .reverse()
          .map((c) => c.badge),
        ...season.art.slice(0, month.length),
        ...save.pictures.map(picture),
        ...save.guestArt,
        ...Object.values(save.dailyArt),
        ...Object.entries(save.records).map(
          ([n, record]) => record.legacyArt ?? getChromaPosterLevel(+n).target.join('')
        ),
      ]),
    ];
    body.replaceChildren(button('← Sketchbook', redraw), node('h4', 'Pick a sticker'));
    const pick = node('div', '', 'book-grid');
    for (const art of earned) {
      const b = button('Pin', () => {
        const old = save.slots.indexOf(art);
        if (old >= 0) save.slots[old] = save.slots[slot];
        save.slots[slot] = art;
        persistSave(save);
        redraw();
      });
      b.prepend(sticker(art));
      pick.append(b);
    }
    if (!earned.length) body.append(node('p', 'Solve a print to earn your first sticker.'));
    body.append(pick);
    body.scrollTop = 0;
  }
  save.slots.forEach((art, i) => {
    const b = button(art ? 'Swap' : '+ Pin', () => choose(i));
    if (art) b.prepend(sticker(art));
    slots.append(b);
  });
  body.append(
    slots,
    node('h4', 'Illustrated books'),
    node(
      'p',
      'Finish each set for a new cover and special crayon colors. Every fifth Page reveals a mystery print.'
    )
  );
  books.forEach(([name], i) => {
    const paid = i >= freeBooks;
    if (i === freeBooks) {
      const heading = node('h4', 'Premium books');
      heading.id = 'premium-books';
      body.append(
        heading,
        node(
          'p',
          preview
            ? 'Free development preview · All six prints are playable.'
            : premium
              ? 'Both books unlocked · Choose a print.'
              : 'One purchase unlocks both books and all six prints. Tap a print to visit the shop.'
        )
      );
    }
    const row = node('div', '', 'book-grid');
    for (let j = 0; j < 3; j++) {
      const id = i * 3 + j;
      const open = paid ? premium : available(save, id);
      const won = save.pictures.includes(id);
      const label = open
        ? prints[id][0] + (won ? ' ✓' : '')
        : paid
          ? '🔒 ' + prints[id][0]
          : 'Page ' + (id - 2) * 5;
      const b = button(label, open ? () => play(illustration(id, save.themeId)) : shop);
      b.disabled = !open && !paid;
      b.prepend(sticker(picture(id), b.disabled));
      row.append(b);
    }
    body.append(node('h4', name), row);
  });
  const heading = node('h4', 'Notebook covers');
  heading.id = 'covers';
  body.append(heading, node('p', 'Choose a cover to change the paper, page turns and sticker animation.'));
  const options = node('div', '', 'group');
  for (const c of covers(save)) {
    const b = button(c.id === save.cover ? 'In use' : 'Use', () => {
      save.cover = c.id;
      persistSave(save);
      redraw();
      el('covers').scrollIntoView({ block: 'nearest' });
    });
    b.prepend(coverCard(c));
    options.append(b);
  }
  body.append(options, node('h4', 'Extras'), button('Crayon box & shop', shop));
}
