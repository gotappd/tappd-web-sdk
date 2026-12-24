/**
 * Signup form history in this browser (views, closes, submits and the A/B design picked),
 * shared by popup forms and inline embeds.
 */
import { pickVariant } from './rules';
import { storageGet, storageSet } from './storage';
const HISTORY_KEY = '_tappd_forms';
export function readFormHistory() {
    try {
        return JSON.parse(storageGet(window.localStorage, HISTORY_KEY) || '{}') || {};
    }
    catch (_a) {
        return {};
    }
}
export function updateFormHistory(formId, patch) {
    const all = readFormHistory();
    all[formId] = Object.assign(Object.assign({}, (all[formId] || {})), patch);
    storageSet(window.localStorage, HISTORY_KEY, JSON.stringify(all));
}
/**
 * The A/B design for this visitor. Stored per form so it survives identify() changing the
 * anonymous id; a new test (new key) assigns again. The popup and an inline embed of the same
 * form show the same design.
 */
export function chooseFormVariant(form, anonymousId) {
    var _a, _b;
    const exp = form.experiment;
    if (!((_a = exp === null || exp === void 0 ? void 0 : exp.variants) === null || _a === void 0 ? void 0 : _a.length))
        return null;
    const saved = ((_b = readFormHistory()[form.id]) === null || _b === void 0 ? void 0 : _b.variant) || '';
    const [savedKey, savedId] = saved.split(':');
    let id = savedKey === exp.key ? savedId : null;
    if (!id || !exp.variants.some((v) => v.id === id && Number(v.weight) > 0)) {
        id = pickVariant(exp.variants, `${anonymousId}:${form.id}:${exp.key}`);
        if (id)
            updateFormHistory(form.id, { variant: `${exp.key}:${id}` });
    }
    const chosen = exp.variants.find((v) => v.id === id);
    return (chosen === null || chosen === void 0 ? void 0 : chosen.config) ? { id: chosen.id, config: chosen.config } : null;
}
//# sourceMappingURL=history.js.map