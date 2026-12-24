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
 * Inline signup forms: a published signup form drawn inside the page instead of as a popup.
 *
 *   <div data-tappd-form="FORM_ID"></div>      mounted on load and whenever one is added
 *   tappd.forms.mount(element, 'FORM_ID')      mounted from code
 *
 * Same design, submit steps, double opt-in and prize games as the popup (FormSession), but
 * in the page flow: no overlay, no close button, full width up to the design's width. Inline
 * forms ignore the popup's triggers, page rules and "how often" settings (the site placed
 * them) and never count as a popup view for those rules. A sign-up through an inline form
 * does count, so the popup stops showing to people who already signed up.
 *
 * Nothing is fetched or drawn until the SDK may track the visitor (consent mode): until then
 * the placeholder keeps whatever it contains.
 */
import { renderBlocks } from '../renderers/blockRenderer';
import { applyStyleMap, resolveIamScrollPaddingPx } from '../resolveIamCanvasLayout';
import { FormSession, sendFormEvents } from './formSession';
import { chooseFormVariant, updateFormHistory } from './history';
import { FORM_ATTR, FORM_STATE_ATTR, inlineEndAction, inlineShellStyle, inlineThanksText, markInlineView, parseFormId, rewriteInlineActions, tappdLinkAction, } from './inlineRules';
import { storageGet, storageSet } from './storage';
const INLINE_VIEWS_KEY = '_tappd_inline_views';
const SYNC_DELAY_MS = 50;
function blocksOf(config, pageIndex) {
    var _a;
    const pages = Array.isArray(config === null || config === void 0 ? void 0 : config.pages) ? config.pages : [];
    if (pages.length) {
        const page = pages[pageIndex] || pages[0];
        if ((_a = page === null || page === void 0 ? void 0 : page.blocks) === null || _a === void 0 ? void 0 : _a.length)
            return page.blocks;
    }
    return Array.isArray(config === null || config === void 0 ? void 0 : config.blocks) ? config.blocks : [];
}
function applyContentStyles(el, config) {
    const c = config === null || config === void 0 ? void 0 : config.contentSettings;
    if (!c)
        return;
    if (c.defaultFontFamily)
        el.style.fontFamily = c.defaultFontFamily;
    if (c.defaultFontSize)
        el.style.fontSize = c.defaultFontSize;
    if (c.defaultTextColor)
        el.style.color = c.defaultTextColor;
    if (c.contentAlignment)
        el.style.textAlign = c.contentAlignment;
    if (c.defaultLineHeight)
        el.style.lineHeight = c.defaultLineHeight;
}
/** Draw one page of a form in the page flow. Pinned rows sit at the top / bottom. */
function renderInlineForm(message, options) {
    var _a;
    const config = message.config || {};
    (_a = options.game) === null || _a === void 0 ? void 0 : _a.beginRender();
    const pageIndex = options.currentPageIndex || 0;
    const blocks = blocksOf(config, pageIndex);
    const root = document.createElement('div');
    root.className = 'tappd-message tappd-message-inline';
    root.setAttribute('data-tappd-inline', message._id);
    applyStyleMap(root, inlineShellStyle(config, pageIndex));
    const content = document.createElement('div');
    content.className = 'tappd-inline-form-content';
    content.style.padding = `${resolveIamScrollPaddingPx()}px`;
    content.style.boxSizing = 'border-box';
    content.style.width = '100%';
    applyContentStyles(content, config);
    const callbacks = {
        onButtonClick: (link, text, action) => { var _a; return (_a = options.onButtonClick) === null || _a === void 0 ? void 0 : _a.call(options, message._id, link, text, action); },
        onFormSubmit: (data, submitAction) => { var _a; return (_a = options.onFormSubmit) === null || _a === void 0 ? void 0 : _a.call(options, message._id, data, submitAction); },
        game: options.game,
    };
    const pin = (b) => { var _a, _b; return ((b === null || b === void 0 ? void 0 : b.type) === 'row' ? (_b = (_a = b === null || b === void 0 ? void 0 : b.config) === null || _a === void 0 ? void 0 : _a.row) === null || _b === void 0 ? void 0 : _b.pin : undefined); };
    const top = blocks.filter((b) => pin(b) === 'top');
    const bottom = blocks.filter((b) => pin(b) === 'bottom');
    const normal = blocks.filter((b) => pin(b) !== 'top' && pin(b) !== 'bottom');
    [top, normal, bottom].forEach((list) => renderBlocks(list, callbacks).forEach((el) => content.appendChild(el)));
    root.appendChild(content);
    return root;
}
function emptyInto(el, child) {
    while (el.firstChild)
        el.removeChild(el.firstChild);
    if (child)
        el.appendChild(child);
}
export class InlineForms {
    constructor(host, opts) {
        this.host = host;
        this.opts = opts;
        this.mounted = new Map();
        /** mount() calls made before start() (consent pending, page still loading). */
        this.queued = [];
        this.forms = new Map();
        this.observer = null;
        this.syncTimer = null;
        this.running = false;
        this.seq = 0;
    }
    /** Begin mounting (called once the SDK may track). Safe to call again. */
    start() {
        if (this.running || typeof document === 'undefined')
            return;
        this.running = true;
        const go = () => {
            if (!this.running)
                return;
            const queued = this.queued;
            this.queued = [];
            queued.forEach((q) => { this.mount(q.el, q.formId).catch(() => undefined); });
            if (this.opts.autoMount) {
                this.sync();
                this.observe();
            }
        };
        if (document.readyState === 'loading')
            document.addEventListener('DOMContentLoaded', go, { once: true });
        else
            go();
    }
    /** Stop and take every inline form off the page (consent withdrawn). */
    stop() {
        var _a;
        this.running = false;
        (_a = this.observer) === null || _a === void 0 ? void 0 : _a.disconnect();
        this.observer = null;
        if (this.syncTimer)
            clearTimeout(this.syncTimer);
        this.syncTimer = null;
        Array.from(this.mounted.keys()).forEach((el) => this.unmount(el));
        this.forms.clear();
    }
    /**
     * Mount a form into an element (or a CSS selector). The id defaults to the element's
     * data-tappd-form attribute. Resolves true once the form is on the page.
     */
    mount(target, formId) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a;
            const el = (typeof target === 'string' ? document.querySelector(target) : target);
            if (!el || typeof el.appendChild !== 'function') {
                this.host.log('[Tappd SDK] forms.mount: element not found', target);
                return false;
            }
            const id = parseFormId(formId !== null && formId !== void 0 ? formId : el.getAttribute(FORM_ATTR));
            if (!id) {
                this.host.log('[Tappd SDK] forms.mount: not a form id', formId !== null && formId !== void 0 ? formId : el.getAttribute(FORM_ATTR));
                return false;
            }
            if (!this.running) {
                this.queued = this.queued.filter((q) => q.el !== el).concat([{ el, formId: id }]);
                this.host.log('[Tappd SDK] Inline form waits for consent or page load', id);
                return false;
            }
            const current = this.mounted.get(el);
            if (current && current.formId === id && !((_a = current.session) === null || _a === void 0 ? void 0 : _a.ended))
                return Boolean(current.session);
            if (current)
                this.unmount(el);
            const entry = { el, formId: id, session: null, original: Array.from(el.childNodes), token: ++this.seq };
            this.mounted.set(el, entry);
            el.setAttribute(FORM_STATE_ATTR, 'loading');
            const form = yield this.load(id);
            if (this.mounted.get(el) !== entry)
                return false;
            if (!form) {
                el.setAttribute(FORM_STATE_ATTR, 'unavailable');
                this.host.log('[Tappd SDK] Inline form not available (not published, or another app’s form)', id);
                return false;
            }
            if (!el.isConnected) {
                this.mounted.delete(el);
                return false;
            }
            this.host.ensureStyles();
            this.show(entry, form);
            return true;
        });
    }
    /** Take the form out of an element and put back what the element held before. */
    unmount(target) {
        var _a;
        const el = (typeof target === 'string' ? document.querySelector(target) : target);
        if (!el)
            return;
        this.queued = this.queued.filter((q) => q.el !== el);
        const entry = this.mounted.get(el);
        if (!entry)
            return;
        this.mounted.delete(el);
        (_a = entry.session) === null || _a === void 0 ? void 0 : _a.end();
        emptyInto(el);
        entry.original.forEach((n) => el.appendChild(n));
        el.removeAttribute(FORM_STATE_ATTR);
    }
    /** Mount every data-tappd-form placeholder under `root` (default: the whole page). */
    scan(root) {
        var _a, _b, _c;
        if (!this.running)
            return;
        const scope = root || document;
        const nodes = [];
        if (((_b = (_a = scope).getAttribute) === null || _b === void 0 ? void 0 : _b.call(_a, FORM_ATTR)) != null)
            nodes.push(scope);
        (_c = scope.querySelectorAll) === null || _c === void 0 ? void 0 : _c.call(scope, `[${FORM_ATTR}]`).forEach((n) => nodes.push(n));
        for (const el of nodes) {
            const state = el.getAttribute(FORM_STATE_ATTR);
            const entry = this.mounted.get(el);
            const id = parseFormId(el.getAttribute(FORM_ATTR));
            // A placeholder whose id changed is mounted again; closed / unavailable ones stay put.
            if (entry ? entry.formId !== id : !state)
                this.mount(el).catch(() => undefined);
        }
    }
    /** Mount new placeholders and forget forms whose element left the page. */
    sync() {
        this.syncTimer = null;
        if (!this.running)
            return;
        this.mounted.forEach((entry, el) => {
            var _a;
            if (!el.isConnected) {
                (_a = entry.session) === null || _a === void 0 ? void 0 : _a.end();
                this.mounted.delete(el);
            }
        });
        this.scan();
    }
    observe() {
        if (this.observer || typeof MutationObserver === 'undefined' || !document.body)
            return;
        this.observer = new MutationObserver((records) => {
            // Ignore the forms' own redraws.
            const relevant = records.some((r) => {
                const t = r.target;
                if (r.type === 'attributes')
                    return true;
                if (this.mounted.has(t))
                    return false;
                return !(t && t.closest && t.closest('.tappd-message-inline'));
            });
            if (relevant && !this.syncTimer)
                this.syncTimer = setTimeout(() => this.sync(), SYNC_DELAY_MS);
        });
        this.observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: [FORM_ATTR] });
    }
    /** One fetch per form per page; a failure can be retried by the next mount. */
    load(formId) {
        let p = this.forms.get(formId);
        if (!p) {
            p = fetch(`${this.host.apiUrl}/forms/${encodeURIComponent(formId)}/embed`, {
                method: 'GET',
                headers: { 'Content-Type': 'application/json', 'X-App-Id': this.host.appId },
            })
                .then((res) => __awaiter(this, void 0, void 0, function* () {
                var _a;
                if (!res.ok) {
                    if (res.status !== 404)
                        this.forms.delete(formId);
                    return null;
                }
                const body = yield res.json().catch(() => null);
                const form = (_a = body === null || body === void 0 ? void 0 : body.data) === null || _a === void 0 ? void 0 : _a.form;
                return form && form.id ? form : null;
            }))
                .catch((err) => {
                this.forms.delete(formId);
                this.host.log('[Tappd SDK] Inline form fetch failed', err);
                return null;
            });
            this.forms.set(formId, p);
        }
        return p;
    }
    show(entry, form) {
        const el = entry.el;
        const variant = chooseFormVariant(form, this.host.getAnonymousId());
        const config = rewriteInlineActions((variant === null || variant === void 0 ? void 0 : variant.config) || form.config);
        const session = new FormSession(this.host, {
            form,
            config,
            variantId: variant === null || variant === void 0 ? void 0 : variant.id,
            slotId: `inline_${form.id}_${entry.token}`,
            draw: (message, options) => {
                const root = renderInlineForm(message, options);
                this.routeTappdLinks(root, entry, session);
                emptyInto(el, root);
                return root;
            },
            onEnd: (reason) => this.end(entry, session, reason),
            onSubmitted: () => updateFormHistory(form.id, { submittedAt: Date.now() }),
        });
        entry.session = session;
        session.render();
        el.setAttribute(FORM_STATE_ATTR, 'ready');
        const seen = markInlineView(storageGet(window.sessionStorage, INLINE_VIEWS_KEY), form.id);
        storageSet(window.sessionStorage, INLINE_VIEWS_KEY, seen.next);
        if (seen.first)
            sendFormEvents(this.host, form.id, [{ type: 'view' }], variant === null || variant === void 0 ? void 0 : variant.id);
    }
    /**
     * tappd.closeIAM() / nextPage() / previousPage() links in HTML blocks call the SDK's global
     * handlers, which act on the popup on screen. Catch them first (capture phase) and apply
     * them to this form.
     */
    routeTappdLinks(root, entry, session) {
        root.addEventListener('click', (e) => {
            const target = e.target;
            const link = target && target.closest ? target.closest('a[href]') : null;
            if (!link || !root.contains(link))
                return;
            const action = tappdLinkAction(link.getAttribute('href'));
            if (!action)
                return;
            e.preventDefault();
            e.stopPropagation();
            if (action === 'next')
                session.next();
            else if (action === 'previous')
                session.previous();
            else
                this.end(entry, session, 'button');
        }, true);
    }
    end(entry, session, reason) {
        if (this.mounted.get(entry.el) !== entry || entry.session !== session || session.ended)
            return;
        const what = inlineEndAction(reason, session.submitted);
        if (what === 'keep')
            return;
        session.end();
        if (what === 'hide') {
            // Hidden until the next page load; the placeholder is marked so it isn't mounted again.
            emptyInto(entry.el);
            entry.el.setAttribute(FORM_STATE_ATTR, 'closed');
            return;
        }
        const box = document.createElement('div');
        box.className = 'tappd-message tappd-message-inline';
        applyStyleMap(box, inlineShellStyle(session.config, session.pageIndex));
        const text = document.createElement('p');
        text.setAttribute('role', 'status');
        text.textContent = inlineThanksText(session.form, session.values);
        text.style.cssText = `margin:0;padding:${resolveIamScrollPaddingPx()}px;font:inherit;text-align:center;`;
        box.appendChild(text);
        emptyInto(entry.el, box);
    }
}
//# sourceMappingURL=inlineForms.js.map