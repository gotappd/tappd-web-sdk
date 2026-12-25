/**
 * Banner styles: the eight designed banners (announcement bar, countdown bar, promo code, big
 * offer, editorial hero, feature card, corner card, free shipping progress), drawn with plain DOM
 * so the web SDK and the editor preview run the very same code.
 *
 * TWIN FILE: packages/web-sdk/src/bannerStyles.ts and apps/front/utils/bannerStyles.ts are kept
 * byte-identical. Change one, then copy it over the other.
 *
 * Every element is reset with an inline `all: unset` (the root with `all: initial`) before its own
 * styles, so store themes can't restyle it. Text goes in with textContent, links and image URLs
 * are checked, and nothing here reads or writes outside the banner except the shared stylesheet.
 */
export declare const BANNER_STYLES: string[];
export type BannerStyle = 'announcement' | 'countdown' | 'promo_code' | 'big_offer' | 'editorial' | 'feature' | 'corner' | 'shipping';
/** The style a version uses, or null for the older layouts (bar, stacked, split, image behind). */
export declare function bannerStyleOf(design: any): BannerStyle | null;
export interface CartTotal {
    /** In the store's currency, major units (49.5 = $49.50). */
    total: number;
    currency: string;
}
export interface StyleRenderOptions {
    /** Makes element ids unique on the page (the banner id). */
    idPrefix: string;
    /** Button or link pressed: action 'link' (with link), 'close', 'copy', or 'none' (tracked only). */
    onCta: (cta: {
        action: string;
        link?: string;
    }) => void;
    /** Close button handler; no close button when null. */
    onClose: (() => void) | null;
    closeLabel?: string;
    /** The site's own fonts, for the "Your site's fonts" choice. */
    siteFonts?: {
        body: string;
        heading: string;
    } | null;
    /** Free shipping bar: the visitor's cart, or null when the store has none Tappd can read. */
    getCart?: (() => Promise<CartTotal | null>) | null;
    /** Editor preview: no auto-hide when a countdown ends, cart is the sample one. */
    preview?: boolean;
}
export interface StyledBanner {
    element: HTMLElement;
    titleEl: HTMLElement | null;
    /** Re-lay out for the banner's current width (call after it's in the page and on resize). */
    applyResponsive: () => void;
    /** Stop timers and listeners. Also happens on its own once the banner leaves the page. */
    destroy: () => void;
}
/**
 * The few banner styles that can't be inline: focus ring, hover, no theme pseudo-elements.
 * !important because each banner part is reset with an inline `all: unset`.
 */
export declare function ensureBannerStyles(): void;
/** Links: http(s), site-relative, anchors, mailto and tel only. */
export declare function safeLink(url: any): string;
/** #rgb / #rrggbb with alpha, or the colour as given when it isn't hex. */
export declare function withAlpha(color: string, a: number): string;
export declare function formatMoney(amount: number, currency: string): string;
/** Draws one of the eight styles from a version's content, design and config. */
export declare function renderStyledBanner(style: BannerStyle, variant: any, opts: StyleRenderOptions): StyledBanner;
/** Starter content and colours when someone picks a style (their own brand colour as the accent). */
export declare function styleStarter(style: BannerStyle, brand: string): {
    content: any;
    design: any;
};
//# sourceMappingURL=bannerStyles.d.ts.map