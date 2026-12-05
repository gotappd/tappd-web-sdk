const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');

const build = process.env.TAPPD_TEST_BUILD;
if (!build) throw new Error('Run with `npm test` (scripts/test.js compiles the sources first)');
const { TappdInbox } = require(path.join(build, 'inbox/inbox.js'));

const card = (id, over = {}) => ({ id, title: id, createdAt: '2026-12-05T10:00:00.000Z', pinned: false, read: false, ...over });

function setup({ identity = { anonymousId: 'anon_1', external_id: 'maria' }, responses = {} } = {}) {
  const calls = [];
  global.fetch = async (url, init = {}) => {
    calls.push({ url, init, body: init.body ? JSON.parse(init.body) : null });
    const key = `${init.method || 'GET'} ${url.split('?')[0].replace('https://sdk.test/api/v1/sdk', '')}`;
    const data = typeof responses[key] === 'function' ? responses[key]() : responses[key] || {};
    return { ok: true, status: 200, json: async () => ({ success: true, data }) };
  };
  let id = identity;
  const inbox = new TappdInbox({ appId: 'app_1', apiUrl: 'https://sdk.test/api/v1/sdk', getIdentity: () => id, log: () => {} });
  return { inbox, calls, setIdentity: (v) => { id = v; } };
}

test('list sends the identity and app key, and keeps inbox order', async () => {
  const { inbox, calls } = setup({ responses: { 'GET /inbox/cards': { cards: [card('a'), card('p', { pinned: true })], hasMore: true, unreadCount: 2 } } });
  const changes = [];
  inbox.onChange((s) => changes.push(s));
  const r = await inbox.list({ limit: 500 });
  assert.deepEqual(r.cards.map((c) => c.id), ['p', 'a']);
  assert.equal(r.hasMore, true);
  assert.equal(r.unreadCount, 2);
  const u = new URL(calls[0].url);
  assert.equal(u.searchParams.get('external_id'), 'maria');
  assert.equal(u.searchParams.get('anonymousId'), 'anon_1');
  assert.equal(u.searchParams.get('limit'), '50');
  assert.equal(calls[0].init.headers['X-App-Id'], 'app_1');
  assert.equal(changes.length, 1);
});

test('nothing is fetched while tracking isn’t allowed', async () => {
  const { inbox, calls } = setup({ identity: null });
  assert.deepEqual(await inbox.list(), { cards: [], hasMore: false, unreadCount: 0 });
  assert.equal(await inbox.unreadCount(), 0);
  await inbox.markRead('a');
  assert.equal(calls.length, 0);
});

test('markRead and dismiss update the state straight away and post to the API', async () => {
  const { inbox, calls } = setup({
    responses: {
      'GET /inbox/cards': { cards: [card('a'), card('b')], unreadCount: 2 },
      'POST /inbox/cards/a/read': { updated: 1, unreadCount: 1 },
      'POST /inbox/cards/read': { updated: 1, unreadCount: 0 },
      'POST /inbox/cards/b/dismiss': { unreadCount: 0 },
    },
  });
  await inbox.list();
  await inbox.markRead('a');
  assert.equal(inbox.getState().unreadCount, 1);
  assert.equal(inbox.getState().cards.find((c) => c.id === 'a').read, true);
  assert.equal(calls[1].init.method, 'POST');
  assert.equal(calls[1].body.external_id, 'maria');
  assert.equal(calls[1].body.appId, 'app_1');
  await inbox.markRead(['a', 'b']);
  assert.deepEqual(calls[2].body.ids, ['a', 'b']);
  await inbox.dismiss('b');
  assert.deepEqual(inbox.getState().cards.map((c) => c.id), ['a']);
});

test('answers for a previous visitor are dropped', async () => {
  let release;
  const { inbox, setIdentity } = setup({
    responses: { 'GET /inbox/cards': { cards: [card('old-visitor')], unreadCount: 1 } },
  });
  const slow = global.fetch;
  global.fetch = (url, init) => new Promise((resolve) => { release = () => resolve(slow(url, init)); });
  const pending = inbox.list();
  setIdentity({ anonymousId: 'anon_2' });
  inbox.identityChanged();
  release();
  const r = await pending;
  assert.deepEqual(r.cards, []);
  assert.deepEqual(inbox.getState(), { cards: [], unreadCount: 0 });
});

test('onChange returns an unsubscribe, and a throwing listener doesn’t break others', async () => {
  const { inbox } = setup({ responses: { 'GET /inbox/unread-count': { count: 4 } } });
  let seen = 0;
  inbox.onChange(() => { throw new Error('boom'); });
  const off = inbox.onChange(() => { seen += 1; });
  assert.equal(await inbox.unreadCount(), 4);
  off();
  inbox.identityChanged();
  assert.equal(seen, 1);
});
