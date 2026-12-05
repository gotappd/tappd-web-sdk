import { type FormSessionHost } from './formSession';
export interface SignupFormHost extends FormSessionHost {
    containerId?: string;
    getExternalId(): string | null;
    getEmail(): string | undefined;
    /** One message or form on screen at a time. */
    isSlotFree(): boolean;
    claimSlot(id: string): void;
    releaseSlot(id: string): void;
    ensureStyles(): void;
}
export declare class SignupForms {
    private host;
    private forms;
    private engines;
    private open;
    private teaserEl;
    private teaserHiddenThisSession;
    private shownThisPage;
    private started;
    private loaded;
    constructor(host: SignupFormHost);
    start(): Promise<void>;
    /** Call on every page view (including SPA route changes). */
    onPageView(): void;
    /** Call on every tracked event so event triggers can fire. */
    onEvent(name: string): void;
    /** True while a form is on screen (the SDK routes close/next/previous links here). */
    isOpen(): boolean;
    closeFromButton(): void;
    /** Next-page links only move past pages without a form step, so nobody skips the email step. */
    nextFromButton(): void;
    previousFromButton(): void;
    destroy(): void;
    private eligibleForms;
    private evaluate;
    private tryShow;
    private show;
    private close;
    private showTeaser;
    private removeTeaser;
}
//# sourceMappingURL=signupForms.d.ts.map