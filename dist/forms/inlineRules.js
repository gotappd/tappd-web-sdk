/**
 * Pure rules for inline signup form embeds (<div data-tappd-form="FORM_ID">). No DOM access
 * here, so these are easy to test.
 */
import { resolveIamModalContainerStyle } from '../resolveIamCanvasLayout';
/** The placeholder attribute: <div data-tappd-form="FORM_ID"></div>. */
export const FORM_ATTR = 'data-tappd-form';
/** Set by the SDK on a placeholder: loading | ready | unavailable | closed. */
export const FORM_STATE_ATTR = 'data-tappd-form-state';
/** Form ids are Mongo ObjectIds: 24 hex characters. Returns the trimmed id or null. */
export function parseFormId(value) {
    const id = typeof value === 'string' ? value.trim() : '';
    return /^[a-f0-9]{24}$/i.test(id) ? id.toLowerCase() : null;
}
/** tappd.closeIAM() / tappd.nextPage() / tappd.previousPage() links, as an action. */
export function tappdLinkAction(href) {
    const h = typeof href === 'string' ? href : '';
    if (/tappd\.closeIAM\(/.test(h))
        return 'close';
    if (/tappd\.nextPage\(/.test(h))
        return 'next';
    if (/tappd\.previousPage\(/.test(h))
        return 'previous';
    return null;
}
const ACTION_TYPES = { close: 'close', next: 'tappd_next', previous: 'tappd_previous' };
/**
 * Button blocks whose link is a tappd.* call go through the SDK's global handlers, which act
 * on the popup or in-app message on screen. In an inline form they must act on that form, so
 * turn them into button actions the form session handles. Returns a new config.
 */
export function rewriteInlineActions(config) {
    const walk = (v) => {
        var _a;
        if (Array.isArray(v))
            return v.map(walk);
        if (!v || typeof v !== 'object')
            return v;
        const out = {};
        for (const k of Object.keys(v))
            out[k] = walk(v[k]);
        const button = out.type === 'button' ? (_a = out.config) === null || _a === void 0 ? void 0 : _a.button : null;
        const action = button ? tappdLinkAction(button.link) : null;
        if (button && action) {
            out.config = Object.assign(Object.assign({}, out.config), { button: Object.assign(Object.assign({}, button), { link: '#', action: { type: ACTION_TYPES[action] } }) });
        }
        return out;
    };
    return walk(config);
}
const FIXED_LENGTH = /^\d+(\.\d+)?(px|rem|em)$/;
/** "480" → "480px"; "480px" / "30rem" kept; percentages and anything else → ''. */
function fixedLength(value) {
    if (typeof value === 'number' && Number.isFinite(value) && value > 0)
        return `${value}px`;
    const s = typeof value === 'string' ? value.trim() : '';
    if (/^\d+(\.\d+)?$/.test(s) && Number(s) > 0)
        return `${s}px`;
    return FIXED_LENGTH.test(s) ? s : '';
}
/**
 * Shell style for an inline form: the popup's look (background, border, corners, padding)
 * without the overlay sizing. It fills its container up to the design's fixed width, and its
 * height follows the content.
 */
export function inlineShellStyle(config, pageIndex = 0) {
    const style = Object.assign({}, resolveIamModalContainerStyle(config, pageIndex));
    const cs = (config === null || config === void 0 ? void 0 : config.containerSettings) || {};
    const full = cs.widthMode === 'full';
    const max = full ? '' : fixedLength(cs.customWidth) || fixedLength(style.maxWidth) || fixedLength(style.width);
    delete style.maxHeight;
    delete style.height;
    style.width = '100%';
    style.maxWidth = max || '100%';
    style.margin = max ? '0 auto' : '0';
    style.position = 'relative';
    style.boxSizing = 'border-box';
    style.overflow = 'hidden';
    return style;
}
/**
 * Inline views count once per browser session per form, so a form in a footer that is on
 * every page doesn't swamp the report. `raw` is the stored list (JSON array of ids).
 * Returns whether this is the first view and the list to store.
 */
export function markInlineView(raw, formId) {
    let seen = [];
    try {
        const parsed = JSON.parse(raw || '[]');
        if (Array.isArray(parsed))
            seen = parsed.filter((x) => typeof x === 'string');
    }
    catch (_a) {
        seen = [];
    }
    if (seen.indexOf(formId) >= 0)
        return { first: false, next: JSON.stringify(seen) };
    seen.push(formId);
    return { first: true, next: JSON.stringify(seen.slice(-50)) };
}
/**
 * What an inline form does when the visitor closes it, or moves past its last page.
 * Before signing up a close hides the form (until the next page load). After signing up the
 * success page stays; moving past the last page shows a short thank-you.
 */
export function inlineEndAction(reason, submitted) {
    if (reason === 'completed')
        return submitted ? 'thanks' : 'hide';
    return submitted ? 'keep' : 'hide';
}
/** Thank-you line once the last page is passed (the double opt-in notice while pending). */
export function inlineThanksText(form, values) {
    if (form.doubleOptIn && form.pendingNotice && values.discount_code === form.pendingNotice)
        return form.pendingNotice;
    return 'Thanks for signing up.';
}
//# sourceMappingURL=inlineRules.js.map