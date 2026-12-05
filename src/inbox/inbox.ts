/**
 * Content card inbox (tappd.inbox): cards that journeys put in a customer's inbox, read through
 * the SDK API (/inbox on the api-sdk). Works for identified customers (external_id) and for
 * visitors who haven't identified (anonymousId). Nothing is fetched while tracking consent is
 * pending or refused.
 *
 *   tappd.inbox.list({ page, limit })   → { cards, hasMore, unreadCount }
 *   tappd.inbox.unreadCount()           → number
 *   tappd.inbox.markRead(id | ids)
 *   tappd.inbox.markClicked(id)         (the ready-made UI calls this when a card is tapped)
 *   tappd.inbox.dismiss(id)
 *   tappd.inbox.onChange(cb)            → unsubscribe; cb({ cards, unreadCount })
 *   tappd.inbox.showUI(options)         bell + panel, styled with the workspace look
 *   tappd.inbox.hideUI()
 */
import {
  liveCards,
  mergePage,
  normalizeCard,
  sortCards,
  withClicked,
  withoutCard,
  withRead,
  type InboxCard,
  type InboxState,
  type InboxTheme,
} from './model';
import { InboxUI, type InboxUIOptions } from './ui';

export interface InboxHost {
  appId: string;
  apiUrl: string;
  /** external_id / userId / anonymousId to send, or null while tracking isn't allowed. */
  getIdentity(): Record<string, string> | null;
  log(...args: any[]): void;
}

export interface InboxListResult {
  cards: InboxCard[];
  hasMore: boolean;
  unreadCount: number;
}

export type InboxChangeListener = (state: InboxState) => void;

const MIN_POLL_SECONDS = 30;

export class TappdInbox {
  private host: InboxHost;
  private state: InboxState = { cards: [], unreadCount: 0 };
  private page = 0;
  private more = false;
  private theme: InboxTheme | null = null;
  private listeners: Set<InboxChangeListener> = new Set();
  private ui: InboxUI | null = null;
  private pollTimer: number | null = null;
  /** Bumped when the visitor changes, so answers for the previous one are dropped. */
  private generation = 0;

  constructor(host: InboxHost) {
    this.host = host;
  }

  /** Cards loaded so far and the unread count. */
  getState(): InboxState {
    return { cards: this.state.cards.slice(), unreadCount: this.state.unreadCount };
  }

  hasMore(): boolean {
    return this.more;
  }

  getTheme(): InboxTheme | null {
    return this.theme;
  }

  /** Listen for changes (load, read, click, dismiss, visitor change). Returns an unsubscribe. */
  onChange(cb: InboxChangeListener): () => void {
    if (typeof cb !== 'function') return () => {};
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  }

  /** A page of cards, pinned first then newest. Page 1 replaces what's loaded. */
  async list(options: { page?: number; limit?: number } = {}): Promise<InboxListResult> {
    const page = Math.max(1, Math.floor(Number(options.page) || 1));
    const limit = Math.min(50, Math.max(1, Math.floor(Number(options.limit) || 20)));
    const gen = this.generation;
    const params: Record<string, string> = { page: String(page), limit: String(limit) };
    if (this.ui && !this.theme) params.theme = '1';
    const res = await this.get('/inbox/cards', params);
    if (!res || gen !== this.generation) return { cards: [], hasMore: false, unreadCount: 0 };
    const data = res.data || {};
    const cards = sortCards(((data.cards || []) as any[]).map(normalizeCard).filter(Boolean) as InboxCard[]);
    if (data.theme && typeof data.theme === 'object') this.theme = data.theme;
    this.page = page;
    this.more = data.hasMore === true;
    this.setState({
      cards: page === 1 ? cards : mergePage(this.state.cards, cards),
      unreadCount: Number(data.unreadCount) || 0,
    });
    return { cards, hasMore: this.more, unreadCount: this.state.unreadCount };
  }

  /** Load the next page into the inbox state. */
  async loadMore(limit?: number): Promise<InboxListResult> {
    return this.list({ page: this.page + 1, limit });
  }

  async refresh(): Promise<InboxListResult> {
    return this.list({ page: 1 });
  }

  async unreadCount(): Promise<number> {
    const gen = this.generation;
    const res = await this.get('/inbox/unread-count', {});
    if (!res || gen !== this.generation) return 0;
    const count = Number(res.data?.count) || 0;
    if (count !== this.state.unreadCount) this.setState({ ...this.state, unreadCount: count });
    return count;
  }

