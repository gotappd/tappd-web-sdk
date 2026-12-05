/**
 * Content card inbox: pure helpers (no DOM, no network) shared by the inbox client and the
 * ready-made inbox UI. Unit tested in test/inboxModel.test.js.
 */

export interface InboxCard {
  id: string;
  title: string;
  body: string;
  imageUrl: string;
  altText: string;
  buttonText: string;
  linkUrl: string;
  pinned: boolean;
  read: boolean;
  clicked: boolean;
  createdAt: string | null;
  expiresAt: string | null;
  isTest?: boolean;
}

export interface InboxTheme {
  primaryColor?: string;
  textColor?: string;
  backgroundColor?: string;
  font?: string;
  buttonShape?: 'square' | 'rounded' | 'pill';
  buttonTextColor?: 'white' | 'text';
}

export interface InboxState {
  cards: InboxCard[];
  unreadCount: number;
}

const HEX_RE = /^#[0-9a-fA-F]{6}$/;
const FONT_RE = /^[\w\s,'"-]{1,200}$/;

const str = (v: unknown, max: number): string => (typeof v === 'string' ? v.slice(0, max) : '');
const time = (iso: string | null): number => {
  const t = iso ? Date.parse(iso) : NaN;
  return isNaN(t) ? 0 : t;
};

/**
 * A link the inbox may open: http(s), a site-relative path, or an app link (myapp://...).
 * The server checks this too; the SDK checks again before putting it in an href.
 */
export function safeHref(url: unknown): string {
  const s = typeof url === 'string' ? url.trim() : '';
  if (!s || /[\u0000-\u001f\s]/.test(s)) return '';
  if (s.charAt(0) === '/' && s.charAt(1) !== '/') return s;
  const m = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(s);
  if (!m) return '';
  const scheme = m[1].toLowerCase();
  if (['javascript', 'data', 'vbscript', 'file', 'blob', 'about'].indexOf(scheme) !== -1) return '';
  if ((scheme === 'http' || scheme === 'https') && !/^https?:\/\/[^/]+/i.test(s)) return '';
  return s;
}

export function safeImageUrl(url: unknown): string {
  const s = typeof url === 'string' ? url.trim() : '';
  return /^https?:\/\/[^/\s]+\S*$/i.test(s) ? s : '';
}

/** A card from the API, with every field present and typed. Null when it has no id. */
export function normalizeCard(raw: any): InboxCard | null {
  if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string' || !raw.id) return null;
  return {
    id: raw.id,
    title: str(raw.title, 200),
    body: str(raw.body, 2000),
    imageUrl: safeImageUrl(raw.imageUrl),
    altText: str(raw.altText, 300),
    buttonText: str(raw.buttonText, 60),
    linkUrl: safeHref(raw.linkUrl),
    pinned: raw.pinned === true,
    read: raw.read === true,
    clicked: raw.clicked === true,
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : null,
    expiresAt: typeof raw.expiresAt === 'string' ? raw.expiresAt : null,
    ...(raw.isTest === true ? { isTest: true } : {}),
  };
}

/** Pinned first, then newest (same order as the API). */
export function sortCards(cards: InboxCard[]): InboxCard[] {
  return cards.slice().sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return time(b.createdAt) - time(a.createdAt);
  });
}

/** Drops cards whose remove-from-inbox time has passed while the page was open. */
export function liveCards(cards: InboxCard[], now: number = Date.now()): InboxCard[] {
  return cards.filter((c) => !c.expiresAt || time(c.expiresAt) > now);
}

/** Merge a further page into what's loaded (no duplicates), kept in inbox order. */
export function mergePage(current: InboxCard[], page: InboxCard[]): InboxCard[] {
  const seen: Record<string, true> = {};
  const out: InboxCard[] = [];
  for (const c of current.concat(page)) {
    if (seen[c.id]) continue;
    seen[c.id] = true;
    out.push(c);
  }
  return sortCards(out);
}

export function withRead(state: InboxState, ids: string[]): InboxState {
  let changed = 0;
  const cards = state.cards.map((c) => {
    if (ids.indexOf(c.id) === -1 || c.read) return c;
    changed += 1;
    return { ...c, read: true };
  });
  return { cards, unreadCount: Math.max(0, state.unreadCount - changed) };
}

export function withClicked(state: InboxState, id: string): InboxState {
  const read = withRead(state, [id]);
  return { ...read, cards: read.cards.map((c) => (c.id === id ? { ...c, clicked: true } : c)) };
}

export function withoutCard(state: InboxState, id: string): InboxState {
  const card = state.cards.filter((c) => c.id === id)[0];
  return {
    cards: state.cards.filter((c) => c.id !== id),
    unreadCount: card && !card.read ? Math.max(0, state.unreadCount - 1) : state.unreadCount,
  };
}

/** Badge text: nothing at 0, "9+" above 9. */
export function badgeText(count: number): string {
  if (!(count > 0)) return '';
  return count > 9 ? '9+' : String(Math.floor(count));
}

/** "now", "5m", "3h", "2d", or a short date after a week. */
export function relativeTime(iso: string | null, now: number = Date.now()): string {
  const t = time(iso);
  if (!t) return '';
  const mins = Math.floor((now - t) / 60000);
  if (mins < 1) return 'now';
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d`;
  try {
    return new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  } catch {
    return `${days}d`;
  }
}

/** CSS custom properties for the inbox from the workspace look (unsafe values are dropped). */
export function themeVars(theme: InboxTheme | null | undefined): Record<string, string> {
  const t = theme || {};
  const vars: Record<string, string> = {};
  if (t.primaryColor && HEX_RE.test(t.primaryColor)) vars['--tappd-inbox-accent'] = t.primaryColor;
  if (t.textColor && HEX_RE.test(t.textColor)) vars['--tappd-inbox-text'] = t.textColor;
  if (t.backgroundColor && HEX_RE.test(t.backgroundColor)) vars['--tappd-inbox-bg'] = t.backgroundColor;
  if (t.font && FONT_RE.test(t.font)) vars['--tappd-inbox-font'] = t.font;
  if (t.buttonShape === 'square') vars['--tappd-inbox-btn-radius'] = '0px';
  else if (t.buttonShape === 'pill') vars['--tappd-inbox-btn-radius'] = '999px';
  else if (t.buttonShape === 'rounded') vars['--tappd-inbox-btn-radius'] = '8px';
  if (t.buttonTextColor === 'text' && vars['--tappd-inbox-text']) vars['--tappd-inbox-btn-text'] = vars['--tappd-inbox-text'];
  return vars;
}
