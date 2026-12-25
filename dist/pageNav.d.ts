/**
 * Page buttons for multi-page in-app messages: eight designed styles drawn in plain DOM.
 *
 * Kept byte-identical in packages/web-sdk/src/pageNav.ts and apps/front/utils/iamPageNav.ts
 * so the builder preview draws exactly what the SDK draws. Compare the two files after edits.
 *
 * config.pageNavigation picks the style. Without it (older messages) the SDK keeps its classic
 * Previous / Next buttons; showNavigationButtons === false still hides every control.
 * Every element resets theme CSS with `all: unset`, so store themes can't restyle it.
 */
export type IamPageNavStyle = 'buttons' | 'arrows_dots' | 'dots' | 'progress' | 'steps' | 'sides' | 'links' | 'hidden';
export declare const IAM_PAGE_NAV_STYLES: IamPageNavStyle[];
export interface IamPageNavColors {
    /** Primary button and active dot. */
    fill?: string;
    /** Text and icons on the fill. */
    text?: string;
    /** Border of secondary buttons. */
    outline?: string;
    /** Back label, links and step text. */
    ink?: string;
    /** Inactive dots and the progress track. */
    dot?: string;
}
export interface IamPageNavigation {
    style?: IamPageNavStyle;
    backLabel?: string;
    nextLabel?: string;
    doneLabel?: string;
    /** Back on the first page: hidden (default) or shown greyed out. */
    firstPage?: 'hide' | 'disable';
    /** Last page: Next becomes Done and closes the message (default), or is hidden. */
    lastPage?: 'done' | 'hide';
    shape?: 'pill' | 'rounded' | 'square';
    size?: 'sm' | 'md' | 'lg';
    /** Space between the content and the bottom controls, in px. */
    spaceAbove?: number;
    colors?: IamPageNavColors;
    /** Builder only: colors follow the workspace Branding settings. */
    useBrand?: boolean;
}
export interface PageNavHandlers {
    onPrev: () => void;
    onNext: () => void;
    onGo: (pageIndex: number) => void;
    /** Last-page Done: closes the message. */
    onDone: () => void;
}
export interface PageNavParts {
    /** Above the content (the progress bar). */
    top: HTMLElement | null;
    /** Under the content, in the message's flow. */
    bottom: HTMLElement | null;
    /** Positioned over the message (side arrows); the host must be position: relative. */
    overlay: HTMLElement | null;
    /** Left and right padding the content needs so side arrows don't cover it, in px. */
    sideInset: number;
}
/** Content padding beside the side arrows. */
export declare const SIDE_NAV_INSET = 54;
export declare const DEFAULT_PAGE_NAV_COLORS: Required<IamPageNavColors>;
/** The style to draw, or null for the classic Previous / Next buttons. */
export declare function pageNavStyleOf(config: any): IamPageNavStyle | null;
/**
 * Builds the controls for the current page. Returns null for a single page, for
 * showNavigationButtons === false, or when no style is set (the caller draws the classic buttons).
 */
export declare function buildPageNav(config: any, pageIndex: number, pageCount: number, handlers: PageNavHandlers, doc?: Document): PageNavParts | null;
//# sourceMappingURL=pageNav.d.ts.map