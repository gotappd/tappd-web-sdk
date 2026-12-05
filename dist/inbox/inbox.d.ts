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
import { type InboxCard, type InboxState, type InboxTheme } from './model';
import { type InboxUIOptions } from './ui';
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
export declare class TappdInbox {
    private host;
    private state;
    private page;
    private more;
    private theme;
    private listeners;
    private ui;
    private pollTimer;
    /** Bumped when the visitor changes, so answers for the previous one are dropped. */
    private generation;
    constructor(host: InboxHost);
    /** Cards loaded so far and the unread count. */
    getState(): InboxState;
    hasMore(): boolean;
    getTheme(): InboxTheme | null;
    /** Listen for changes (load, read, click, dismiss, visitor change). Returns an unsubscribe. */
    onChange(cb: InboxChangeListener): () => void;
    /** A page of cards, pinned first then newest. Page 1 replaces what's loaded. */
    list(options?: {
        page?: number;
        limit?: number;
    }): Promise<InboxListResult>;
    /** Load the next page into the inbox state. */
    loadMore(limit?: number): Promise<InboxListResult>;
    refresh(): Promise<InboxListResult>;
    unreadCount(): Promise<number>;
    markRead(idOrIds: string | string[]): Promise<void>;
    /** Record a tap on a card or its button (counts as read and clicked in your reports). */
    markClicked(id: string): Promise<void>;
    /** Remove a card from the inbox for good. */
    dismiss(id: string): Promise<void>;
    /** Show the ready-made inbox: a bell with an unread badge that opens a panel of cards. */
    showUI(options?: InboxUIOptions): void;
    hideUI(): void;
    /** Called by the SDK when the visitor identifies, resets, or consent changes. */
    identityChanged(): void;
    private stopPolling;
    private setState;
    private syncUnread;
    private get;
    private post;
}
//# sourceMappingURL=inbox.d.ts.map