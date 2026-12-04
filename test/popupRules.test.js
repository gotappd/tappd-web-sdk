const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');

const build = process.env.TAPPD_TEST_BUILD;
if (!build) throw new Error('Run with `npm test` (scripts/test.js compiles the sources first)');
const r = require(path.join(build, 'popups/rules.js'));

const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const GAP = 30 * MIN;
const NOW = Date.UTC(2026, 11, 5, 12, 0, 0);

test('floatingPosition: only centre, corner and top bar are floating', () => {
  assert.equal(r.floatingPosition({ position: 'center' }), 'center');
  assert.equal(r.floatingPosition({ position: 'corner' }), 'corner');
  assert.equal(r.floatingPosition({ position: 'top_bar' }), 'top_bar');
  assert.equal(r.floatingPosition({ position: 'inline' }), null);
  assert.equal(r.floatingPosition({}), null);
  assert.equal(r.floatingPosition(undefined), null);
  assert.equal(r.floatingPosition({ position: 'bottom_sheet' }), null);
});

test('normalizeTriggers: defaults to immediate, keeps supported rules, clamps values', () => {
  assert.deepEqual(r.normalizeTriggers(undefined), { match: 'any', rules: [{ type: 'immediate' }] });
  assert.deepEqual(r.normalizeTriggers({ rules: [] }), { match: 'any', rules: [{ type: 'immediate' }] });
  assert.deepEqual(r.normalizeTriggers({ match: 'all', rules: [{ type: 'event', value: 'x' }, { type: 'page_count', value: 3 }] }),
    { match: 'all', rules: [{ type: 'immediate' }] });
  const t = r.normalizeTriggers({
    match: 'all',
    rules: [
      { type: 'time_on_page', value: 9999 },
      { type: 'time_on_page', value: 0 },
      { type: 'scroll_depth', value: 2 },
      { type: 'scroll_depth', value: 'abc' },
      { type: 'exit_intent', value: 5 },
    ],
  });
  assert.equal(t.match, 'all');
  assert.deepEqual(t.rules, [
    { type: 'time_on_page', value: 600 },
    { type: 'time_on_page', value: 1 },
    { type: 'scroll_depth', value: 10 },
    { type: 'scroll_depth', value: 50 },
    { type: 'exit_intent' },
  ]);
  assert.equal(r.normalizeTriggers({ match: 'whatever', rules: [{ type: 'immediate' }] }).match, 'any');
});

test('anonymousIdCreatedAt: reads the base-36 timestamp the SDK appends', () => {
  const created = NOW - 3 * DAY;
  const id = 'anon_' + 'k3j5h2l9x0abc' + created.toString(36);
  assert.equal(r.anonymousIdCreatedAt(id, NOW), created);
  assert.equal(r.anonymousIdCreatedAt('anon_short', NOW), null);
  assert.equal(r.anonymousIdCreatedAt('', NOW), null);
  assert.equal(r.anonymousIdCreatedAt(null, NOW), null);
  assert.equal(r.anonymousIdCreatedAt('lpv_123', NOW), null);
  // A timestamp in the future is not trusted.
  assert.equal(r.anonymousIdCreatedAt('anon_abc' + (NOW + 10 * DAY).toString(36), NOW), null);
});

test('resolveVisit: first page view is a new visitor, later visits are returning', () => {
  const first = r.resolveVisit(null, NOW, GAP);
  assert.equal(first.isNew, true);
  assert.deepEqual(first.record, { firstAt: NOW, visitStartAt: NOW, lastAt: NOW, visits: 1 });

  // Same visit, 10 minutes later: still new.
  const same = r.resolveVisit(first.record, NOW + 10 * MIN, GAP);
  assert.equal(same.isNew, true);
  assert.equal(same.record.visitStartAt, NOW);
  assert.equal(same.record.lastAt, NOW + 10 * MIN);

  // Activity keeps the visit going past the gap measured from the start.
  const later = r.resolveVisit(same.record, NOW + 35 * MIN, GAP);
  assert.equal(later.isNew, true);
  assert.equal(later.record.visits, 1);

  // A gap longer than the session timeout starts a new visit: returning.
  const back = r.resolveVisit(later.record, NOW + 35 * MIN + GAP + 1, GAP);
  assert.equal(back.isNew, false);
  assert.equal(back.record.visits, 2);
  assert.equal(back.record.visitStartAt, NOW + 35 * MIN + GAP + 1);
  assert.equal(back.record.firstAt, NOW);

  const stillBack = r.resolveVisit(back.record, back.record.lastAt + MIN, GAP);
  assert.equal(stillBack.isNew, false);
});

