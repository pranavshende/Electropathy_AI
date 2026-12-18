import * as LocalAuthentication from 'expo-local-authentication';
import { getSecret, setSecret, SECRET_KEYS } from './storage';

export async function isBiometricSupported(): Promise<boolean> {
  try {
    const hasHardware = await LocalAuthentication.hasHardwareAsync();
    if (!hasHardware) return false;
    return await LocalAuthentication.isEnrolledAsync();
  } catch {
    return false;
  }
}

export async function isBiometricEnabled(): Promise<boolean> {
  return (await getSecret(SECRET_KEYS.BIOMETRIC_ENABLED)) === 'true';
}

export async function setBiometricEnabled(enabled: boolean): Promise<void> {
  await setSecret(SECRET_KEYS.BIOMETRIC_ENABLED, enabled ? 'true' : 'false');
}

export async function promptBiometric(promptMessage = 'Unlock ElectropathyAI Clinical Workspace'): Promise<boolean> {
  try {
    const res = await LocalAuthentication.authenticateAsync({
      promptMessage,
      cancelLabel: 'Use Password',
      disableDeviceFallback: false,
    });
    return res.success;
  } catch {
    return false;
  }
}
