/**
 * Pure rules for floating popups (banners shown as a centre modal, corner card or top bar):
 * page rules, new / returning visitors and browser-side history. No DOM access here, so these
 * are easy to test. Page rules reuse the signup form matcher so both behave the same.
 */
import { urlMatches, type TriggerRule, type UrlRule } from '../forms/rules';

export type FloatingPosition = 'center' | 'corner' | 'top_bar';
export type VisitorsRule = 'all' | 'new' | 'returning';
export type CapPeriod = 'session' | 'hour' | 'day' | 'week' | 'month';

/** Client hints the api-sdk sends next to banner._id / name / placement. */
export interface PopupHints {
  display?: { position?: string; dimBackground?: boolean };
  triggers?: { match?: 'any' | 'all'; rules?: TriggerRule[] };
  targeting?: { urlRules?: UrlRule[]; visitors?: VisitorsRule | string };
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

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
/** Views older than this can't affect any cap (longest period is a month). */
const VIEW_RETENTION_MS = 32 * DAY_MS;
const MAX_VIEWS_KEPT = 50;
/** Anonymous ids carry their creation time; anything before this is not a real timestamp. */
const MIN_PLAUSIBLE_TS = Date.UTC(2020, 0, 1);

const FLOATING: FloatingPosition[] = ['center', 'corner', 'top_bar'];
const TRIGGER_TYPES = ['immediate', 'time_on_page', 'scroll_depth', 'exit_intent'];

/** The floating position of a banner, or null for inline banners (or anything unknown). */
export function floatingPosition(display: PopupHints['display'] | undefined): FloatingPosition | null {
  const p = display?.position as FloatingPosition;
  return FLOATING.includes(p) ? p : null;
}

/**
 * Popup triggers: only the types the editor offers, values clamped to its limits.
 * No usable rule means "show straight away".
 */
export function normalizeTriggers(triggers: PopupHints['triggers'] | undefined): { match: 'any' | 'all'; rules: TriggerRule[] } {
  const rules: TriggerRule[] = [];
  for (const r of Array.isArray(triggers?.rules) ? triggers!.rules! : []) {
    if (!r || !TRIGGER_TYPES.includes(r.type)) continue;
    if (r.type === 'time_on_page') {
      const v = Number(r.value);
      rules.push({ type: 'time_on_page', value: Number.isFinite(v) ? Math.min(600, Math.max(1, v)) : 5 });
    } else if (r.type === 'scroll_depth') {
      const v = Number(r.value);
      rules.push({ type: 'scroll_depth', value: Number.isFinite(v) ? Math.min(100, Math.max(10, v)) : 50 });
    } else {
      rules.push({ type: r.type });
    }
  }
  if (!rules.length) rules.push({ type: 'immediate' });
  return { match: triggers?.match === 'all' ? 'all' : 'any', rules };
}

/**
 * Creation time encoded at the end of an SDK anonymous id ('anon_' + random + Date.now() in
 * base 36), or null when the id doesn't carry a plausible one.
 */
export function anonymousIdCreatedAt(anonymousId: string | null | undefined, now: number): number | null {
  const m = /^anon_[0-9a-z]+$/.test(String(anonymousId || '')) ? String(anonymousId).slice(-8) : '';
  if (!m) return null;
  const ts = parseInt(m, 36);
  if (!Number.isFinite(ts) || ts < MIN_PLAUSIBLE_TS || ts > now + DAY_MS) return null;
  return ts;
}

/**
 * Updates the first-visit marker for this page view. A visit ends after `gapMs` without a page
 * view (the SDK session timeout). The visitor is new during their first visit only.
 *
 * Browsers that used the site before this marker existed have an older anonymous id; pass its
 * creation time as `knownSince` so they count as returning instead of new.
 */
export function resolveVisit(
  stored: VisitRecord | null | undefined,
  now: number,
  gapMs: number,
  knownSince?: number | null,
): { record: VisitRecord; isNew: boolean } {
  const valid = stored && Number.isFinite(stored.firstAt) && Number.isFinite(stored.lastAt) && Number.isFinite(stored.visitStartAt);
  if (!valid) {
    const earlier = knownSince != null && knownSince < now - gapMs;
    const record: VisitRecord = {
      firstAt: earlier ? (knownSince as number) : now,
      visitStartAt: now,
      lastAt: now,
      visits: earlier ? 2 : 1,
    };
    return { record, isNew: record.visits === 1 };
  }
  const s = stored as VisitRecord;
  const visits = Math.max(1, Number(s.visits) || 1);
  if (now - s.lastAt > gapMs) {
    const record: VisitRecord = { firstAt: s.firstAt, visitStartAt: now, lastAt: now, visits: visits + 1 };
    return { record, isNew: false };
  }
  const record: VisitRecord = { firstAt: s.firstAt, visitStartAt: s.visitStartAt, lastAt: now, visits };
  return { record, isNew: visits === 1 };
}

export function visitorsMatch(visitors: string | undefined, isNew: boolean): boolean {
  if (visitors === 'new') return isNew;
  if (visitors === 'returning') return !isNew;
  return true;
}

/** Start of a frequency cap window ('session' = the current visit). */
export function periodStart(period: string | undefined, now: number, visitStartAt: number): number {
  switch (period) {
    case 'session': return visitStartAt;
    case 'hour': return now - HOUR_MS;
    case 'week': return now - 7 * DAY_MS;
    case 'month': return now - 30 * DAY_MS;
    case 'day':
    default:
      return now - DAY_MS;
  }
}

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
export function historyBlocks(frequency: PopupHints['frequency'] | undefined, history: PopupHistory | undefined, ctx: HistoryContext): boolean {
  if (!history) return false;
  const f = frequency || {};
  const views = Array.isArray(history.views) ? history.views.filter((t) => Number.isFinite(t)) : [];
  if (f.oncePerVisitor && views.length > 0) return true;
  if (f.stopAfterClick && history.clickedAt) return true;
  if (history.dismissedAt && history.dismissedAt >= ctx.visitStartAt) return true;
  if (f.enabled && !ctx.known) {
    const max = Math.max(1, Math.floor(Number(f.maxDisplays) || 1));
    const since = periodStart(f.period, ctx.now, ctx.visitStartAt);
    if (views.filter((t) => t >= since).length >= max) return true;
  }
  return false;
}

/** Adds a view, dropping views too old or too many to matter. */
export function withView(history: PopupHistory | undefined, now: number): PopupHistory {
  const views = (Array.isArray(history?.views) ? history!.views! : [])
    .filter((t) => Number.isFinite(t) && now - t < VIEW_RETENTION_MS);
  views.push(now);
  return { ...(history || {}), views: views.slice(-MAX_VIEWS_KEPT) };
}

export interface PopupContext extends HistoryContext {
  url: string;
  isNewVisitor: boolean;
  history: PopupHistoryMap;
}

/** Page rules, visitors and history for one popup (triggers are armed afterwards). */
export function isPopupEligible(id: string, hints: PopupHints, ctx: PopupContext): boolean {
  if (!id || !floatingPosition(hints.display)) return false;
  const t = hints.targeting || {};
  return urlMatches(t.urlRules, ctx.url)
    && visitorsMatch(t.visitors as string | undefined, ctx.isNewVisitor)
    && !historyBlocks(hints.frequency, ctx.history[id], ctx);
}

/** The preview token from a page URL's query string (?tappd_preview=...), if any. */
export function readPreviewToken(search: string): string | null {
  try {
    const token = new URLSearchParams(search || '').get('tappd_preview');
    return token && token.trim() ? token.trim() : null;
  } catch {
    return null;
  }
}

/** Sites without floating popups: reuse an empty answer for a few minutes per session. */
export function emptyResultIsFresh(cachedAt: number | null, now: number, ttlMs: number): boolean {
  return cachedAt != null && Number.isFinite(cachedAt) && now - cachedAt >= 0 && now - cachedAt < ttlMs;
}

/**
 * CSS selectors for a banner's inline spot (used to preview inline banners where they live),
 * most specific first.
 */
export function placementSelectors(placement: any): string[] {
  if (!placement || typeof placement !== 'object') return [];
  const out: string[] = [];
  const css = typeof placement.cssSelector === 'string' ? placement.cssSelector.trim() : '';
  const attr = typeof placement.dataAttribute === 'string' ? placement.dataAttribute.trim().replace(/^data-/, '') : '';
  const value = typeof placement.dataAttributeValue === 'string' ? placement.dataAttributeValue.trim() : '';
  const attrOk = /^[\w-]+$/.test(attr);
  const type = placement.type || 'css_selector';
  if (css && type !== 'data_attribute') out.push(css);
  if (attrOk && type !== 'css_selector') {
    if (value) out.push(`[data-${attr}="${value.replace(/["\\]/g, '\\$&')}"]`);
    out.push(`[data-${attr}]`);
  }
  return out;
}

/**
 * Inline banners only take the history rules a merchant explicitly asks for (oncePerVisitor,
 * stopAfterClick); the server keeps applying period caps, as before.
 */
export function inlineHistoryBlocks(frequency: PopupHints['frequency'] | undefined, history: PopupHistory | undefined): boolean {
  if (!history || !frequency) return false;
  const views = Array.isArray(history.views) ? history.views.filter((t) => Number.isFinite(t)) : [];
  if (frequency.oncePerVisitor && views.length > 0) return true;
  if (frequency.stopAfterClick && history.clickedAt) return true;
  return false;
}

/**
 * getBanners(selector) results: page rules and new / returning visitors, plus oncePerVisitor /
 * stopAfterClick. Missing hints (older api-sdk) always pass, so those banners render as before.
 */
export function isInlineEligible(
  id: string,
  hints: PopupHints,
  ctx: { url: string; isNewVisitor: boolean; history: PopupHistoryMap },
): boolean {
  const t = hints.targeting || {};
  return urlMatches(t.urlRules, ctx.url)
    && visitorsMatch(t.visitors as string | undefined, ctx.isNewVisitor)
    && !inlineHistoryBlocks(hints.frequency, id ? ctx.history[id] : undefined);
}
