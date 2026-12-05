import { type FormSessionHost } from './formSession';
export interface InlineFormsHost extends FormSessionHost {
    ensureStyles(): void;
}
export declare class InlineForms {
    private host;
    private opts;
    private mounted;
    /** mount() calls made before start() (consent pending, page still loading). */
    private queued;
    private forms;
    private observer;
    private syncTimer;
    private running;
    private seq;
    constructor(host: InlineFormsHost, opts: {
        autoMount: boolean;
    });
    /** Begin mounting (called once the SDK may track). Safe to call again. */
    start(): void;
    /** Stop and take every inline form off the page (consent withdrawn). */
    stop(): void;
    /**
     * Mount a form into an element (or a CSS selector). The id defaults to the element's
     * data-tappd-form attribute. Resolves true once the form is on the page.
     */
    mount(target: Element | string, formId?: string): Promise<boolean>;
    /** Take the form out of an element and put back what the element held before. */
    unmount(target: Element | string): void;
    /** Mount every data-tappd-form placeholder under `root` (default: the whole page). */
    scan(root?: ParentNode): void;
    /** Mount new placeholders and forget forms whose element left the page. */
    private sync;
    private observe;
    /** One fetch per form per page; a failure can be retried by the next mount. */
    private load;
    private show;
    /**
     * tappd.closeIAM() / nextPage() / previousPage() links in HTML blocks call the SDK's global
     * handlers, which act on the popup on screen. Catch them first (capture phase) and apply
     * them to this form.
     */
    private routeTappdLinks;
    private end;
}
//# sourceMappingURL=inlineForms.d.ts.map