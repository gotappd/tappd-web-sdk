import { type PopupHints, type PopupHistory, type PopupHistoryMap } from './rules';
export declare const HISTORY_KEY = "_tappd_popups";
export declare const VISIT_KEY = "_tappd_visit";
/** Hints from the banner object, falling back to the item itself. */
export declare function hintsOf(raw: any): PopupHints;
export declare class PopupBrowserState {
    private getAnonymousId;
    private visitGapMs;
    private visitHref;
    private visit;
    constructor(getAnonymousId: () => string, visitGapMs: number);
    history(): PopupHistoryMap;
    updateHistory(id: string, patch: (h: PopupHistory | undefined) => PopupHistory): void;
    /** The current visit; the marker is updated once per page (URL). */
    currentVisit(): {
        visitStartAt: number;
        isNew: boolean;
    };
}
//# sourceMappingURL=browserState.d.ts.map