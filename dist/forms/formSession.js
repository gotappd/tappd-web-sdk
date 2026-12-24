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
 * One signup form on screen: its pages, the email / phone submit steps, the prize game and
 * the error line. Shared by popup forms (SignupForms) and inline embeds (InlineForms); the
 * owner decides where the form is drawn and what happens when it ends.
 *
 * Form pages follow the in-app message format. A page whose form has an email field is the
 * email step, one with a phone field is the phone step, and the page after the last step is
 * the success page. {{ discount_code }} and {{ wheel_prize }} are filled in on the pages
 * after the email step.
 */
import { collectFormFields, fillPlaceholders, pageStep, readSubmission, } from './rules';
import { fillWheelSlices, spinWheel } from './wheel';
import { IamGameSession, findGameBlock } from '../iamGames';
/** Scratch / gift box: pause on the revealed prize before the next page. */
const GAME_REVEAL_PAUSE_MS = 1200;
const GAME_LOCKED_HINT = 'Enter your email to play';
/** Blocks of a page, including those nested in rows. */
function pageBlocksDeep(blocks) {
    const out = [];
    const walk = (list) => {
        var _a, _b;
        for (const b of Array.isArray(list) ? list : []) {
            if (!b)
                continue;
            out.push(b);
            const cells = (_b = (_a = b === null || b === void 0 ? void 0 : b.config) === null || _a === void 0 ? void 0 : _a.row) === null || _b === void 0 ? void 0 : _b.cells;
            if (Array.isArray(cells))
                for (const cell of cells)
                    walk(cell);
        }
    };
    walk(blocks);
    return out;
}
/**
 * Scratch reveal text may use {{ wheel_prize }} / {{ discount_code }}. Those are filled per
 * render, before the prize is known, so turn them into game tokens the session fills on reveal.
 */
