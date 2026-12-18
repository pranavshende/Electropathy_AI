import { SecureStoragePlugin } from 'capacitor-secure-storage-plugin';
import { isNative } from './platform';

const SECRET_KEYS = [
  'electropathy_token',
  'electropathy_refresh_token',
  'electropathy_admin_token',
  'electropathy_user_cache',
  'electropathy_trusted_device_doctor',
  'electropathy_trusted_device_admin',
  'electropathy_biometric_enabled',
] as const;

// In-memory mirror so synchronous callers (getHeaders, hasSessionTokens) work immediately
// after hydrateSecureStorage() completes at boot.
const memorySecrets = new Map<string, string>();
let hydrated = false;

export async function hydrateSecureStorage(): Promise<void> {
  if (hydrated) return;
  if (!isNative()) {
    for (const key of SECRET_KEYS) {
      const val = localStorage.getItem(key);
      if (val !== null) memorySecrets.set(key, val);
    }
    hydrated = true;
    return;
  }

  await Promise.all(
    SECRET_KEYS.map(async (key) => {
      try {
        const res = await SecureStoragePlugin.get({ key });
        if (res?.value) {
          memorySecrets.set(key, res.value);
        }
      } catch {
        // Key does not exist yet in Keychain/Keystore
      }
      // Ensure no unencrypted copy remains in WebView localStorage on native
      try {
        localStorage.removeItem(key);
      } catch {
        // Ignore
      }
    })
  );
  hydrated = true;
}

export function getSecretSync(key: string): string | null {
  if (memorySecrets.has(key)) {
    return memorySecrets.get(key) ?? null;
  }
  if (!isNative()) {
    const val = localStorage.getItem(key);
    if (val !== null) memorySecrets.set(key, val);
    return val;
  }
  return null;
}

export async function setSecret(key: string, value: string): Promise<void> {
  memorySecrets.set(key, value);
  if (!isNative()) {
    localStorage.setItem(key, value);
    return;
  }
  try {
    await SecureStoragePlugin.set({ key, value });
  } catch {
    // Keychain/Keystore write failure should not crash active session
  }
}

export async function removeSecret(key: string): Promise<void> {
  memorySecrets.delete(key);
  if (!isNative()) {
    localStorage.removeItem(key);
    return;
  }
  try {
    await SecureStoragePlugin.remove({ key });
  } catch {
    // Ignore missing key
  }
}

export async function clearAllSecrets(preserveTrustedDevice = false): Promise<void> {
  for (const key of SECRET_KEYS) {
    if (preserveTrustedDevice && key.startsWith('electropathy_trusted_device_')) {
      continue;
    }
    await removeSecret(key);
  }
}
