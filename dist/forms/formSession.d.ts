/**
 * One signup form on screen: its pages, the email / phone submit steps, the prize game and
 * the error line. Shared by popup forms (SignupForms) and inline embeds (InlineForms); the
 * owner decides where the form is drawn and what happens when it ends.
 *
 * Form pages follow the in-app message format. A page whose form has an email field is the
 * email step, one with a phone field is the phone step, and the page after the last step is
 * the success page. {{ discount_code }} and {{ wheel_prize }} are filled in on the pages
 * after the email step.
 */
import { type PublicSignupForm } from './rules';
import { IamGameSession } from '../iamGames';
export interface FormSessionHost {
    appId: string;
    apiUrl: string;
    getAnonymousId(): string;
    identify(externalId: string, email: string): Promise<void>;
    rememberEmail(email: string): void;
    log(...args: any[]): void;
}
export type FormEndReason = 'dismissed' | 'button' | 'completed';
export interface FormSessionOptions {
    form: PublicSignupForm;
    /** The design being shown: the form's own, or the A/B test variant picked for this visitor. */
    config: any;
    variantId?: string;
    /** Id of the rendered message (popups: `form_<id>`, which the SDK's close/next links use). */
    slotId: string;
    /** Draw the current page, replacing `previous`, and return the new element. */
    draw(message: any, options: any, previous: HTMLElement | null): HTMLElement;
    /** The visitor closed the form, or moved past its last page. */
    onEnd(reason: FormEndReason): void;
    /** The email step succeeded. */
    onSubmitted?(): void;
}
/** Counts a view or close for the form's report. */
export declare function sendFormEvents(host: Pick<FormSessionHost, 'apiUrl' | 'appId'>, formId: string, events: {
    type: 'view' | 'close';
}[], variantId?: string): void;
export declare class FormSession {
    private host;
    private opts;
    readonly form: PublicSignupForm;
    readonly config: any;
    readonly variantId?: string;
    readonly slotId: string;
    element: HTMLElement | null;
    pageIndex: number;
    values: {
        discount_code?: string | null;
        wheel_prize?: string | null;
    };
    stepToken?: string;
    submitted: boolean;
    busy: boolean;
    /** Set by the owner once the form is closed; late callbacks (fetch, timers) then do nothing. */
    ended: boolean;
    /** Scratch / gift box state (not used for the wheel, which keeps its own spin path). */
    game?: IamGameSession;
    constructor(host: FormSessionHost, opts: FormSessionOptions);
    end(): void;
    /** Next-page links only move past pages without a form step, so nobody skips the email step. */
    next(): void;
    previous(): void;
    pages(): any[];
    /** The element whose controls belong to the form (the overlay for popups). */
    private scope;
    /**
     * Scratch card or gift boxes: prizes are the form's wheel labels and the draw comes from the
     * email submit (no /play), so the game stays locked until handleSubmit unlocks it.
     */
    private createGame;
    render(): void;
    handleSubmit(data: Record<string, any>): Promise<void>;
    /** Next page, or end when the form has no more pages. */
    advance(): void;
    /** Greys out the form's controls while the wheel spins. */
    setSubmitting(on: boolean): void;
    setError(message: string | null): void;
    /** On Shopify storefronts, visiting /discount/CODE stores the code for checkout. */
    private applyShopifyDiscount;
}
//# sourceMappingURL=formSession.d.ts.map