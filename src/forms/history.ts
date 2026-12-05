/**
 * Signup form history in this browser (views, closes, submits and the A/B design picked),
 * shared by popup forms and inline embeds.
 */
import { pickVariant, type FormHistory, type FormHistoryMap, type PublicSignupForm } from './rules';
import { storageGet, storageSet } from './storage';

const HISTORY_KEY = '_tappd_forms';

export function readFormHistory(): FormHistoryMap {
  try { return JSON.parse(storageGet(window.localStorage, HISTORY_KEY) || '{}') || {}; } catch { return {}; }
}

export function updateFormHistory(formId: string, patch: Partial<FormHistory>): void {
  const all = readFormHistory();
  all[formId] = { ...(all[formId] || {}), ...patch };
  storageSet(window.localStorage, HISTORY_KEY, JSON.stringify(all));
}

/**
 * The A/B design for this visitor. Stored per form so it survives identify() changing the
 * anonymous id; a new test (new key) assigns again. The popup and an inline embed of the same
 * form show the same design.
 */
export function chooseFormVariant(form: PublicSignupForm, anonymousId: string): { id: string; config: any } | null {
  const exp = form.experiment;
  if (!exp?.variants?.length) return null;
  const saved = readFormHistory()[form.id]?.variant || '';
  const [savedKey, savedId] = saved.split(':');
  let id = savedKey === exp.key ? savedId : null;
  if (!id || !exp.variants.some((v) => v.id === id && Number(v.weight) > 0)) {
    id = pickVariant(exp.variants, `${anonymousId}:${form.id}:${exp.key}`);
    if (id) updateFormHistory(form.id, { variant: `${exp.key}:${id}` });
  }
  const chosen = exp.variants.find((v) => v.id === id);
  return chosen?.config ? { id: chosen.id, config: chosen.config } : null;
}
