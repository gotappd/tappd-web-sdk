/**
 * Ready-made inbox: a bell with an unread badge that opens a panel of content cards.
 * Turned on with tappd.inbox.showUI(). Card text is always set as text (never HTML), links go
 * through safeHref, and colours / font come from the workspace look when the API sends one.
 */
import { badgeText, relativeTime, themeVars, type InboxCard } from './model';
import type { TappdInbox } from './inbox';

export interface InboxUIOptions {
  /** Where to put the bell (a selector or element, e.g. your header). Default: a floating bell. */
  container?: string | HTMLElement;
  /** Corner for the floating bell. Default 'bottom-right'. */
  position?: 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left';
  /** Panel heading. Default 'Inbox'. */
  title?: string;
  /** Shown when there are no cards. Default 'No messages yet'. */
  emptyText?: string;
  /** How often the unread badge refreshes while the page is visible (30s minimum). Default 60. */
  pollSeconds?: number;
  /** Mark cards read when the panel opens. Default true. */
  markReadOnOpen?: boolean;
}

const STYLE_ID = 'tappd-inbox-styles';
const MARK_READ_DELAY_MS = 1200;

const CSS = `
.tappd-inbox{--a:var(--tappd-inbox-accent,#1a1a1a);--t:var(--tappd-inbox-text,#1a1a1a);--b:var(--tappd-inbox-bg,#ffffff);--r:var(--tappd-inbox-btn-radius,8px);font-family:var(--tappd-inbox-font,inherit);color:var(--t);position:relative;display:inline-block;line-height:1.4}
.tappd-inbox.tappd-inbox-floating{position:fixed;z-index:2147483000}
.tappd-inbox-floating.bottom-right{right:20px;bottom:20px}.tappd-inbox-floating.bottom-left{left:20px;bottom:20px}
.tappd-inbox-floating.top-right{right:20px;top:20px}.tappd-inbox-floating.top-left{left:20px;top:20px}
.tappd-inbox-bell{position:relative;width:44px;height:44px;border-radius:999px;border:1px solid rgba(0,0,0,.08);background:var(--b);color:var(--t);display:flex;align-items:center;justify-content:center;cursor:pointer;box-shadow:0 2px 10px rgba(0,0,0,.12);padding:0}
.tappd-inbox-bell:focus-visible,.tappd-inbox button:focus-visible,.tappd-inbox a:focus-visible{outline:2px solid var(--a);outline-offset:2px}
.tappd-inbox-badge{position:absolute;top:-4px;right:-4px;min-width:18px;height:18px;padding:0 5px;border-radius:999px;background:#d92d20;color:#fff;font-size:11px;font-weight:600;display:flex;align-items:center;justify-content:center;box-sizing:border-box}
.tappd-inbox-panel{position:absolute;width:360px;max-width:calc(100vw - 32px);max-height:min(560px,calc(100vh - 100px));background:var(--b);color:var(--t);border-radius:12px;box-shadow:0 12px 40px rgba(0,0,0,.18);border:1px solid rgba(0,0,0,.08);display:flex;flex-direction:column;overflow:hidden;text-align:left}
.tappd-inbox-panel[hidden]{display:none}
.bottom-right .tappd-inbox-panel,.tappd-inbox-inline .tappd-inbox-panel{right:0}.bottom-left .tappd-inbox-panel,.top-left .tappd-inbox-panel{left:0}.top-right .tappd-inbox-panel{right:0}
.bottom-right .tappd-inbox-panel,.bottom-left .tappd-inbox-panel{bottom:56px}.top-right .tappd-inbox-panel,.top-left .tappd-inbox-panel,.tappd-inbox-inline .tappd-inbox-panel{top:52px}
.tappd-inbox-head{display:flex;align-items:center;justify-content:space-between;padding:14px 16px;border-bottom:1px solid rgba(0,0,0,.08)}
.tappd-inbox-head h2{margin:0;font-size:16px;font-weight:600;color:var(--t)}
.tappd-inbox-x{background:none;border:0;cursor:pointer;color:inherit;width:32px;height:32px;border-radius:8px;display:flex;align-items:center;justify-content:center;padding:0}
.tappd-inbox-list{list-style:none;margin:0;padding:8px;overflow-y:auto;flex:1}
.tappd-inbox-card{position:relative;border-radius:10px;border:1px solid rgba(0,0,0,.08);margin:0 0 8px;overflow:hidden;background:var(--b)}
.tappd-inbox-card img{display:block;width:100%;height:140px;object-fit:cover;background:#f0f0f0}
.tappd-inbox-body{padding:12px 40px 12px 14px}
.tappd-inbox-meta{font-size:11px;opacity:.7;display:flex;gap:6px;align-items:center;margin-bottom:2px}
.tappd-inbox-dot{width:8px;height:8px;border-radius:999px;background:var(--a);display:inline-block}
.tappd-inbox-title{font-size:14px;font-weight:600;margin:0 0 2px}
.tappd-inbox-text{font-size:13px;margin:0;white-space:pre-line;opacity:.85}
.tappd-inbox-btn{display:inline-block;margin-top:10px;padding:7px 14px;border-radius:var(--r);background:var(--a);color:var(--tappd-inbox-btn-text,#fff);font-size:13px;font-weight:600;text-decoration:none}
.tappd-inbox-open{cursor:pointer}
.tappd-inbox-dismiss{position:absolute;top:8px;right:8px;width:28px;height:28px;border-radius:999px;border:0;background:rgba(255,255,255,.9);color:#1a1a1a;cursor:pointer;display:flex;align-items:center;justify-content:center;padding:0}
.tappd-inbox-empty{padding:32px 16px;text-align:center;font-size:13px;opacity:.7}
.tappd-inbox-more{margin:4px 8px 8px;padding:8px;border-radius:8px;border:1px solid rgba(0,0,0,.12);background:none;color:inherit;cursor:pointer;font-size:13px}
@media (max-width:480px){.tappd-inbox-floating .tappd-inbox-panel{position:fixed;left:16px;right:16px;width:auto;max-width:none}}
@media (prefers-reduced-motion:no-preference){.tappd-inbox-panel{transition:opacity .15s}}
`;

