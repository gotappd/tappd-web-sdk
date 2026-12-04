/** Storage access that never throws (private mode, blocked site data, sandboxed frames). */
export function storageGet(store, key) {
    try {
        return store ? store.getItem(key) : null;
    }
    catch (_a) {
        return null;
    }
}
export function storageSet(store, key, value) {
    try {
        store === null || store === void 0 ? void 0 : store.setItem(key, value);
    }
    catch ( /* private mode */_a) { /* private mode */ }
}
export function storageRemove(store, key) {
    try {
        store === null || store === void 0 ? void 0 : store.removeItem(key);
    }
    catch ( /* private mode */_a) { /* private mode */ }
}
//# sourceMappingURL=storage.js.map