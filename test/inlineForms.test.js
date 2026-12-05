// Inline signup form embeds: <div data-tappd-form="FORM_ID"> and tappd.forms.mount().
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');

const build = process.env.TAPPD_TEST_BUILD;
if (!build) throw new Error('Run with `npm test` (scripts/test.js compiles the sources first)');
const {
  parseFormId,
  tappdLinkAction,
  rewriteInlineActions,
  inlineShellStyle,
  markInlineView,
  inlineEndAction,
  inlineThanksText,
  FORM_ATTR,
} = require(path.join(build, 'forms/inlineRules.js'));

const ID = '64b0c0ffee0000000000abcd';

test('placeholder attribute', () => {
  assert.equal(FORM_ATTR, 'data-tappd-form');
});

test('parseFormId: 24 hex characters only', () => {
  assert.equal(parseFormId(ID), ID);
  assert.equal(parseFormId(`  ${ID.toUpperCase()} `), ID);
  for (const bad of ['', 'FORM_ID', 'newsletter-signup', `${ID}0`, ID.slice(1), null, undefined, 42, { id: ID }]) {
    assert.equal(parseFormId(bad), null, String(bad));
  }
});

test('tappdLinkAction: close / next / previous links', () => {
  assert.equal(tappdLinkAction('tappd.closeIAM()'), 'close');
  assert.equal(tappdLinkAction("javascript:tappd.closeIAM('x')"), 'close');
  assert.equal(tappdLinkAction('tappd.nextPage()'), 'next');
  assert.equal(tappdLinkAction('tappd.previousPage()'), 'previous');
  assert.equal(tappdLinkAction('https://shop.test/'), null);
  assert.equal(tappdLinkAction(undefined), null);
});

test('rewriteInlineActions: tappd.* buttons become form actions, nested rows included', () => {
  const config = {
    pages: [{
      blocks: [
        { type: 'button', config: { button: { text: 'No thanks', link: 'tappd.closeIAM()' } } },
        { type: 'row', config: { row: { cells: [[{ type: 'button', config: { button: { text: 'Next', link: 'tappd.nextPage()' } } }]] } } },
        { type: 'button', config: { button: { text: 'Shop', link: 'https://shop.test/' } } },
      ],
    }],
  };
  const out = rewriteInlineActions(config);
  const [close, row, shop] = out.pages[0].blocks;
  assert.deepEqual(close.config.button.action, { type: 'close' });
  assert.equal(close.config.button.link, '#');
  assert.deepEqual(row.config.row.cells[0][0].config.button.action, { type: 'tappd_next' });
  assert.equal(shop.config.button.link, 'https://shop.test/');
  assert.equal(shop.config.button.action, undefined);
  // The original config is untouched (it is also the popup's design).
  assert.equal(config.pages[0].blocks[0].config.button.link, 'tappd.closeIAM()');
});

test('inlineShellStyle: popup look, in-flow sizing', () => {
  const s = inlineShellStyle({ containerSettings: { customWidth: '480px', backgroundColor: '#fafafa', borderRadius: 12, padding: 20 } });
  assert.equal(s.width, '100%');
  assert.equal(s.maxWidth, '480px');
  assert.equal(s.margin, '0 auto');
  assert.equal(s.backgroundColor, '#fafafa');
  assert.equal(s.borderRadius, '12px');
  assert.equal(s.padding, '20px');
  assert.equal(s.maxHeight, undefined);
  assert.equal(s.position, 'relative');
});

test('inlineShellStyle: percentage or full width fills the container', () => {
  assert.equal(inlineShellStyle({}).maxWidth, '100%');
  assert.equal(inlineShellStyle({}).margin, '0');
  assert.equal(inlineShellStyle({ containerSettings: { widthMode: 'full', customWidth: '480px' } }).maxWidth, '100%');
  assert.equal(inlineShellStyle({ containerSettings: { customWidth: '80%' } }).maxWidth, '100%');
  assert.equal(inlineShellStyle({ containerSettings: { customWidth: '520' } }).maxWidth, '520px');
  assert.equal(inlineShellStyle({ containerSettings: { maxWidth: 600, maxWidthUnit: 'px' } }).maxWidth, '600px');
  // Default white card, like the popup.
  assert.equal(inlineShellStyle({}).backgroundColor, '#FFFFFF');
});

test('markInlineView: one view per form per session', () => {
  const a = markInlineView(null, 'f1');
  assert.equal(a.first, true);
  const b = markInlineView(a.next, 'f1');
  assert.equal(b.first, false);
  const c = markInlineView(b.next, 'f2');
  assert.equal(c.first, true);
  assert.deepEqual(JSON.parse(c.next), ['f1', 'f2']);
  assert.equal(markInlineView('not json', 'f1').first, true);
});

test('inlineEndAction: close hides before sign-up, success page stays after', () => {
  assert.equal(inlineEndAction('button', false), 'hide');
  assert.equal(inlineEndAction('dismissed', false), 'hide');
  assert.equal(inlineEndAction('button', true), 'keep');
  assert.equal(inlineEndAction('completed', true), 'thanks');
  assert.equal(inlineEndAction('completed', false), 'hide');
});

test('inlineThanksText: double opt-in notice while pending', () => {
  const form = { doubleOptIn: true, pendingNotice: 'Check your inbox.' };
  assert.equal(inlineThanksText(form, { discount_code: 'Check your inbox.' }), 'Check your inbox.');
  assert.equal(inlineThanksText(form, { discount_code: 'SAVE10' }), 'Thanks for signing up.');
  assert.equal(inlineThanksText({}, {}), 'Thanks for signing up.');
});
