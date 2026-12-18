import * as SecureStore from 'expo-secure-store';

export const SECRET_KEYS = {
  ACCESS_TOKEN: 'electropathy_token',
  REFRESH_TOKEN: 'electropathy_refresh_token',
  USER_CACHE: 'electropathy_user_cache',
  TRUSTED_DOCTOR: 'electropathy_trusted_device_doctor',
  TRUSTED_ADMIN: 'electropathy_trusted_device_admin',
  BIOMETRIC_ENABLED: 'electropathy_biometric_enabled',
} as const;

export async function getSecret(key: string): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(key);
  } catch {
    return null;
  }
}

export async function setSecret(key: string, value: string): Promise<void> {
  try {
    await SecureStore.setItemAsync(key, value);
  } catch {
    // Ignore secure store errors
  }
}

export async function removeSecret(key: string): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(key);
  } catch {
    // Ignore missing key
  }
}

export async function clearSessionSecrets(): Promise<void> {
  await Promise.all([
    removeSecret(SECRET_KEYS.ACCESS_TOKEN),
    removeSecret(SECRET_KEYS.REFRESH_TOKEN),
    removeSecret(SECRET_KEYS.USER_CACHE),
  ]);
}
