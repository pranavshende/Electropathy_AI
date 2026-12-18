import { NativeBiometric, BiometryType } from '@capgo/capacitor-native-biometric';
import { isNative } from './platform';
import { getSecretSync, setSecret } from './storage';

const BIOMETRIC_ENABLED_KEY = 'electropathy_biometric_enabled';

export interface BiometricAvailability {
  available: boolean;
  biometryType: 'face' | 'fingerprint' | 'none';
}

export async function getBiometricAvailability(): Promise<BiometricAvailability> {
  if (!isNative()) {
    return { available: false, biometryType: 'none' };
  }
  try {
    const result = await NativeBiometric.isAvailable({ useFallback: true });
    if (!result.isAvailable) {
      return { available: false, biometryType: 'none' };
    }
    const isFace =
      result.biometryType === BiometryType.FACE_ID ||
      result.biometryType === BiometryType.FACE_AUTHENTICATION;
    return {
      available: true,
      biometryType: isFace ? 'face' : 'fingerprint',
    };
  } catch {
    return { available: false, biometryType: 'none' };
  }
}

export function isBiometricUnlockEnabled(): boolean {
  return getSecretSync(BIOMETRIC_ENABLED_KEY) === 'true';
}

export async function setBiometricUnlockEnabled(enabled: boolean): Promise<void> {
  await setSecret(BIOMETRIC_ENABLED_KEY, enabled ? 'true' : 'false');
}

export async function promptBiometricUnlock(reason = 'Unlock ElectropathyAI Clinical Workspace'): Promise<boolean> {
  if (!isNative()) return true;
  try {
    await NativeBiometric.verifyIdentity({
      reason,
      title: 'ElectropathyAI Security',
      subtitle: 'Verify your identity to access clinical records',
      useFallback: true,
    });
    return true;
  } catch {
    return false;
  }
}
