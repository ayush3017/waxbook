import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';

const isNative = Capacitor.isNativePlatform();

function webVibrate(pattern: number | number[]) {
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    navigator.vibrate(pattern);
  }
}

export async function triggerStampPress(): Promise<void> {
  if (isNative) {
    await Haptics.impact({ style: ImpactStyle.Heavy });
    return;
  }
  webVibrate(24);
}

export async function triggerBlockRotate(): Promise<void> {
  if (isNative) {
    await Haptics.selectionChanged();
    return;
  }
  webVibrate(8);
}

export async function triggerPeel(): Promise<void> {
  if (isNative) {
    await Haptics.impact({ style: ImpactStyle.Light });
    return;
  }
  webVibrate(10);
}

export async function triggerSuccess(): Promise<void> {
  if (isNative) {
    await Haptics.notification({ type: NotificationType.Success });
    return;
  }
  webVibrate([15, 35, 25]);
}
