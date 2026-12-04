// Page rules shared by signup forms and floating popups (behaviour must stay the same for both).
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');

const build = process.env.TAPPD_TEST_BUILD;
if (!build) throw new Error('Run with `npm test` (scripts/test.js compiles the sources first)');
const { urlMatches } = require(path.join(build, 'forms/rules.js'));

const URL_ = 'https://shop.test/products/red-shoes?variant=1';

test('urlMatches: no rules matches every page', () => {
  assert.equal(urlMatches(undefined, URL_), true);
  assert.equal(urlMatches([], URL_), true);
  // Rules without a value are ignored.
  assert.equal(urlMatches([{ op: 'contains', value: '' }], URL_), true);
});

test('urlMatches: include rules need one match', () => {
  assert.equal(urlMatches([{ op: 'contains', value: 'red-shoes' }], URL_), true);
  assert.equal(urlMatches([{ op: 'contains', value: 'blue' }], URL_), false);
  assert.equal(urlMatches([{ op: 'contains', value: 'blue' }, { op: 'starts_with', value: '/products' }], URL_), true);
});

test('urlMatches: equals compares path + query or the full URL, ignoring a trailing slash', () => {
  assert.equal(urlMatches([{ op: 'equals', value: '/products/red-shoes?variant=1' }], URL_), true);
  assert.equal(urlMatches([{ op: 'equals', value: URL_ }], URL_), true);
  assert.equal(urlMatches([{ op: 'equals', value: '/products/red-shoes' }], URL_), false);
  assert.equal(urlMatches([{ op: 'equals', value: '/about/' }], 'https://shop.test/about'), true);
});

test('urlMatches: starts_with works on the path or the full URL', () => {
  assert.equal(urlMatches([{ op: 'starts_with', value: '/products/' }], URL_), true);
  assert.equal(urlMatches([{ op: 'starts_with', value: 'https://shop.test/products' }], URL_), true);
  assert.equal(urlMatches([{ op: 'starts_with', value: '/cart' }], URL_), false);
});

test('urlMatches: any matching exclude rule hides', () => {
  assert.equal(urlMatches([{ op: 'contains', value: 'variant=', exclude: true }], URL_), false);
  assert.equal(urlMatches([{ op: 'contains', value: '/cart', exclude: true }], URL_), true);
  assert.equal(urlMatches([
    { op: 'starts_with', value: '/products' },
    { op: 'contains', value: 'red', exclude: true },
  ], URL_), false);
});