  async markRead(idOrIds: string | string[]): Promise<void> {
    const ids = (Array.isArray(idOrIds) ? idOrIds : [idOrIds]).filter((id) => typeof id === 'string' && id).slice(0, 50);
    if (!ids.length) return;
    this.setState(withRead(this.state, ids));
    const res = await this.post(ids.length === 1 ? `/inbox/cards/${encodeURIComponent(ids[0])}/read` : '/inbox/cards/read', ids.length === 1 ? {} : { ids });
    this.syncUnread(res);
  }

  /** Record a tap on a card or its button (counts as read and clicked in your reports). */
  async markClicked(id: string): Promise<void> {
    if (!id) return;
    this.setState(withClicked(this.state, id));
    const res = await this.post(`/inbox/cards/${encodeURIComponent(id)}/click`, {});
    this.syncUnread(res);
  }

  /** Remove a card from the inbox for good. */
  async dismiss(id: string): Promise<void> {
    if (!id) return;
    this.setState(withoutCard(this.state, id));
    const res = await this.post(`/inbox/cards/${encodeURIComponent(id)}/dismiss`, {});
    this.syncUnread(res);
  }

  /** Show the ready-made inbox: a bell with an unread badge that opens a panel of cards. */
  showUI(options: InboxUIOptions = {}): void {
    if (typeof document === 'undefined') return;
    if (this.ui) this.ui.destroy();
    this.ui = new InboxUI(this, options);
    this.ui.mount();
    this.refresh().catch((err) => this.host.log('[Tappd SDK] Inbox load failed:', err));
    const seconds = Math.max(MIN_POLL_SECONDS, Number(options.pollSeconds) || 60);
    this.stopPolling();
    this.pollTimer = window.setInterval(() => {
      if (document.visibilityState === 'hidden') return;
      this.unreadCount().catch(() => {});
    }, seconds * 1000);
  }

  hideUI(): void {
    this.stopPolling();
    if (this.ui) this.ui.destroy();
    this.ui = null;
  }

  /** Called by the SDK when the visitor identifies, resets, or consent changes. */
  identityChanged(): void {
    this.generation += 1;
    this.page = 0;
    this.more = false;
    this.setState({ cards: [], unreadCount: 0 });
    if (this.ui) this.refresh().catch(() => {});
  }

  // ------------------------------------------------------------ internals

  private stopPolling(): void {
    if (this.pollTimer !== null) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  private setState(next: InboxState): void {
    this.state = { cards: liveCards(next.cards), unreadCount: next.unreadCount };
    const snapshot = this.getState();
    this.listeners.forEach((cb) => {
      try {
        cb(snapshot);
      } catch (err) {
        this.host.log('[Tappd SDK] Inbox listener error:', err);
      }
    });
    if (this.ui) this.ui.render();
  }

  private syncUnread(res: any): void {
    const n = res?.data?.unreadCount;
    if (typeof n === 'number' && n !== this.state.unreadCount) this.setState({ ...this.state, unreadCount: n });
  }

  private async get(path: string, params: Record<string, string>): Promise<any | null> {
    const identity = this.host.getIdentity();
    if (!identity) return null;
    const qs = new URLSearchParams({ ...params, ...identity }).toString();
    const response = await fetch(`${this.host.apiUrl}${path}?${qs}`, {
      method: 'GET',
      headers: { 'X-App-Id': this.host.appId },
    });
    if (!response.ok) throw new Error(`Inbox request failed: ${response.status}`);
    return response.json();
  }

  private async post(path: string, body: Record<string, unknown>): Promise<any | null> {
    const identity = this.host.getIdentity();
    if (!identity) return null;
    const gen = this.generation;
    try {
      const response = await fetch(`${this.host.apiUrl}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-App-Id': this.host.appId },
        body: JSON.stringify({ ...body, ...identity, appId: this.host.appId }),
        // A click often navigates away straight after; keepalive lets the request finish.
        keepalive: true,
      });
      if (!response.ok) throw new Error(`Inbox request failed: ${response.status}`);
      return gen === this.generation ? response.json() : null;
    } catch (err) {
      // The change is already shown; reload so the inbox matches the server again.
      this.host.log('[Tappd SDK] Inbox update failed:', err);
      if (gen === this.generation) this.refresh().catch(() => {});
      throw err;
    }
  }
}
