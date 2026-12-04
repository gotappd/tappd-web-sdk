/** Storage access that never throws (private mode, blocked site data, sandboxed frames). */

export function storageGet(store: Storage | undefined, key: string): string | null {
  try { return store ? store.getItem(key) : null; } catch { return null; }
}

export function storageSet(store: Storage | undefined, key: string, value: string): void {
  try { store?.setItem(key, value); } catch { /* private mode */ }
}

export function storageRemove(store: Storage | undefined, key: string): void {
  try { store?.removeItem(key); } catch { /* private mode */ }
}
