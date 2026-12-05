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
/**
 * A link the inbox may open: http(s), a site-relative path, or an app link (myapp://...).
 * The server checks this too; the SDK checks again before putting it in an href.
 */
export declare function safeHref(url: unknown): string;
export declare function safeImageUrl(url: unknown): string;
/** A card from the API, with every field present and typed. Null when it has no id. */
export declare function normalizeCard(raw: any): InboxCard | null;
/** Pinned first, then newest (same order as the API). */
export declare function sortCards(cards: InboxCard[]): InboxCard[];
/** Drops cards whose remove-from-inbox time has passed while the page was open. */
export declare function liveCards(cards: InboxCard[], now?: number): InboxCard[];
/** Merge a further page into what's loaded (no duplicates), kept in inbox order. */
export declare function mergePage(current: InboxCard[], page: InboxCard[]): InboxCard[];
export declare function withRead(state: InboxState, ids: string[]): InboxState;
export declare function withClicked(state: InboxState, id: string): InboxState;
export declare function withoutCard(state: InboxState, id: string): InboxState;
/** Badge text: nothing at 0, "9+" above 9. */
export declare function badgeText(count: number): string;
/** "now", "5m", "3h", "2d", or a short date after a week. */
export declare function relativeTime(iso: string | null, now?: number): string;
/** CSS custom properties for the inbox from the workspace look (unsafe values are dropped). */
export declare function themeVars(theme: InboxTheme | null | undefined): Record<string, string>;
//# sourceMappingURL=model.d.ts.map