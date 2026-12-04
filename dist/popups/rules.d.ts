/**
 * Pure rules for floating popups (banners shown as a centre modal, corner card or top bar):
 * page rules, new / returning visitors and browser-side history. No DOM access here, so these
 * are easy to test. Page rules reuse the signup form matcher so both behave the same.
 */
import { type TriggerRule, type UrlRule } from '../forms/rules';
export type FloatingPosition = 'center' | 'corner' | 'top_bar';
export type VisitorsRule = 'all' | 'new' | 'returning';
export type CapPeriod = 'session' | 'hour' | 'day' | 'week' | 'month';
/** Client hints the api-sdk sends next to banner._id / name / placement. */
export interface PopupHints {
    display?: {
        position?: string;
        dimBackground?: boolean;
    };
    triggers?: {
        match?: 'any' | 'all';
        rules?: TriggerRule[];
    };
    targeting?: {
        urlRules?: UrlRule[];
        visitors?: VisitorsRule | string;
    };
    frequency?: {
        enabled?: boolean;
        maxDisplays?: number;
        period?: CapPeriod | string;
        oncePerVisitor?: boolean;
        stopAfterClick?: boolean;
    };
    preview?: boolean;
}
/** What this browser remembers about one popup. */
export interface PopupHistory {
    /** Times it was shown (most recent last, trimmed). */
    views?: number[];
    clickedAt?: number;
    dismissedAt?: number;
}
export type PopupHistoryMap = Record<string, PopupHistory>;
/** First-visit marker: when the browser was first seen and when the current visit started. */
export interface VisitRecord {
    firstAt: number;
    visitStartAt: number;
    lastAt: number;
    visits: number;
}
/** The floating position of a banner, or null for inline banners (or anything unknown). */
export declare function floatingPosition(display: PopupHints['display'] | undefined): FloatingPosition | null;
/**
 * Popup triggers: only the types the editor offers, values clamped to its limits.
 * No usable rule means "show straight away".
 */
export declare function normalizeTriggers(triggers: PopupHints['triggers'] | undefined): {
    match: 'any' | 'all';
    rules: TriggerRule[];
};
/**
 * Creation time encoded at the end of an SDK anonymous id ('anon_' + random + Date.now() in
 * base 36), or null when the id doesn't carry a plausible one.
 */
export declare function anonymousIdCreatedAt(anonymousId: string | null | undefined, now: number): number | null;
/**
 * Updates the first-visit marker for this page view. A visit ends after `gapMs` without a page
 * view (the SDK session timeout). The visitor is new during their first visit only.
 *
 * Browsers that used the site before this marker existed have an older anonymous id; pass its
 * creation time as `knownSince` so they count as returning instead of new.
 */
export declare function resolveVisit(stored: VisitRecord | null | undefined, now: number, gapMs: number, knownSince?: number | null): {
    record: VisitRecord;
    isNew: boolean;
};
export declare function visitorsMatch(visitors: string | undefined, isNew: boolean): boolean;
/** Start of a frequency cap window ('session' = the current visit). */
export declare function periodStart(period: string | undefined, now: number, visitStartAt: number): number;
export interface HistoryContext {
    now: number;
    visitStartAt: number;
    /** Identified visitor: the server already applies the period cap from their displays. */
    known: boolean;
}
/**
 * True when this browser's history says the popup must stay hidden:
 * - oncePerVisitor: it was shown here before;
 * - stopAfterClick: it was clicked here;
 * - period cap (anonymous visitors only): maxDisplays views inside the period;
 * - closed earlier in this visit (so a dismissed popup doesn't return on the next page).
 */
export declare function historyBlocks(frequency: PopupHints['frequency'] | undefined, history: PopupHistory | undefined, ctx: HistoryContext): boolean;
/** Adds a view, dropping views too old or too many to matter. */
export declare function withView(history: PopupHistory | undefined, now: number): PopupHistory;
export interface PopupContext extends HistoryContext {
    url: string;
    isNewVisitor: boolean;
    history: PopupHistoryMap;
}
/** Page rules, visitors and history for one popup (triggers are armed afterwards). */
export declare function isPopupEligible(id: string, hints: PopupHints, ctx: PopupContext): boolean;
/** The preview token from a page URL's query string (?tappd_preview=...), if any. */
export declare function readPreviewToken(search: string): string | null;
/** Sites without floating popups: reuse an empty answer for a few minutes per session. */
export declare function emptyResultIsFresh(cachedAt: number | null, now: number, ttlMs: number): boolean;
/**
 * CSS selectors for a banner's inline spot (used to preview inline banners where they live),
 * most specific first.
 */
export declare function placementSelectors(placement: any): string[];
/**
 * Inline banners only take the history rules a merchant explicitly asks for (oncePerVisitor,
 * stopAfterClick); the server keeps applying period caps, as before.
 */
export declare function inlineHistoryBlocks(frequency: PopupHints['frequency'] | undefined, history: PopupHistory | undefined): boolean;
/**
 * getBanners(selector) results: page rules and new / returning visitors, plus oncePerVisitor /
 * stopAfterClick. Missing hints (older api-sdk) always pass, so those banners render as before.
 */
export declare function isInlineEligible(id: string, hints: PopupHints, ctx: {
    url: string;
    isNewVisitor: boolean;
    history: PopupHistoryMap;
}): boolean;
//# sourceMappingURL=rules.d.ts.map