import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

// Minimal localStorage/window shim for Node test execution
const store = new Map<string, string>();
(globalThis as any).localStorage = {
  getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
  setItem: (k: string, v: string) => {
    store.set(k, String(v));
  },
  removeItem: (k: string) => {
    store.delete(k);
  },
  clear: () => store.clear(),
};
(globalThis as any).window = globalThis;

import {
  hydrateSecureStorage,
  getSecretSync,
  setSecret,
  removeSecret,
  clearAllSecrets,
} from '../src/native/storage.ts';
import {
  getBiometricAvailability,
  isBiometricUnlockEnabled,
  setBiometricUnlockEnabled,
  promptBiometricUnlock,
} from '../src/native/biometrics.ts';
import { impactLight, impactMedium, notifySuccess, notifyWarning } from '../src/native/haptics.ts';
import { shareTextContent, shareHtmlDocument } from '../src/native/share.ts';

async function run() {
  let passed = 0;

  // 1. Storage hydration, set, get, remove, clearAllSecrets
  localStorage.setItem('electropathy_token', 'tok-123');
  localStorage.setItem('electropathy_trusted_device_doctor', 'trust-abc');
  await hydrateSecureStorage();
  assert.equal(getSecretSync('electropathy_token'), 'tok-123');
  passed++;

  await setSecret('electropathy_refresh_token', 'ref-456');
  assert.equal(getSecretSync('electropathy_refresh_token'), 'ref-456');
  passed++;

  await clearAllSecrets(true);
  assert.equal(getSecretSync('electropathy_token'), null);
  assert.equal(getSecretSync('electropathy_refresh_token'), null);
  assert.equal(getSecretSync('electropathy_trusted_device_doctor'), 'trust-abc');
  passed++;

  await removeSecret('electropathy_trusted_device_doctor');
  assert.equal(getSecretSync('electropathy_trusted_device_doctor'), null);
  passed++;

  // 2. Biometrics web fallback & preference
  const bioAvail = await getBiometricAvailability();
  assert.deepEqual(bioAvail, { available: false, biometryType: 'none' });
  await setBiometricUnlockEnabled(true);
  assert.equal(isBiometricUnlockEnabled(), true);
  assert.equal(await promptBiometricUnlock(), true);
  passed++;

  // 3. Haptics web no-op safety
  await impactLight();
  await impactMedium();
  await notifySuccess();
  await notifyWarning();
  passed++;

  // 4. Share fallback to clipboard on non-native
  let copiedText = '';
  Object.defineProperty(globalThis, 'navigator', {
    value: {
      clipboard: {
        writeText: async (text: string) => {
          copiedText = text;
        },
      },
    },
    configurable: true,
  });
  const shareRes = await shareTextContent({ title: 'Patient Copy', text: 'बोतल 1: 10 बूंद' });
  assert.equal(shareRes, 'copied');
  assert.equal(copiedText, 'बोतल 1: 10 बूंद');
  assert.equal(
    await shareHtmlDocument({ filename: 'test.html', title: 'Test', html: '<html></html>' }),
    false
  );
  passed++;

  // 5. Service Worker zero-PHI audit
  const swPath = path.resolve(process.cwd(), 'client/public/sw.js');
  const swContent = fs.readFileSync(swPath, 'utf8');
  for (const prefix of ['/api/', '/auth/', '/doctor/', '/admin/', '/patients/', '/conversations/']) {
    assert.ok(swContent.includes(prefix), `sw.js must exclude ${prefix}`);
  }
  passed++;

  console.log(`PASS: mobileBridgeUnitTest (${passed}/${passed} checks passed)`);
}

run().catch((err) => {
  console.error('FAIL: mobileBridgeUnitTest', err);
  process.exit(1);
});
