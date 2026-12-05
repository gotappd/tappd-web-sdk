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
export declare class InboxUI {
    private inbox;
    private options;
    private root;
    private bell;
    private badge;
    private panel;
    private list;
    private open;
    private readTimer;
    private cleanups;
    constructor(inbox: TappdInbox, options: InboxUIOptions);
    mount(): void;
    destroy(): void;
    show(): void;
    close(returnFocus?: boolean): void;
    render(): void;
    private applyTheme;
    private scheduleMarkRead;
    private cardEl;
}
//# sourceMappingURL=ui.d.ts.map