test('resolveVisit: browsers known from before the marker existed are returning', () => {
  const old = r.resolveVisit(null, NOW, GAP, NOW - 10 * DAY);
  assert.equal(old.isNew, false);
  assert.equal(old.record.firstAt, NOW - 10 * DAY);
  // Anonymous id created moments ago (this visit): still new.
  const fresh = r.resolveVisit(null, NOW, GAP, NOW - 1000);
  assert.equal(fresh.isNew, true);
  // Corrupt stored marker is treated as missing.
  assert.equal(r.resolveVisit({ firstAt: 'x' }, NOW, GAP).isNew, true);
});

test('visitorsMatch', () => {
  assert.equal(r.visitorsMatch(undefined, true), true);
  assert.equal(r.visitorsMatch('all', false), true);
  assert.equal(r.visitorsMatch('new', true), true);
  assert.equal(r.visitorsMatch('new', false), false);
  assert.equal(r.visitorsMatch('returning', false), true);
  assert.equal(r.visitorsMatch('returning', true), false);
});

test('periodStart: rolling windows, session = current visit', () => {
  assert.equal(r.periodStart('session', NOW, NOW - 5 * MIN), NOW - 5 * MIN);
  assert.equal(r.periodStart('hour', NOW, 0), NOW - HOUR);
  assert.equal(r.periodStart('day', NOW, 0), NOW - DAY);
  assert.equal(r.periodStart(undefined, NOW, 0), NOW - DAY);
  assert.equal(r.periodStart('week', NOW, 0), NOW - 7 * DAY);
  assert.equal(r.periodStart('month', NOW, 0), NOW - 30 * DAY);
});

test('historyBlocks: no history never blocks', () => {
  const ctx = { now: NOW, visitStartAt: NOW - MIN, known: false };
  assert.equal(r.historyBlocks({ oncePerVisitor: true, stopAfterClick: true, enabled: true, maxDisplays: 1 }, undefined, ctx), false);
  assert.equal(r.historyBlocks(undefined, {}, ctx), false);
});

test('historyBlocks: oncePerVisitor hides after any earlier view', () => {
  const ctx = { now: NOW, visitStartAt: NOW - MIN, known: true };
  assert.equal(r.historyBlocks({ oncePerVisitor: true }, { views: [NOW - 20 * DAY] }, ctx), true);
  assert.equal(r.historyBlocks({ oncePerVisitor: false }, { views: [NOW - 20 * DAY] }, ctx), false);
  assert.equal(r.historyBlocks({ oncePerVisitor: true }, { views: [] }, ctx), false);
});

test('historyBlocks: stopAfterClick hides after a click', () => {
  const ctx = { now: NOW, visitStartAt: NOW - MIN, known: false };
  assert.equal(r.historyBlocks({ stopAfterClick: true }, { clickedAt: NOW - DAY }, ctx), true);
  assert.equal(r.historyBlocks({ stopAfterClick: false }, { clickedAt: NOW - DAY }, ctx), false);
  assert.equal(r.historyBlocks({ stopAfterClick: true }, { views: [NOW - DAY] }, ctx), false);
});

test('historyBlocks: closed earlier in this visit stays hidden until the next visit', () => {
  const visitStartAt = NOW - 10 * MIN;
  assert.equal(r.historyBlocks({}, { dismissedAt: NOW - 5 * MIN }, { now: NOW, visitStartAt, known: false }), true);
  assert.equal(r.historyBlocks({}, { dismissedAt: NOW - 2 * HOUR }, { now: NOW, visitStartAt, known: false }), false);
});

