/** The placeholder attribute: <div data-tappd-form="FORM_ID"></div>. */
export declare const FORM_ATTR = "data-tappd-form";
/** Set by the SDK on a placeholder: loading | ready | unavailable | closed. */
export declare const FORM_STATE_ATTR = "data-tappd-form-state";
/** Form ids are Mongo ObjectIds: 24 hex characters. Returns the trimmed id or null. */
export declare function parseFormId(value: unknown): string | null;
export type InlineLinkAction = 'close' | 'next' | 'previous';
/** tappd.closeIAM() / tappd.nextPage() / tappd.previousPage() links, as an action. */
export declare function tappdLinkAction(href: unknown): InlineLinkAction | null;
/**
 * Button blocks whose link is a tappd.* call go through the SDK's global handlers, which act
 * on the popup or in-app message on screen. In an inline form they must act on that form, so
 * turn them into button actions the form session handles. Returns a new config.
 */
export declare function rewriteInlineActions(config: any): any;
/**
 * Shell style for an inline form: the popup's look (background, border, corners, padding)
 * without the overlay sizing. It fills its container up to the design's fixed width, and its
 * height follows the content.
 */
export declare function inlineShellStyle(config: any, pageIndex?: number): Record<string, string>;
/**
 * Inline views count once per browser session per form, so a form in a footer that is on
 * every page doesn't swamp the report. `raw` is the stored list (JSON array of ids).
 * Returns whether this is the first view and the list to store.
 */
export declare function markInlineView(raw: string | null, formId: string): {
    first: boolean;
    next: string;
};
/**
 * What an inline form does when the visitor closes it, or moves past its last page.
 * Before signing up a close hides the form (until the next page load). After signing up the
 * success page stays; moving past the last page shows a short thank-you.
 */
export declare function inlineEndAction(reason: 'dismissed' | 'button' | 'completed', submitted: boolean): 'hide' | 'keep' | 'thanks';
/** Thank-you line once the last page is passed (the double opt-in notice while pending). */
export declare function inlineThanksText(form: {
    doubleOptIn?: boolean;
    pendingNotice?: string;
}, values: {
    discount_code?: string | null;
}): string;
//# sourceMappingURL=inlineRules.d.ts.map