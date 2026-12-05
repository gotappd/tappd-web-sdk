const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');

const build = process.env.TAPPD_TEST_BUILD;
if (!build) throw new Error('Run with `npm test` (scripts/test.js compiles the sources first)');
const m = require(path.join(build, 'inbox/model.js'));

const NOW = Date.UTC(2026, 11, 5, 12, 0, 0);
const iso = (minsAgo) => new Date(NOW - minsAgo * 60000).toISOString();
const card = (id, over = {}) => m.normalizeCard({ id, title: id, createdAt: iso(10), ...over });

test('safeHref: web, relative and app links only', () => {
  assert.equal(m.safeHref('https://acme.com/a'), 'https://acme.com/a');
  assert.equal(m.safeHref('/help'), '/help');
  assert.equal(m.safeHref('acme://orders'), 'acme://orders');
  assert.equal(m.safeHref('javascript:alert(1)'), '');
  assert.equal(m.safeHref('JAVASCRIPT:alert(1)'), '');
  assert.equal(m.safeHref('//evil.com'), '');
  assert.equal(m.safeHref('java\nscript:alert(1)'), '');
  assert.equal(m.safeHref(42), '');
});

test('normalizeCard: typed fields, unsafe links and images dropped, no id means no card', () => {
  const c = m.normalizeCard({ id: 'a', title: 'Hi', linkUrl: 'javascript:x', imageUrl: 'data:image/png;base64,x', pinned: 'yes', read: true });
  assert.deepEqual(c, {
    id: 'a', title: 'Hi', body: '', imageUrl: '', altText: '', buttonText: '', linkUrl: '',
    pinned: false, read: true, clicked: false, createdAt: null, expiresAt: null,
  });
  assert.equal(m.normalizeCard({ title: 'no id' }), null);
  assert.equal(m.normalizeCard(null), null);
  assert.equal(m.normalizeCard({ id: 't', isTest: true }).isTest, true);
});

test('sortCards: pinned first, then newest', () => {
  const sorted = m.sortCards([
    card('old', { createdAt: iso(100) }),
    card('pinned-old', { pinned: true, createdAt: iso(500) }),
    card('new', { createdAt: iso(1) }),
    card('pinned-new', { pinned: true, createdAt: iso(50) }),
  ]);
  assert.deepEqual(sorted.map((c) => c.id), ['pinned-new', 'pinned-old', 'new', 'old']);
});

test('liveCards drops cards past their expiry', () => {
  const cards = [card('a'), card('b', { expiresAt: iso(1) }), card('c', { expiresAt: iso(-60) })];
  assert.deepEqual(m.liveCards(cards, NOW).map((c) => c.id), ['a', 'c']);
});

test('mergePage keeps one of each, in inbox order', () => {
  const merged = m.mergePage([card('a', { createdAt: iso(1) }), card('b', { createdAt: iso(5) })], [card('b', { createdAt: iso(5) }), card('c', { createdAt: iso(9) })]);
  assert.deepEqual(merged.map((c) => c.id), ['a', 'b', 'c']);
});

test('read, click and dismiss keep the unread count right', () => {
  const state = { cards: [card('a'), card('b'), card('c', { read: true })], unreadCount: 2 };
  const read = m.withRead(state, ['a', 'c']);
  assert.equal(read.unreadCount, 1);
  assert.equal(read.cards[0].read, true);
  const clicked = m.withClicked(state, 'b');
  assert.equal(clicked.unreadCount, 1);
  assert.equal(clicked.cards[1].clicked, true);
  assert.equal(m.withoutCard(state, 'a').unreadCount, 1);
  assert.equal(m.withoutCard(state, 'c').unreadCount, 2);
  assert.equal(m.withoutCard(state, 'zzz').cards.length, 3);
});

test('badgeText and relativeTime', () => {
  assert.equal(m.badgeText(0), '');
  assert.equal(m.badgeText(3), '3');
  assert.equal(m.badgeText(12), '9+');
  assert.equal(m.relativeTime(iso(0), NOW), 'now');
  assert.equal(m.relativeTime(iso(5), NOW), '5m');
  assert.equal(m.relativeTime(iso(180), NOW), '3h');
  assert.equal(m.relativeTime(iso(60 * 48), NOW), '2d');
  assert.equal(m.relativeTime(null, NOW), '');
});

test('themeVars: workspace look as CSS variables, unsafe values dropped', () => {
  assert.deepEqual(m.themeVars({ primaryColor: '#C2410C', font: 'Inter, sans-serif', buttonShape: 'pill', textColor: '#111111', buttonTextColor: 'text' }), {
    '--tappd-inbox-accent': '#C2410C',
    '--tappd-inbox-text': '#111111',
    '--tappd-inbox-font': 'Inter, sans-serif',
    '--tappd-inbox-btn-radius': '999px',
    '--tappd-inbox-btn-text': '#111111',
  });
  assert.deepEqual(m.themeVars({ primaryColor: 'red;background:url(x)', font: 'x;}body{display:none' }), {});
  assert.deepEqual(m.themeVars(null), {});
});
