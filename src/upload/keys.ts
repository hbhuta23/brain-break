/**
 * API keys never go in the app store, so they're never in an export. By
 * default a key lives only in this tab (sessionStorage) and is gone when the
 * tab closes; "remember on this device" keeps it in localStorage instead.
 */
const NS = 'brain-break-key:';

function safe<T>(fn: () => T, fallback: T): T {
  try {
    return fn();
  } catch {
    return fallback;
  }
}

export function loadKey(providerId: string): { key: string; remembered: boolean } {
  const remembered = safe(() => localStorage.getItem(NS + providerId), null);
  if (remembered) return { key: remembered, remembered: true };
  return { key: safe(() => sessionStorage.getItem(NS + providerId), null) ?? '', remembered: false };
}

export function storeKey(providerId: string, key: string, remember: boolean) {
  safe(() => {
    sessionStorage.setItem(NS + providerId, key);
    if (remember) localStorage.setItem(NS + providerId, key);
    else localStorage.removeItem(NS + providerId);
  }, undefined);
}

export function forgetKeys() {
  safe(() => {
    for (const s of [localStorage, sessionStorage]) {
      for (let i = s.length - 1; i >= 0; i--) {
        const k = s.key(i);
        if (k?.startsWith(NS)) s.removeItem(k);
      }
    }
  }, undefined);
}
