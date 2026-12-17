import { Capacitor, registerPlugin } from '@capacitor/core';
import { getTodayKey, nativeRushStart, weekOf } from './game/calendar';
import { button, node } from './notebookUI';
import { leaderboard, service } from './services/community';

interface NativeLeaderboard {
  show(): Promise<void>;
  submit(entry: { score: number; weekStartMs: number }): Promise<void>;
}

const platformBoard = registerPlugin<NativeLeaderboard>('WaxbookLeaderboard');
const native = Capacitor.isNativePlatform();
const provider = Capacitor.getPlatform() === 'ios' ? 'Game Center' : 'Google Play Games';
let pending = false;

export function currentRushWeek() {
  return native ? new Date(nativeRushStart()).toISOString().slice(0, 10) : weekOf(getTodayKey());
}

export function showRushRankings(
  ranks: HTMLElement,
  actions: HTMLElement,
  week: string,
  best: number,
  refresh: () => void
) {
  if (native && Capacitor.isPluginAvailable('WaxbookLeaderboard')) {
    const status = node('p');
    status.setAttribute('role', 'status');
    const view = button('View leaderboard', () => void run(false));
    const post = button('Post score', () => void run(true));
    const controls = node('div', '', 'group rush-actions');
    controls.append(view);
    const canPost = Number.isSafeInteger(best) && best > 0 && best <= 2000000 && best % 50 === 0;
    if (canPost) controls.append(post);
    ranks.append(
      node('h4', provider),
      node(
        'p',
        (canPost
          ? 'Post your weekly best under your player name. '
          : 'Earn points in Rush to post a score. ') +
          'Weekly rankings reset Sunday at 07:00 UTC.' +
          (canPost && Capacitor.getPlatform() === 'android'
            ? ' Play Games also tracks daily and all-time rankings.'
            : '')
      ),
      controls,
      status
    );

    async function run(submit: boolean) {
      if (pending) return;
      const weekStartMs = nativeRushStart();
      if (new Date(weekStartMs).toISOString().slice(0, 10) !== week) return refresh();
      if (!navigator.onLine) {
        status.textContent = 'You’re offline. Your best stays on this device.';
        return;
      }
      pending = view.disabled = post.disabled = true;
      status.textContent = 'Connecting to ' + provider + '…';
      try {
        if (submit) {
          await platformBoard.submit({ score: best, weekStartMs });
          status.textContent = 'Score sent to ' + provider + '.';
        } else {
          await platformBoard.show();
          status.textContent = '';
        }
      } catch (error) {
        const code = (error as { code?: string } | null)?.code;
        if (code === 'WEEK_ENDED' && week !== currentRushWeek() && ranks.isConnected) return refresh();
        status.textContent =
          code === 'SIGN_IN_REQUIRED'
            ? 'Sign in to ' + provider + ' to continue. Your best stays on this device.'
            : provider + ' is unavailable. Your best stays on this device.';
      } finally {
        pending = view.disabled = post.disabled = false;
      }
    }
    return;
  }

  if (!service) {
    ranks.append(node('p', 'Playing locally. Your best is saved on this device.'));
    return;
  }

  // Only a browser explicitly configured with a web leaderboard uses the HTTP service.
  const show = async (submit = false) => {
    if (week !== currentRushWeek()) return refresh();
    ranks.textContent = 'Loading scores…';
    try {
      const list = await leaderboard(week, submit ? best : undefined);
      ranks.replaceChildren(node('h4', 'Weekly top 10'));
      list.forEach((r, i) => ranks.append(node('p', i + 1 + '. ' + r.alias + ' · ' + r.score)));
      if (!list.length) ranks.append(node('p', 'No scores posted yet.'));
    } catch {
      ranks.textContent = 'Rankings unavailable. Your best stays on this device.';
    }
  };
  if (best) actions.append(button('Post score anonymously', () => void show(true)));
  void show();
}
