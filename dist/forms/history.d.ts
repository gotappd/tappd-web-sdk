/**
 * Signup form history in this browser (views, closes, submits and the A/B design picked),
 * shared by popup forms and inline embeds.
 */
import { type FormHistory, type FormHistoryMap, type PublicSignupForm } from './rules';
export declare function readFormHistory(): FormHistoryMap;
export declare function updateFormHistory(formId: string, patch: Partial<FormHistory>): void;
/**
 * The A/B design for this visitor. Stored per form so it survives identify() changing the
 * anonymous id; a new test (new key) assigns again. The popup and an inline embed of the same
 * form show the same design.
 */
export declare function chooseFormVariant(form: PublicSignupForm, anonymousId: string): {
    id: string;
    config: any;
} | null;
//# sourceMappingURL=history.d.ts.map