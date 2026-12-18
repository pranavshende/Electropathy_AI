import { App as CapApp } from '@capacitor/app';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar, Style } from '@capacitor/status-bar';
import { isNative } from './platform';

export async function hideNativeSplash(): Promise<void> {
  if (!isNative()) return;
  try {
    await SplashScreen.hide({ fadeOutDuration: 200 });
  } catch {
    // Ignore if already hidden
  }
}

export async function syncNativeStatusBar(theme: 'light' | 'dark'): Promise<void> {
  if (!isNative()) return;
  try {
    await StatusBar.setStyle({ style: theme === 'dark' ? Style.Dark : Style.Light });
    await StatusBar.setBackgroundColor({ color: theme === 'dark' ? '#0E141B' : '#0F4C5C' });
  } catch {
    // Some platforms/webviews may restrict status bar color changes
  }
}

export function subscribeAppState(onChange: (isActive: boolean) => void): () => void {
  if (!isNative()) return () => {};
  const handlePromise = CapApp.addListener('appStateChange', ({ isActive }) => {
    onChange(isActive);
  });
  return () => {
    void handlePromise.then((handle) => handle.remove());
  };
}
