import { PushNotifications } from '@capacitor/push-notifications';
import { getPlatform, isNative } from './platform';
import { api } from '../services/api';

let pushInitialized = false;

export async function initPushNotifications(): Promise<void> {
  if (!isNative() || pushInitialized) return;
  pushInitialized = true;

  try {
    let permStatus = await PushNotifications.checkPermissions();
    if (permStatus.receive === 'prompt') {
      permStatus = await PushNotifications.requestPermissions();
    }
    if (permStatus.receive !== 'granted') {
      return;
    }

    await PushNotifications.addListener('registration', (token) => {
      if (token?.value) {
        void api.registerPushDeviceToken(token.value, getPlatform());
      }
    });

    await PushNotifications.addListener('pushNotificationActionPerformed', (action) => {
      const data = action.notification?.data as Record<string, string> | undefined;
      window.dispatchEvent(
        new CustomEvent('electropathy:navigate-deep-link', {
          detail: {
            consultationId: data?.consultationId || null,
            tab: data?.tab || 'appointments',
          },
        })
      );
    });

    await PushNotifications.register();
  } catch {
    // Ignore push registration errors on unsupported simulators
  }
}