const BELL_SVG = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>';
const X_SVG = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

let uid = 0;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text) node.textContent = text;
  return node;
}

export class InboxUI {
  private inbox: TappdInbox;
  private options: InboxUIOptions;
  private root: HTMLElement | null = null;
  private bell: HTMLButtonElement | null = null;
  private badge: HTMLElement | null = null;
  private panel: HTMLElement | null = null;
  private list: HTMLElement | null = null;
  private open = false;
  private readTimer: number | null = null;
  private cleanups: Array<() => void> = [];

  constructor(inbox: TappdInbox, options: InboxUIOptions) {
    this.inbox = inbox;
    this.options = options || {};
  }

  mount(): void {
    if (!document.getElementById(STYLE_ID)) {
      const style = el('style');
      style.id = STYLE_ID;
      style.textContent = CSS;
      (document.head || document.documentElement).appendChild(style);
    }
    let host: HTMLElement | null = null;
    const c = this.options.container;
    if (typeof c === 'string') host = document.querySelector(c) as HTMLElement | null;
    else if (c && (c as HTMLElement).appendChild) host = c as HTMLElement;

    uid += 1;
    const panelId = `tappd-inbox-panel-${uid}`;
    const root = el('div', host ? 'tappd-inbox tappd-inbox-inline' : `tappd-inbox tappd-inbox-floating ${this.options.position || 'bottom-right'}`);
    const bell = el('button', 'tappd-inbox-bell');
    bell.type = 'button';
    bell.setAttribute('aria-haspopup', 'dialog');
    bell.setAttribute('aria-expanded', 'false');
    bell.setAttribute('aria-controls', panelId);
    bell.innerHTML = BELL_SVG;
    const badge = el('span', 'tappd-inbox-badge');
    badge.setAttribute('aria-hidden', 'true');
    bell.appendChild(badge);

    const panel = el('div', 'tappd-inbox-panel');
    panel.id = panelId;
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', this.options.title || 'Inbox');
    panel.hidden = true;
    const head = el('div', 'tappd-inbox-head');
    head.appendChild(el('h2', '', this.options.title || 'Inbox'));
    const close = el('button', 'tappd-inbox-x');
    close.type = 'button';
    close.setAttribute('aria-label', 'Close');
    close.innerHTML = X_SVG;
    head.appendChild(close);
    const list = el('ul', 'tappd-inbox-list');
    panel.appendChild(head);
    panel.appendChild(list);

    root.appendChild(bell);
    root.appendChild(panel);
    (host || document.body).appendChild(root);

    this.root = root;
    this.bell = bell;
    this.badge = badge;
    this.panel = panel;
    this.list = list;

    const onBell = () => (this.open ? this.close() : this.show());
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && this.open) {
        e.stopPropagation();
        this.close();
      }
    };
    const onOutside = (e: MouseEvent) => {
      if (this.open && this.root && !this.root.contains(e.target as Node)) this.close(false);
    };
    bell.addEventListener('click', onBell);
    close.addEventListener('click', () => this.close());
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('mousedown', onOutside, true);
    this.cleanups.push(() => document.removeEventListener('keydown', onKey, true));
    this.cleanups.push(() => document.removeEventListener('mousedown', onOutside, true));
    this.render();
  }

  destroy(): void {
    if (this.readTimer !== null) clearTimeout(this.readTimer);
    this.cleanups.forEach((fn) => fn());
    this.cleanups = [];
    if (this.root && this.root.parentNode) this.root.parentNode.removeChild(this.root);
    this.root = null;
  }

  show(): void {
    if (!this.panel || !this.bell) return;
    this.open = true;
    this.panel.hidden = false;
    this.bell.setAttribute('aria-expanded', 'true');
    this.applyTheme();
    const closeBtn = this.panel.querySelector('.tappd-inbox-x') as HTMLElement | null;
    if (closeBtn) closeBtn.focus();
    this.inbox.refresh().then(() => this.scheduleMarkRead()).catch(() => {});
  }

  close(returnFocus = true): void {
    if (!this.panel || !this.bell) return;
    this.open = false;
    this.panel.hidden = true;
    this.bell.setAttribute('aria-expanded', 'false');
    if (this.readTimer !== null) clearTimeout(this.readTimer);
    if (returnFocus) this.bell.focus();
  }

  render(): void {
    if (!this.root || !this.badge || !this.bell || !this.list) return;
    const state = this.inbox.getState();
    this.applyTheme();
    const text = badgeText(state.unreadCount);
    this.badge.textContent = text;
    this.badge.style.display = text ? 'flex' : 'none';
    const title = this.options.title || 'Inbox';
    this.bell.setAttribute('aria-label', state.unreadCount > 0 ? `${title}, ${state.unreadCount} unread` : title);

    const list = this.list;
    while (list.firstChild) list.removeChild(list.firstChild);
    if (!state.cards.length) {
      list.appendChild(el('li', 'tappd-inbox-empty', this.options.emptyText || 'No messages yet'));
      return;
    }
    state.cards.forEach((card) => list.appendChild(this.cardEl(card)));
    if (this.inbox.hasMore()) {
      const li = el('li');
      const more = el('button', 'tappd-inbox-more', 'Show more');
      more.type = 'button';
      more.addEventListener('click', () => this.inbox.loadMore().then(() => this.scheduleMarkRead()).catch(() => {}));
      li.appendChild(more);
      list.appendChild(li);
    }
  }

  private applyTheme(): void {
    if (!this.root) return;
    const vars = themeVars(this.inbox.getTheme());
    Object.keys(vars).forEach((k) => this.root!.style.setProperty(k, vars[k]));
  }

  private scheduleMarkRead(): void {
    if (this.options.markReadOnOpen === false || !this.open) return;
    if (this.readTimer !== null) clearTimeout(this.readTimer);
    this.readTimer = window.setTimeout(() => {
      const unread = this.inbox.getState().cards.filter((c) => !c.read).map((c) => c.id);
      if (this.open && unread.length) this.inbox.markRead(unread).catch(() => {});
    }, MARK_READ_DELAY_MS);
  }

  private cardEl(card: InboxCard): HTMLElement {
    const li = el('li', 'tappd-inbox-card');
    const open = () => {
      this.inbox.markClicked(card.id).catch(() => {});
    };
    if (card.imageUrl) {
      const img = el('img');
      img.src = card.imageUrl;
      img.alt = card.altText || '';
      img.setAttribute('loading', 'lazy');
      li.appendChild(img);
    }
    const body = el('div', 'tappd-inbox-body');
    const meta = el('div', 'tappd-inbox-meta');
    if (!card.read) {
      const dot = el('span', 'tappd-inbox-dot');
      dot.setAttribute('aria-label', 'Unread');
      meta.appendChild(dot);
    }
    const bits = [card.pinned ? 'Pinned' : '', relativeTime(card.createdAt), card.isTest ? 'Test' : ''].filter(Boolean);
    meta.appendChild(el('span', '', bits.join(' · ')));
    body.appendChild(meta);
    if (card.title) body.appendChild(el('p', 'tappd-inbox-title', card.title));
    if (card.body) body.appendChild(el('p', 'tappd-inbox-text', card.body));
    if (card.linkUrl && card.buttonText) {
      const a = el('a', 'tappd-inbox-btn', card.buttonText);
      a.href = card.linkUrl;
      a.addEventListener('click', open);
      body.appendChild(a);
    } else if (card.linkUrl) {
      // No button: the whole card opens the link.
      li.classList.add('tappd-inbox-open');
      li.setAttribute('role', 'link');
      li.tabIndex = 0;
      const go = () => {
        open();
        window.location.assign(card.linkUrl);
      };
      li.addEventListener('click', (e) => {
        if ((e.target as HTMLElement).closest('.tappd-inbox-dismiss')) return;
        go();
      });
      li.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') go();
      });
    }
    li.appendChild(body);
    const dismiss = el('button', 'tappd-inbox-dismiss');
    dismiss.type = 'button';
    dismiss.setAttribute('aria-label', card.title ? `Remove “${card.title}”` : 'Remove');
    dismiss.innerHTML = X_SVG;
    dismiss.addEventListener('click', (e) => {
      e.stopPropagation();
      this.inbox.dismiss(card.id).catch(() => {});
    });
    li.appendChild(dismiss);
    return li;
  }
}