test('historyBlocks: period caps apply to anonymous visitors only', () => {
  const freq = { enabled: true, maxDisplays: 2, period: 'day' };
  const views = [NOW - 2 * DAY, NOW - 3 * HOUR, NOW - HOUR];
  assert.equal(r.historyBlocks(freq, { views }, { now: NOW, visitStartAt: NOW, known: false }), true);
  // Known customers: the api-sdk counts their displays.
  assert.equal(r.historyBlocks(freq, { views }, { now: NOW, visitStartAt: NOW, known: true }), false);
  // Disabled cap.
  assert.equal(r.historyBlocks({ ...freq, enabled: false }, { views }, { now: NOW, visitStartAt: NOW, known: false }), false);
  // Only one view inside the window.
  assert.equal(r.historyBlocks(freq, { views: [NOW - 2 * DAY, NOW - HOUR] }, { now: NOW, visitStartAt: NOW, known: false }), false);
  // Session period counts views since the visit started.
  const session = { enabled: true, maxDisplays: 1, period: 'session' };
  assert.equal(r.historyBlocks(session, { views: [NOW - 2 * HOUR] }, { now: NOW, visitStartAt: NOW - MIN, known: false }), false);
  assert.equal(r.historyBlocks(session, { views: [NOW - 30 * 1000] }, { now: NOW, visitStartAt: NOW - MIN, known: false }), true);
  // maxDisplays missing or 0 behaves like 1 (the model default).
  assert.equal(r.historyBlocks({ enabled: true, period: 'hour' }, { views: [NOW - MIN] }, { now: NOW, visitStartAt: NOW, known: false }), true);
});

test('withView: appends and trims old or excess views', () => {
  assert.deepEqual(r.withView(undefined, NOW), { views: [NOW] });
  const h = r.withView({ views: [NOW - 40 * DAY, NOW - DAY], clickedAt: 5 }, NOW);
  assert.deepEqual(h, { views: [NOW - DAY, NOW], clickedAt: 5 });
  const many = { views: Array.from({ length: 60 }, (_, i) => NOW - (60 - i) * MIN) };
  const trimmed = r.withView(many, NOW);
  assert.equal(trimmed.views.length, 50);
  assert.equal(trimmed.views[49], NOW);
});

test('isPopupEligible: page rules, visitors and history together', () => {
  const base = {
    url: 'https://shop.test/collections/sale?page=2',
    isNewVisitor: true,
    history: {},
    now: NOW,
    visitStartAt: NOW - MIN,
    known: false,
  };
  const hints = { display: { position: 'corner' } };
  assert.equal(r.isPopupEligible('b1', hints, base), true);
  // Inline banners never show as floating popups.
  assert.equal(r.isPopupEligible('b1', { display: { position: 'inline' } }, base), false);
  assert.equal(r.isPopupEligible('', hints, base), false);

  const onSale = { ...hints, targeting: { urlRules: [{ op: 'contains', value: '/collections/sale' }] } };
  assert.equal(r.isPopupEligible('b1', onSale, base), true);
  assert.equal(r.isPopupEligible('b1', onSale, { ...base, url: 'https://shop.test/' }), false);

  const notCart = { ...hints, targeting: { urlRules: [{ op: 'starts_with', value: '/cart', exclude: true }] } };
  assert.equal(r.isPopupEligible('b1', notCart, base), true);
  assert.equal(r.isPopupEligible('b1', notCart, { ...base, url: 'https://shop.test/cart/123' }), false);

  const exact = { ...hints, targeting: { urlRules: [{ op: 'equals', value: '/collections/sale?page=2' }] } };
  assert.equal(r.isPopupEligible('b1', exact, base), true);
  assert.equal(r.isPopupEligible('b1', exact, { ...base, url: 'https://shop.test/collections/sale' }), false);

  const returning = { ...hints, targeting: { visitors: 'returning' } };
  assert.equal(r.isPopupEligible('b1', returning, base), false);
  assert.equal(r.isPopupEligible('b1', returning, { ...base, isNewVisitor: false }), true);

  const once = { ...hints, frequency: { oncePerVisitor: true } };
  assert.equal(r.isPopupEligible('b1', once, { ...base, history: { b1: { views: [NOW - DAY] } } }), false);
  assert.equal(r.isPopupEligible('b1', once, { ...base, history: { other: { views: [NOW - DAY] } } }), true);
});

