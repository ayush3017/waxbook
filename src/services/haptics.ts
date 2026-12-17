import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { isSoundEnabled } from './audio';

const HAPTICS_PREF_KEY = 'waxbook_haptics_v1';

function loadHapticsPref(): boolean {
  try {
    return localStorage.getItem(HAPTICS_PREF_KEY) !== '0';
  } catch {
    return true;
  }
}

const isNative = Capacitor.isNativePlatform();
let hapticsEnabled = loadHapticsPref();

function canVibrate(): boolean {
  return hapticsEnabled && isSoundEnabled();
}

export function isHapticsEnabled(): boolean {
  return hapticsEnabled;
}

export function setHapticsEnabled(next: boolean): void {
  hapticsEnabled = next;
  try {
    localStorage.setItem(HAPTICS_PREF_KEY, next ? '1' : '0');
  } catch {
    // ignore
  }
}

function webVibrate(pattern: number | number[]): void {
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    try {
      navigator.vibrate(pattern);
    } catch {
      // Ignore browser blocks
    }
  }
}

export async function triggerStampPress(): Promise<void> {
  if (!canVibrate()) return;
  if (isNative) {
    try {
      await Haptics.impact({ style: ImpactStyle.Heavy });
    } catch {
      // Ignore
    }
    return;
  }
  webVibrate([18, 12, 26]);
}

export async function triggerBlockRotate(): Promise<void> {
  if (!canVibrate()) return;
  if (isNative) {
    try {
      await Haptics.impact({ style: ImpactStyle.Medium });
    } catch {
      // Ignore
    }
    return;
  }
  webVibrate(10);
}

export async function triggerGridSnap(): Promise<void> {
  if (!canVibrate()) return;
  if (isNative) {
    try {
      await Haptics.selectionChanged();
    } catch {
      // Ignore
    }
    return;
  }
  webVibrate(5);
}

export async function triggerPeel(): Promise<void> {
  if (!canVibrate()) return;
  if (isNative) {
    try {
      await Haptics.impact({ style: ImpactStyle.Light });
    } catch {
      // Ignore
    }
    return;
  }
  webVibrate(12);
}

export async function triggerUiTap(): Promise<void> {
  if (!canVibrate()) return;
  if (isNative) {
    try {
      await Haptics.impact({ style: ImpactStyle.Light });
    } catch {
      // Ignore
    }
    return;
  }
  webVibrate(7);
}

export async function triggerSuccess(): Promise<void> {
  if (!canVibrate()) return;
  if (isNative) {
    try {
      await Haptics.notification({ type: NotificationType.Success });
    } catch {
      // Ignore
    }
    return;
  }
  webVibrate([16, 30, 22, 30, 34]);
}
