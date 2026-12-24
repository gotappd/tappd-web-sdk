var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
/**
 * Signup forms: on-site popups for anonymous or known visitors (configured in the dashboard
 * under Signup forms). Fetches live forms once, re-checks targeting on every page view,
 * and shows at most one form at a time, sharing the in-app message slot.
 *
 * What happens inside a shown form (pages, submit steps, prize games) lives in FormSession,
 * which inline embeds (InlineForms) use too.
 */
import { renderMessage } from '../renderers/messageRenderer';
import { isEligible, isMobileViewport, } from './rules';
import { TriggerEngine } from './triggers';
import { storageGet, storageSet } from './storage';
import { chooseFormVariant, readFormHistory, updateFormHistory } from './history';
import { FormSession, sendFormEvents } from './formSession';
const PAGE_COUNT_KEY = '_tappd_form_pages';
const SLOT_RETRY_MS = 3000;
const SLOT_RETRY_LIMIT = 10;
function removeRendered(el, immediate = false) {
    if (!el)
        return;
    const overlay = el.closest('.tappd-message-overlay') || el;
    if (immediate) {
        overlay.remove();
        return;
    }
    overlay.style.transition = 'opacity 0.2s ease-out';
    overlay.style.opacity = '0';
    setTimeout(() => overlay.remove(), 200);
}
export class SignupForms {
    constructor(host) {
        this.host = host;
        this.forms = [];
        this.engines = new Map();
        this.open = null;
        this.teaserEl = null;
        this.teaserHiddenThisSession = false;
        this.shownThisPage = new Set();
        this.started = false;
        this.loaded = false;
    }
    start() {
        return __awaiter(this, void 0, void 0, function* () {
            var _a;
            if (this.started || typeof window === 'undefined')
                return;
            this.started = true;
            try {
                const res = yield fetch(`${this.host.apiUrl}/forms/active`, {
                    method: 'GET',
                    headers: { 'Content-Type': 'application/json', 'X-App-Id': this.host.appId },
                });
                if (!res.ok)
                    return;
                const body = yield res.json();
                this.forms = Array.isArray((_a = body === null || body === void 0 ? void 0 : body.data) === null || _a === void 0 ? void 0 : _a.forms) ? body.data.forms : [];
            }
            catch (err) {
                this.host.log('[Tappd SDK] Signup forms fetch failed', err);
                return;
            }
            this.loaded = true;
            if (!this.forms.length)
                return;
            this.host.ensureStyles();
            this.onPageView();
        });
    }
    /** Call on every page view (including SPA route changes). */
    onPageView() {
        // Page views before the forms load are covered by start(), which counts the current page.
        if (!this.loaded)
            return;
        const count = Number(storageGet(window.sessionStorage, PAGE_COUNT_KEY) || 0) + 1;
        storageSet(window.sessionStorage, PAGE_COUNT_KEY, String(count));
        if (!this.forms.length)
            return;
        this.shownThisPage.clear();
        this.evaluate(count);
    }
    /** Call on every tracked event so event triggers can fire. */
    onEvent(name) {
        this.engines.forEach((engine) => engine.notifyEvent(name));
    }
    /** True while a form is on screen (the SDK routes close/next/previous links here). */
    isOpen() {
        return Boolean(this.open);
    }
    closeFromButton() {
        this.close('button');
    }
    /** Next-page links only move past pages without a form step, so nobody skips the email step. */
    nextFromButton() {
        var _a;
        (_a = this.open) === null || _a === void 0 ? void 0 : _a.next();
    }
    previousFromButton() {
        var _a;
        (_a = this.open) === null || _a === void 0 ? void 0 : _a.previous();
    }
    destroy() {
        this.engines.forEach((e) => e.destroy());
        this.engines.clear();
        this.removeTeaser();
    }
    eligibleForms() {
        const ctx = {
            url: window.location.href,
            mobile: isMobileViewport(window.innerWidth, navigator.userAgent),
            visitor: { known: Boolean(this.host.getExternalId()), subscribed: Boolean(this.host.getEmail()) },
            history: readFormHistory(),
            now: Date.now(),
        };
        return this.forms.filter((f) => isEligible(f, ctx));
    }
    evaluate(pageCount) {
        var _a, _b;
        this.engines.forEach((e) => e.destroy());
        this.engines.clear();
        const eligible = this.eligibleForms();
        const mobile = isMobileViewport(window.innerWidth, navigator.userAgent);
        for (const form of eligible) {
            const rules = ((_a = form.triggers) === null || _a === void 0 ? void 0 : _a.rules) || [];
            if (!rules.length)
                continue;
            const engine = new TriggerEngine(rules, ((_b = form.triggers) === null || _b === void 0 ? void 0 : _b.match) === 'all' ? 'all' : 'any', { pageCount, mobile }, () => {
                this.engines.delete(form.id);
                this.tryShow(form, 0);
            });
            this.engines.set(form.id, engine);
            engine.start();
        }
        const teaserForm = eligible.find((f) => { var _a, _b; return ((_a = f.teaser) === null || _a === void 0 ? void 0 : _a.enabled) && ((_b = f.teaser) === null || _b === void 0 ? void 0 : _b.showBeforeOpen); });
        if (teaserForm && !this.open)
            this.showTeaser(teaserForm);
    }
    tryShow(form, attempt) {
        if (this.open || this.shownThisPage.has(form.id))
            return;
        if (!this.host.isSlotFree()) {
            if (attempt < SLOT_RETRY_LIMIT)
                setTimeout(() => this.tryShow(form, attempt + 1), SLOT_RETRY_MS);
            return;
        }
        this.show(form);
    }
    show(form) {
        var _a;
        this.removeTeaser();
        const slotId = `form_${form.id}`;
        this.host.claimSlot(slotId);
        this.shownThisPage.add(form.id);
        const variant = chooseFormVariant(form, this.host.getAnonymousId());
        const session = new FormSession(this.host, {
            form,
            config: (variant === null || variant === void 0 ? void 0 : variant.config) || form.config,
            variantId: variant === null || variant === void 0 ? void 0 : variant.id,
            slotId,
            draw: (message, options, previous) => {
                removeRendered(previous, true);
                return renderMessage(message, Object.assign(Object.assign({}, options), { containerId: this.host.containerId }));
            },
            onEnd: (reason) => {
                if (this.open === session)
                    this.close(reason);
            },
            onSubmitted: () => updateFormHistory(form.id, { submittedAt: Date.now() }),
        });
        this.open = session;
        session.render();
        updateFormHistory(form.id, { views: (((_a = readFormHistory()[form.id]) === null || _a === void 0 ? void 0 : _a.views) || 0) + 1 });
        sendFormEvents(this.host, form.id, [{ type: 'view' }], variant === null || variant === void 0 ? void 0 : variant.id);
    }
    close(reason) {
        var _a;
        const o = this.open;
        if (!o)
            return;
        o.end();
        removeRendered(o.element);
        this.open = null;
        this.host.releaseSlot(o.slotId);
        if (!o.submitted) {
            updateFormHistory(o.form.id, { closedAt: Date.now() });
            sendFormEvents(this.host, o.form.id, [{ type: 'close' }], o.variantId);
            if (((_a = o.form.teaser) === null || _a === void 0 ? void 0 : _a.enabled) && o.form.teaser.showAfterClose !== false && reason !== 'completed') {
                this.showTeaser(o.form);
            }
        }
    }
    showTeaser(form) {
        if (this.teaserHiddenThisSession || this.teaserEl)
            return;
        const t = form.teaser || {};
        const right = t.position === 'bottom_right' || t.position === 'right';
        const side = t.position === 'left' || t.position === 'right';
        const wrap = document.createElement('div');
        wrap.className = 'tappd-form-teaser';
        wrap.style.cssText = [
            'position:fixed', 'z-index:2147483000', 'display:flex', 'align-items:center', 'gap:4px',
            side ? 'top:50%' : 'bottom:16px',
            right ? 'right:16px' : 'left:16px',
            side ? `transform:translateY(-50%) rotate(${right ? -90 : 90}deg)` : '',
            side ? `transform-origin:${right ? 'right' : 'left'} center` : '',
        ].filter(Boolean).join(';');
        const open = document.createElement('button');
        open.type = 'button';
        open.textContent = t.text || 'Get 10% off';
        open.style.cssText = 'border:0;border-radius:999px;padding:10px 16px;font:600 14px/1.2 system-ui,sans-serif;background:#111;color:#fff;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,.18);';
        open.addEventListener('click', () => {
            this.removeTeaser();
            this.shownThisPage.delete(form.id);
            this.tryShow(form, 0);
        });
        const hide = document.createElement('button');
        hide.type = 'button';
        hide.setAttribute('aria-label', 'Hide offer');
        hide.textContent = '×';
        hide.style.cssText = 'border:0;border-radius:999px;width:28px;height:28px;font:600 16px/1 system-ui,sans-serif;background:#fff;color:#111;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.15);';
        hide.addEventListener('click', () => {
            this.teaserHiddenThisSession = true;
            this.removeTeaser();
        });
        wrap.appendChild(open);
        wrap.appendChild(hide);
        document.body.appendChild(wrap);
        this.teaserEl = wrap;
    }
    removeTeaser() {
        var _a;
        (_a = this.teaserEl) === null || _a === void 0 ? void 0 : _a.remove();
        this.teaserEl = null;
    }
}
//# sourceMappingURL=signupForms.js.map