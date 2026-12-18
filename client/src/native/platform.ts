import { Capacitor } from '@capacitor/core';

export type AppPlatform = 'ios' | 'android' | 'web';

export function isNative(): boolean {
  return Capacitor.isNativePlatform();
}

export function getPlatform(): AppPlatform {
  const p = Capacitor.getPlatform();
  if (p === 'ios' || p === 'android') return p;
  return 'web';
}
