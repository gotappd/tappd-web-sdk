import { type PopupBrowserState } from './browserState';
export interface BuiltBanner {
    element: HTMLElement;
    titleEl: HTMLElement | null;
    applyResponsive: (() => void) | null;
}
export interface FloatingPopupHost {
    appId: string;
    apiUrl: string;
    /** Visit marker and per-banner history (shared with inline banners). */
    state: PopupBrowserState;
    getUserId(): string;
    getExternalId(): string | null;
    isSlotFree(): boolean;
    claimSlot(id: string): void;
    releaseSlot(id: string): void;
    buildContent(banner: any, variant: any, opts: {
        onCta: (cta: any) => void;
        onClose: () => void;
        closeLabel: string;
    }): BuiltBanner;
    trackDisplay(bannerId: string, variantId: string, selector: string): Promise<string>;
    trackClick(bannerId: string, displayId: string): Promise<void>;
    trackDismiss(bannerId: string, displayId: string): Promise<void>;
    log(...args: any[]): void;
}
export declare class FloatingPopups {
    private host;
    private items;
    private engines;
    private open;
    private shownThisPage;
    private started;
    private previewing;
    private lastHref;
    private fetchSeq;
    constructor(host: FloatingPopupHost);
    /** Begin (or resume after consent): evaluate the current page. */
    start(): void;
    /** Stop watching and remove anything on screen without tracking (consent withdrawn). */
    stop(): void;
    /** Call on every page view (including SPA route changes). Same URL twice is ignored. */
    onPageView(): void;
    /** ?tappd_preview=<token>: show that banner straight away, ignoring rules and history. */
    preview(token: string): Promise<void>;
    isOpen(): boolean;
    private fetchFloating;
    private eligible;
    private evaluate;
    private destroyEngines;
    private tryShow;
    private ensureStyles;
    /** Inline banners (preview only): their spot on the page, when it exists. */
    private inlineSpot;
    private show;
    /** Esc closes; the centre modal also keeps Tab inside itself. */
    private installKeyboard;
    private handleCta;
    /**
     * dismiss: closed by the visitor (close button, Esc, backdrop, a close CTA): tracked and
     * remembered for this visit. auto: auto-hide delay (tracked like inline banners). silent:
     * nothing tracked (consent withdrawn, preview replaced).
     */
    private close;
}
//# sourceMappingURL=floatingPopups.d.ts.map