import { Capacitor } from '@capacitor/core';
import { Share } from '@capacitor/share';

const env = import.meta.env;
const native = Capacitor.isNativePlatform();
const site =
  env.VITE_PLAY_URL ||
  (!native && /^https?:$/.test(location.protocol) ? location.origin + location.pathname : '');
const sameOrigin = document.querySelector('meta[name="waxbook-service"]');
export const service = native
  ? ''
  : (env.VITE_SERVICE_URL || (sameOrigin ? location.origin : '')).replace(/\/$/, '');
export const stores = [
  ['App Store', env.VITE_IOS_STORE_URL],
  ['Google Play', env.VITE_ANDROID_STORE_URL],
].filter(([, url]) => url?.startsWith('https://'));

export function inviteText(code: string, caption: string) {
  return (
    caption +
    '\n' +
    (site ? site.split('#')[0] + '#' + code : 'Open Waxbook → Sketchbook → Enter invite\n' + code)
  );
}
export async function invite(text: string) {
  if (native) await Share.share({ title: 'Waxbook', text, dialogTitle: 'Send a puzzle' });
  else if (navigator.share) await navigator.share({ title: 'Waxbook', text });
  else await navigator.clipboard.writeText(text);
}

function rushIdentity() {
  const key = 'waxbook_rush_id';
  try {
    const saved = localStorage.getItem(key);
    if (saved) return saved;
  } catch {
    // Allow posting a guest score if local storage is unavailable.
  }
  const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) =>
    n.toString(16).padStart(2, '0')
  ).join('');
  try {
    localStorage.setItem(key, id);
  } catch {
    // Guest scores cannot be linked across sessions.
  }
  return id;
}

export async function leaderboard(week: string, score?: number) {
  const res = await fetch(
    service + '/rush?week=' + week,
    score === undefined
      ? {}
      : {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ key: rushIdentity(), score }),
        }
  );
  if (!res.ok) throw Error('Rankings unavailable');
  return (await res.json()) as { alias: string; score: number }[];
}