test('readPreviewToken', () => {
  assert.equal(r.readPreviewToken('?tappd_preview=abc.def'), 'abc.def');
  assert.equal(r.readPreviewToken('?a=1&tappd_preview=x%2By'), 'x+y');
  assert.equal(r.readPreviewToken('?tappd_preview='), null);
  assert.equal(r.readPreviewToken(''), null);
  assert.equal(r.readPreviewToken('?preview=abc'), null);
});

test('emptyResultIsFresh', () => {
  assert.equal(r.emptyResultIsFresh(null, NOW, 5 * MIN), false);
  assert.equal(r.emptyResultIsFresh(NOW - MIN, NOW, 5 * MIN), true);
  assert.equal(r.emptyResultIsFresh(NOW - 6 * MIN, NOW, 5 * MIN), false);
  assert.equal(r.emptyResultIsFresh(NOW + MIN, NOW, 5 * MIN), false);
  assert.equal(r.emptyResultIsFresh(NaN, NOW, 5 * MIN), false);
});

test('placementSelectors: inline spots for previews', () => {
  assert.deepEqual(r.placementSelectors(undefined), []);
  assert.deepEqual(r.placementSelectors({ type: 'css_selector', cssSelector: '#hero' }), ['#hero']);
  assert.deepEqual(r.placementSelectors({ cssSelector: '.promo' }), ['.promo']);
  assert.deepEqual(r.placementSelectors({ type: 'data_attribute', dataAttribute: 'tappd-spot', dataAttributeValue: 'home' }),
    ['[data-tappd-spot="home"]', '[data-tappd-spot]']);
  assert.deepEqual(r.placementSelectors({ type: 'data_attribute', dataAttribute: 'data-x' }), ['[data-x]']);
  assert.deepEqual(r.placementSelectors({ type: 'both', cssSelector: '#a', dataAttribute: 'b' }), ['#a', '[data-b]']);
  // Unsafe attribute names are skipped.
  assert.deepEqual(r.placementSelectors({ type: 'data_attribute', dataAttribute: 'x"]' }), []);
});

test('isInlineEligible: inline banners take page rules, visitors, oncePerVisitor and stopAfterClick', () => {
  const ctx = { url: 'https://shop.test/blog/post', isNewVisitor: false, history: {} };
  // No hints (older api-sdk): renders as before.
  assert.equal(r.isInlineEligible('b1', {}, ctx), true);
  assert.equal(r.isInlineEligible('b1', { targeting: { urlRules: [{ op: 'starts_with', value: '/blog' }] } }, ctx), true);
  assert.equal(r.isInlineEligible('b1', { targeting: { urlRules: [{ op: 'starts_with', value: '/shop' }] } }, ctx), false);
  assert.equal(r.isInlineEligible('b1', { targeting: { visitors: 'new' } }, ctx), false);
  assert.equal(r.isInlineEligible('b1', { targeting: { visitors: 'returning' } }, ctx), true);
  const seen = { ...ctx, history: { b1: { views: [NOW - DAY], clickedAt: NOW - HOUR, dismissedAt: NOW - MIN } } };
  assert.equal(r.isInlineEligible('b1', { frequency: { oncePerVisitor: true } }, seen), false);
  assert.equal(r.isInlineEligible('b1', { frequency: { stopAfterClick: true } }, seen), false);
  // Period caps and earlier closes stay server-side / unchanged for inline banners.
  assert.equal(r.isInlineEligible('b1', { frequency: { enabled: true, maxDisplays: 1, period: 'month' } }, seen), true);
  assert.equal(r.isInlineEligible('b1', {}, seen), true);
});