function scratchPlaceholdersToGameTokens(config) {
    const walk = (v) => {
        var _a, _b;
        if (Array.isArray(v))
            return v.map(walk);
        if (v && typeof v === 'object') {
            const out = {};
            for (const k of Object.keys(v))
                out[k] = walk(v[k]);
            if (out.type === 'scratch' && typeof ((_b = (_a = out.config) === null || _a === void 0 ? void 0 : _a.scratch) === null || _b === void 0 ? void 0 : _b.revealText) === 'string') {
                const text = out.config.scratch.revealText
                    .replace(/\{\{\s*wheel_prize\s*\}\}/g, '[[game.prize]]')
                    .replace(/\{\{\s*discount_code\s*\}\}/g, '[[game.code]]');
                out.config = Object.assign(Object.assign({}, out.config), { scratch: Object.assign(Object.assign({}, out.config.scratch), { revealText: text }) });
            }
            return out;
        }
        return v;
    };
    return walk(config);
}
/** Counts a view or close for the form's report. */
export function sendFormEvents(host, formId, events, variantId) {
    fetch(`${host.apiUrl}/forms/${encodeURIComponent(formId)}/events`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-App-Id': host.appId },
        body: JSON.stringify({ events, variantId }),
        keepalive: true,
    }).catch(() => undefined);
}
export class FormSession {
    constructor(host, opts) {
        this.host = host;
        this.opts = opts;
        this.element = null;
        this.pageIndex = 0;
        this.values = {};
        this.submitted = false;
        this.busy = false;
        /** Set by the owner once the form is closed; late callbacks (fetch, timers) then do nothing. */
        this.ended = false;
        this.form = opts.form;
        this.config = opts.config;
        this.variantId = opts.variantId;
        this.slotId = opts.slotId;
        this.game = this.createGame();
    }
    end() {
        this.ended = true;
    }
    /** Next-page links only move past pages without a form step, so nobody skips the email step. */
    next() {
        if (this.ended)
            return;
        const step = pageStep(this.pages()[this.pageIndex]);
        if (step === 'email' || (step === 'phone' && !this.submitted))
            return;
        this.advance();
    }
    previous() {
        if (this.ended || this.pageIndex === 0 || this.submitted)
            return;
        this.pageIndex -= 1;
        this.render();
    }
    pages() {
        var _a;
        return Array.isArray((_a = this.config) === null || _a === void 0 ? void 0 : _a.pages) ? this.config.pages : [];
    }
    /** The element whose controls belong to the form (the overlay for popups). */
    scope() {
        const root = this.element;
        if (!root)
            return null;
        return root.closest('.tappd-message-overlay') || root;
    }
    /**
     * Scratch card or gift boxes: prizes are the form's wheel labels and the draw comes from the
     * email submit (no /play), so the game stays locked until handleSubmit unlocks it.
     */
    createGame() {
        var _a;
        const labels = (this.form.wheel || []).map((s) => { var _a; return String((_a = s === null || s === void 0 ? void 0 : s.label) !== null && _a !== void 0 ? _a : ''); });
        if (!labels.length)
            return undefined;
        const config = this.config || {};
        const location = findGameBlock(config);
        if (!location || location.type === 'wheel')
            return undefined;
        const pages = Array.isArray(config.pages) ? config.pages : [];
        const page = pages[location.pageIndex];
        const pageBlocks = ((_a = page === null || page === void 0 ? void 0 : page.blocks) === null || _a === void 0 ? void 0 : _a.length) ? page.blocks : config.blocks;
        // Skip the hint when the page's own copy already talks about the email.
        const mentionsEmail = pageBlocksDeep(pageBlocks).some((b) => {
            var _a, _b, _c, _d;
            const text = (b === null || b === void 0 ? void 0 : b.type) === 'text' ? (_b = (_a = b.config) === null || _a === void 0 ? void 0 : _a.text) === null || _b === void 0 ? void 0 : _b.content : (b === null || b === void 0 ? void 0 : b.type) === 'html' ? (_d = (_c = b.config) === null || _c === void 0 ? void 0 : _c.html) === null || _d === void 0 ? void 0 : _d.content : '';
            return typeof text === 'string' && /e-?mail/i.test(text);
        });
        return new IamGameSession({ pages: config.pages, blocks: config.blocks, game: { prizes: labels.map((label) => ({ label })) } }, {
            requestPlay: () => Promise.reject(new Error('Signup form games are played through the email submit')),
            locked: true,
            lockedHint: mentionsEmail ? '' : GAME_LOCKED_HINT,
            onRevealed: () => {
                setTimeout(() => {
                    if (!this.ended && this.pageIndex === location.pageIndex)
                        this.advance();
                }, GAME_REVEAL_PAUSE_MS);
            },
        });
    }
    render() {
        if (this.ended)
            return;
        const pseudoMessage = {
            _id: this.slotId,
            // Steps advance only through a successful submit, so hide the generic Previous/Next buttons.
            config: Object.assign(Object.assign({}, fillWheelSlices(fillPlaceholders(this.game ? scratchPlaceholdersToGameTokens(this.config) : this.config, this.values), (this.form.wheel || []).map((s) => s.label))), { showNavigationButtons: false }),
        };
        this.element = this.opts.draw(pseudoMessage, {
            currentPageIndex: this.pageIndex,
            game: this.game,
            onDismiss: () => this.opts.onEnd('dismissed'),
            onNavigatePage: (_id, pageIndex) => {
                this.pageIndex = pageIndex;
                this.render();
            },
            onButtonClick: (_id, link, _text, action) => {
                if ((action === null || action === void 0 ? void 0 : action.type) === 'close')
                    return this.opts.onEnd('button');
                // Inline embeds turn tappd.nextPage() / previousPage() links into these actions.
                if ((action === null || action === void 0 ? void 0 : action.type) === 'tappd_next')
                    return this.next();
                if ((action === null || action === void 0 ? void 0 : action.type) === 'tappd_previous')
                    return this.previous();
                const href = (action === null || action === void 0 ? void 0 : action.link) || link;
                // tappd.closeIAM() / nextPage() / previousPage() links are routed here by the SDK.
                if (!href || href === '#' || href.includes('tappd.'))
                    return;
                if ((action === null || action === void 0 ? void 0 : action.type) === 'link' || !action)
                    window.location.href = href;
            },
            onFormSubmit: (_id, data) => {
                this.handleSubmit(data);
            },
        }, this.element);
    }
    handleSubmit(data) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a, _b, _c, _d, _e, _f, _g;
            if (this.ended || this.busy)
                return;
            const page = this.pages()[this.pageIndex];
            const step = pageStep(page);
            if (!step)
                return this.advance();
            if (step === 'phone' && !this.stepToken)
                return this.advance();
            const fields = collectFormFields(page);
            const parsed = readSubmission(step, data, fields);
            this.busy = true;
            this.setError(null);
            try {
                const res = yield fetch(`${this.host.apiUrl}/forms/${encodeURIComponent(this.form.id)}/submit`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'X-App-Id': this.host.appId },
                    body: JSON.stringify(Object.assign(Object.assign({ step }, parsed), { stepToken: this.stepToken, variantId: this.variantId, anonymousId: this.host.getAnonymousId(), pageUrl: window.location.href })),
                });
                const body = yield res.json().catch(() => ({}));
                if (!res.ok || (body === null || body === void 0 ? void 0 : body.success) === false) {
                    this.setError((body === null || body === void 0 ? void 0 : body.message) || 'Something went wrong. Please try again.');
                    return;
                }
                const result = (body === null || body === void 0 ? void 0 : body.data) || {};
                if (step === 'email') {
                    this.submitted = true;
                    this.stepToken = result.stepToken;
                    this.values = {
                        discount_code: result.code || (result.pending ? this.form.pendingNotice || 'Check your inbox to confirm your email.' : null),
                        wheel_prize: result.wheelIndex != null ? ((_b = (_a = this.form.wheel) === null || _a === void 0 ? void 0 : _a[result.wheelIndex]) === null || _b === void 0 ? void 0 : _b.label) || null : null,
                    };
                    (_d = (_c = this.opts).onSubmitted) === null || _d === void 0 ? void 0 : _d.call(_c);
                    this.host.rememberEmail(parsed.email);
                    if (result.externalId)
                        this.host.identify(result.externalId, parsed.email).catch(() => undefined);
                    if (result.code)
                        this.applyShopifyDiscount(result.code);
                    if (result.wheelIndex != null && this.game) {
                        const prizeIndex = Number(result.wheelIndex);
                        this.game.unlock({
                            prizeIndex,
                            label: ((_f = (_e = this.form.wheel) === null || _e === void 0 ? void 0 : _e[prizeIndex]) === null || _f === void 0 ? void 0 : _f.label) || '',
                            code: result.code || null,
                            message: null,
                        });
                        // Game on this page: the customer scratches / picks a box, and onRevealed advances.
                        // Otherwise fall through and show it revealed on the page it sits on.
                        if (((_g = this.game.location) === null || _g === void 0 ? void 0 : _g.pageIndex) === this.pageIndex) {
                            this.setSubmitting(true);
                            return;
                        }
                    }
                    else if (result.wheelIndex != null) {
                        // Let the wheel land on the server's prize before showing the result page.
                        this.setSubmitting(true);
                        yield spinWheel(this.scope(), Number(result.wheelIndex), Math.random, { win: !!result.code });
                        if (this.ended)
                            return;
                    }
                }
                this.advance();
            }
            catch (err) {
                this.host.log('[Tappd SDK] Signup form submit failed', err);
                this.setError('Could not connect. Check your connection and try again.');
            }
            finally {
                if (!this.ended)
                    this.busy = false;
            }
        });
    }
    /** Next page, or end when the form has no more pages. */
    advance() {
        if (this.ended)
            return;
        if (this.pageIndex + 1 < this.pages().length) {
            this.pageIndex += 1;
            this.render();
        }
        else {
            this.opts.onEnd('completed');
        }
    }
    /** Greys out the form's controls while the wheel spins. */
    setSubmitting(on) {
        const scope = this.scope();
        if (!scope)
            return;
        scope.querySelectorAll('form button, form input').forEach((el) => {
            el.disabled = on;
        });
    }
    setError(message) {
        const scope = this.scope();
        if (!scope)
            return;
        scope.querySelectorAll('.tappd-form-error').forEach((el) => el.remove());
        if (!message)
            return;
        const form = scope.querySelector('.tappd-block-form');
        const note = document.createElement('div');
        note.className = 'tappd-form-error';
        note.setAttribute('role', 'alert');
        note.textContent = message;
        note.style.cssText = 'margin-top:8px;font-size:13px;line-height:1.4;color:#b42318;';
        (form || scope).appendChild(note);
    }
    /** On Shopify storefronts, visiting /discount/CODE stores the code for checkout. */
    applyShopifyDiscount(code) {
        var _a;
        if (!((_a = window.Shopify) === null || _a === void 0 ? void 0 : _a.shop))
            return;
        fetch(`/discount/${encodeURIComponent(code)}`, { credentials: 'same-origin', redirect: 'manual' }).catch(() => undefined);
    }
}
//# sourceMappingURL=formSession.js.map