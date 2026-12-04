/**
 * What this browser remembers for banners (inline and floating): the first-visit marker used for
 * new / returning visitors, and per-banner history (views, clicks, closes). Only used while the
 * SDK may track (consent), and cleared with the other _tappd_ keys when consent is withdrawn.
 */
import { storageGet, storageSet } from '../forms/storage';
import { anonymousIdCreatedAt, resolveVisit, } from './rules';
export const HISTORY_KEY = '_tappd_popups';
export const VISIT_KEY = '_tappd_visit';
/** Hints from the banner object, falling back to the item itself. */
export function hintsOf(raw) {
    var _a, _b, _c, _d, _e;
    const b = (raw === null || raw === void 0 ? void 0 : raw.banner) || {};
    return {
        display: (_a = b.display) !== null && _a !== void 0 ? _a : raw === null || raw === void 0 ? void 0 : raw.display,
        triggers: (_b = b.triggers) !== null && _b !== void 0 ? _b : raw === null || raw === void 0 ? void 0 : raw.triggers,
        targeting: (_c = b.targeting) !== null && _c !== void 0 ? _c : raw === null || raw === void 0 ? void 0 : raw.targeting,
        frequency: (_d = b.frequency) !== null && _d !== void 0 ? _d : raw === null || raw === void 0 ? void 0 : raw.frequency,
        preview: Boolean((_e = b.preview) !== null && _e !== void 0 ? _e : raw === null || raw === void 0 ? void 0 : raw.preview),
    };
}
export class PopupBrowserState {
    constructor(getAnonymousId, visitGapMs) {
        this.getAnonymousId = getAnonymousId;
        this.visitGapMs = visitGapMs;
        this.visitHref = '';
        this.visit = { visitStartAt: Date.now(), isNew: true };
    }
    history() {
        try {
            return JSON.parse(storageGet(window.localStorage, HISTORY_KEY) || '{}') || {};
        }
        catch (_a) {
            return {};
        }
    }
    updateHistory(id, patch) {
        const all = this.history();
        all[id] = patch(all[id]);
        storageSet(window.localStorage, HISTORY_KEY, JSON.stringify(all));
    }
    /** The current visit; the marker is updated once per page (URL). */
    currentVisit() {
        const href = window.location.href;
        if (href === this.visitHref)
            return this.visit;
        this.visitHref = href;
        const now = Date.now();
        let stored = null;
        try {
            stored = JSON.parse(storageGet(window.localStorage, VISIT_KEY) || 'null');
        }
        catch (_a) {
            stored = null;
        }
        const { record, isNew } = resolveVisit(stored, now, this.visitGapMs, anonymousIdCreatedAt(this.getAnonymousId(), now));
        storageSet(window.localStorage, VISIT_KEY, JSON.stringify(record));
        this.visit = { visitStartAt: record.visitStartAt, isNew };
        return this.visit;
    }
}
//# sourceMappingURL=browserState.js.map