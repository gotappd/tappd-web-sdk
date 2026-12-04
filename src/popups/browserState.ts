/**
 * What this browser remembers for banners (inline and floating): the first-visit marker used for
 * new / returning visitors, and per-banner history (views, clicks, closes). Only used while the
 * SDK may track (consent), and cleared with the other _tappd_ keys when consent is withdrawn.
 */
import { storageGet, storageSet } from '../forms/storage';
import {
  anonymousIdCreatedAt,
  resolveVisit,
  type PopupHints,
  type PopupHistory,
  type PopupHistoryMap,
  type VisitRecord,
} from './rules';

export const HISTORY_KEY = '_tappd_popups';
export const VISIT_KEY = '_tappd_visit';

/** Hints from the banner object, falling back to the item itself. */
export function hintsOf(raw: any): PopupHints {
  const b = raw?.banner || {};
  return {
    display: b.display ?? raw?.display,
    triggers: b.triggers ?? raw?.triggers,
    targeting: b.targeting ?? raw?.targeting,
    frequency: b.frequency ?? raw?.frequency,
    preview: Boolean(b.preview ?? raw?.preview),
  };
}

export class PopupBrowserState {
  private visitHref = '';
  private visit = { visitStartAt: Date.now(), isNew: true };

  constructor(private getAnonymousId: () => string, private visitGapMs: number) {}

  history(): PopupHistoryMap {
    try { return JSON.parse(storageGet(window.localStorage, HISTORY_KEY) || '{}') || {}; } catch { return {}; }
  }

  updateHistory(id: string, patch: (h: PopupHistory | undefined) => PopupHistory): void {
    const all = this.history();
    all[id] = patch(all[id]);
    storageSet(window.localStorage, HISTORY_KEY, JSON.stringify(all));
  }

  /** The current visit; the marker is updated once per page (URL). */
  currentVisit(): { visitStartAt: number; isNew: boolean } {
    const href = window.location.href;
    if (href === this.visitHref) return this.visit;
    this.visitHref = href;
    const now = Date.now();
    let stored: VisitRecord | null = null;
    try { stored = JSON.parse(storageGet(window.localStorage, VISIT_KEY) || 'null'); } catch { stored = null; }
    const { record, isNew } = resolveVisit(stored, now, this.visitGapMs, anonymousIdCreatedAt(this.getAnonymousId(), now));
    storageSet(window.localStorage, VISIT_KEY, JSON.stringify(record));
    this.visit = { visitStartAt: record.visitStartAt, isNew };
    return this.visit;
  }
}
