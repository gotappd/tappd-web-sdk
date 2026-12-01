var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
export const GAME_BLOCK_TYPES = ['wheel', 'scratch', 'giftbox'];
export const DEFAULT_AUTO_ADVANCE_MS = 1500;
const TOKEN_RE = /\[\[\s*game\.(prize|code|message)\s*\]\]/g;
export function isGameBlockType(type) {
    return type === 'wheel' || type === 'scratch' || type === 'giftbox';
}
export function escapeHtml(value) {
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}
export function hasGameTokens(text) {
    if (typeof text !== 'string' || text.indexOf('[[') === -1)
        return false;
    TOKEN_RE.lastIndex = 0;
    const found = TOKEN_RE.test(text);
    TOKEN_RE.lastIndex = 0;
    return found;
}
/**
 * Fills [[game.prize]], [[game.code]] and [[game.message]]. Without a result every token
 * becomes an empty string; a null code or message does too. `escape` runs on each inserted
 * value (pass escapeHtml for HTML contexts); the surrounding text is left alone.
 */
export function replaceGameTokens(text, result, escape) {
    if (typeof text !== 'string' || text.indexOf('[[') === -1)
        return text;
    return text.replace(TOKEN_RE, (_m, key) => {
        let value = '';
        if (result) {
            if (key === 'prize')
                value = result.label || '';
            else if (key === 'code')
                value = result.code || '';
            else
                value = result.message || '';
        }
        return escape ? escape(value) : value;
    });
}
function blockHasTokens(block) {
    var _a, _b, _c;
    const c = (block === null || block === void 0 ? void 0 : block.config) || {};
    if (block.type === 'text')
        return hasGameTokens((_a = c.text) === null || _a === void 0 ? void 0 : _a.content);
    if (block.type === 'button')
        return hasGameTokens((_b = c.button) === null || _b === void 0 ? void 0 : _b.text);
    if (block.type === 'html')
        return hasGameTokens((_c = c.html) === null || _c === void 0 ? void 0 : _c.content);
    return false;
}
/** True when a text, button or html block contains game tokens (rows are not looked into). */
export function blockHasGameTokens(block) {
    return !!block && blockHasTokens(block);
}
/**
 * Copy of `block` with game tokens filled in text, button and html content. Text and button
 * values are inserted raw because their renderers escape (or use textContent); html values
 * are escaped here. Returns the block itself when it has no tokens.
 */
export function applyGameTokensToBlock(block, result) {
    if (!blockHasGameTokens(block))
        return block;
    const c = block.config;
    const config = Object.assign({}, c);
    if (block.type === 'text')
        config.text = Object.assign(Object.assign({}, c.text), { content: replaceGameTokens(c.text.content, result) });
    if (block.type === 'button')
        config.button = Object.assign(Object.assign({}, c.button), { text: replaceGameTokens(c.button.text, result) });
    if (block.type === 'html')
        config.html = Object.assign(Object.assign({}, c.html), { content: replaceGameTokens(c.html.content, result, escapeHtml) });
    return Object.assign(Object.assign({}, block), { config });
}
/** First game block of the message, looking through pages (or top-level blocks) and rows. */
export function findGameBlock(config) {
    var _a, _b;
    if (!config)
        return null;
    const search = (blocks) => {
        var _a, _b;
        const sorted = Array.isArray(blocks) ? [...blocks].sort((a, b) => { var _a, _b; return ((_a = a === null || a === void 0 ? void 0 : a.order) !== null && _a !== void 0 ? _a : 0) - ((_b = b === null || b === void 0 ? void 0 : b.order) !== null && _b !== void 0 ? _b : 0); }) : [];
        for (const b of sorted) {
            if (!b)
                continue;
            if (isGameBlockType(b.type))
                return b;
            if (b.type === 'row' && Array.isArray((_b = (_a = b.config) === null || _a === void 0 ? void 0 : _a.row) === null || _b === void 0 ? void 0 : _b.cells)) {
                for (const cell of b.config.row.cells) {
                    const hit = search(cell);
                    if (hit)
                        return hit;
                }
            }
        }
        return null;
    };
    const pages = Array.isArray(config.pages) && config.pages.length ? config.pages : null;
    if (pages) {
        for (let i = 0; i < pages.length; i++) {
            // Same fallback as the renderer: an empty page shows the top-level blocks.
            const blocks = ((_b = (_a = pages[i]) === null || _a === void 0 ? void 0 : _a.blocks) === null || _b === void 0 ? void 0 : _b.length) ? pages[i].blocks : config.blocks;
            const hit = search(blocks);
            if (hit)
                return { blockId: String(hit.id), type: hit.type, pageIndex: i };
        }
        return null;
    }
    const hit = search(config.blocks);
    return hit ? { blockId: String(hit.id), type: hit.type, pageIndex: 0 } : null;
}
/**
 * Page to move to after the reveal: revealPageIndex when valid, else the next page if there
 * is one. Null means stay (also when the target is the current page).
 */
export function resolveRevealPageIndex(game, currentPageIndex, pageCount) {
    if (pageCount <= 1)
        return null;
    const wanted = game === null || game === void 0 ? void 0 : game.revealPageIndex;
    let target = null;
    if (typeof wanted === 'number' && Number.isInteger(wanted) && wanted >= 0 && wanted < pageCount)
        target = wanted;
    else if (currentPageIndex + 1 < pageCount)
        target = currentPageIndex + 1;
    return target === null || target === currentPageIndex ? null : target;
}
/**
 * Share (0..1) of sampled pixels whose alpha is below `alphaCutoff`, from canvas RGBA data.
 * Looks at every `step`-th pixel so a full card costs a few thousand reads.
 */
export function scratchedShare(data, step = 16, alphaCutoff = 128) {
    const pixels = Math.floor(data.length / 4);
    if (!pixels)
        return 0;
    const s = Math.max(1, Math.floor(step));
    let seen = 0;
    let clear = 0;
    for (let p = 0; p < pixels; p += s) {
        seen++;
        if (data[p * 4 + 3] < alphaCutoff)
            clear++;
    }
    return seen ? clear / seen : 0;
}
/** Clamps the scratch threshold to 0.2..0.9 (default 0.5). */
export function scratchThreshold(value) {
    const n = Number(value);
    if (!isFinite(n) || value === null || value === undefined || value === '')
        return 0.5;
    return Math.max(0.2, Math.min(0.9, n));
}
/** Normalises a /play response (or `config.game.result`). Throws when it isn't usable. */
export function parseGameResult(raw, prizeCount) {
    const idx = Number(raw === null || raw === void 0 ? void 0 : raw.prizeIndex);
    if (!raw || !Number.isInteger(idx) || idx < 0 || (prizeCount !== undefined && prizeCount > 0 && idx >= prizeCount)) {
        throw new Error('Invalid game result');
    }
    return {
        prizeIndex: idx,
        label: typeof raw.label === 'string' ? raw.label : '',
        code: typeof raw.code === 'string' && raw.code ? raw.code : null,
        message: typeof raw.message === 'string' && raw.message ? raw.message : null,
        alreadyPlayed: raw.alreadyPlayed === true,
    };
}
export function prefersReducedMotion() {
    var _a;
    try {
        return typeof window !== 'undefined' && ((_a = window.matchMedia) === null || _a === void 0 ? void 0 : _a.call(window, '(prefers-reduced-motion: reduce)').matches) === true;
    }
    catch (_b) {
        return false;
    }
}
/** navigator.clipboard with a textarea + execCommand fallback. */
export function copyToClipboard(text) {
    return __awaiter(this, void 0, void 0, function* () {
        if (!text)
            return false;
        try {
            if (typeof navigator !== 'undefined' && navigator.clipboard && window.isSecureContext !== false) {
                yield navigator.clipboard.writeText(text);
                return true;
            }
        }
        catch (_a) {
            // fall through to the textarea path
        }
        try {
            const ta = document.createElement('textarea');
            ta.value = text;
            ta.setAttribute('readonly', '');
            ta.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;pointer-events:none;';
            document.body.appendChild(ta);
            ta.select();
            ta.setSelectionRange(0, text.length);
            const ok = document.execCommand('copy');
            ta.remove();
            return ok;
        }
        catch (_b) {
            return false;
        }
    });
}
/**
 * Per-message game state. Survives page navigation (the SDK keeps one per message id);
 * renderers read `result` / `revealed` on every render.
 */
export class IamGameSession {
    constructor(config, deps) {
        this.deps = deps;
        /** Giftbox: which box was opened, so it stays open after navigation. */
        this.chosenBox = null;
        this.pending = null;
        this.handle = null;
        this.tokenBlocks = [];
        this.advanceTimer = null;
        this.played = false;
        this.game = config.game || { prizes: [] };
        this.location = findGameBlock(config);
        let initial = null;
        if (this.game.result) {
            try {
                const r = parseGameResult(this.game.result);
                initial = { prizeIndex: r.prizeIndex, label: r.label, code: r.code, message: r.message };
            }
            catch (_a) {
                initial = null;
            }
        }
        this.result = initial;
        this.revealed = !!initial;
        this.locked = deps.locked === true && !initial;
        this.lockedHint = deps.lockedHint || '';
    }
    /**
     * Signup forms: the prize arrived with the form submit. The game on the current page
     * becomes playable and reveals this result; pages rendered later show it revealed.
     */
    unlock(result) {
        var _a, _b;
        this.result = result;
        this.played = true;
        this.locked = false;
        try {
            (_b = (_a = this.handle) === null || _a === void 0 ? void 0 : _a.unlock) === null || _b === void 0 ? void 0 : _b.call(_a);
        }
        catch (_c) {
            // the next render shows it revealed anyway
        }
    }
    get prizeLabels() {
        return (Array.isArray(this.game.prizes) ? this.game.prizes : []).map((p) => { var _a; return String((_a = p === null || p === void 0 ? void 0 : p.label) !== null && _a !== void 0 ? _a : ''); });
    }
    /**
     * Whether the drawn prize counts as a win (confetti): the prize's `win` flag, or, when
     * unset, whether the result carries a code.
     */
    isWin(result = this.result) {
        if (!result)
            return false;
        const prize = Array.isArray(this.game.prizes) ? this.game.prizes[result.prizeIndex] : undefined;
        if (prize && typeof prize.win === 'boolean')
            return prize.win;
        return !!result.code;
    }
    /** Only the first game block of the message is wired. */
    isGameBlock(blockId) {
        return !!this.location && this.location.blockId === String(blockId);
    }
    get busy() {
        return !!this.pending;
    }
    /** Result to fill tokens with: null until the prize has been revealed. */
    get tokenResult() {
        return this.revealed ? this.result : null;
    }
    /**
     * Called before each render of the message. A result that exists by now is shown as
     * revealed (e.g. the customer navigated away mid-animation).
     */
    beginRender() {
        this.tokenBlocks = [];
        this.handle = null;
        if (this.result)
            this.revealed = true;
    }
    setHandle(handle) {
        if (!this.handle)
            this.handle = handle;
    }
    registerTokenBlock(el, render) {
        this.tokenBlocks.push({ el, render });
    }
    /** Asks the server for the prize once; double taps share the same request. */
    ensureResult() {
        if (this.result)
            return Promise.resolve(this.result);
        if (this.locked)
            return Promise.reject(new Error('Game is locked'));
        if (this.pending)
            return this.pending;
        this.pending = Promise.resolve()
            .then(() => this.deps.requestPlay())
            .then((data) => {
            var _a, _b;
            const r = parseGameResult(data, this.prizeLabels.length);
            this.result = { prizeIndex: r.prizeIndex, label: r.label, code: r.code, message: r.message };
            this.pending = null;
            if (!this.played) {
                this.played = true;
                try {
                    (_b = (_a = this.deps).onPlayed) === null || _b === void 0 ? void 0 : _b.call(_a, this.result, !!r.alreadyPlayed);
                }
                catch (_c) {
                    // tracking must not break the game
                }
            }
            return this.result;
        })
            .catch((err) => {
            this.pending = null;
            throw err;
        });
        return this.pending;
    }
    /** The prize is now visible: fill tokens on the page and schedule the reveal page. */
    completeReveal() {
        var _a, _b;
        if (this.revealed)
            return;
        this.revealed = true;
        const entries = this.tokenBlocks;
        this.tokenBlocks = [];
        for (const entry of entries) {
            if (!entry.el.isConnected)
                continue;
            try {
                const next = entry.render();
                entry.el.replaceWith(next);
            }
            catch (_c) {
                // leave the old element
            }
        }
        this.scheduleAdvance();
        try {
            (_b = (_a = this.deps).onRevealed) === null || _b === void 0 ? void 0 : _b.call(_a);
        }
        catch (_d) {
            // ignore
        }
    }
    scheduleAdvance() {
        var _a, _b, _c, _d, _e, _f;
        const page = (_b = (_a = this.deps).getPageIndex) === null || _b === void 0 ? void 0 : _b.call(_a);
        const count = (_e = (_d = (_c = this.deps).pageCount) === null || _d === void 0 ? void 0 : _d.call(_c)) !== null && _e !== void 0 ? _e : 0;
        if (page === null || page === undefined)
            return;
        const target = resolveRevealPageIndex(this.game, page, count);
        if (target === null)
            return;
        const delay = Math.max(0, Number((_f = this.game.autoAdvanceMs) !== null && _f !== void 0 ? _f : DEFAULT_AUTO_ADVANCE_MS) || 0);
        this.cancelAdvance();
        this.advanceTimer = setTimeout(() => {
            var _a, _b, _c, _d;
            this.advanceTimer = null;
            // Only if the customer is still looking at the game page.
            if (((_b = (_a = this.deps).getPageIndex) === null || _b === void 0 ? void 0 : _b.call(_a)) === page)
                (_d = (_c = this.deps).navigate) === null || _d === void 0 ? void 0 : _d.call(_c, target);
        }, delay);
    }
    cancelAdvance() {
        if (this.advanceTimer)
            clearTimeout(this.advanceTimer);
        this.advanceTimer = null;
    }
    /** `play_game` button: starts the game block on the current page, if any. */
    play() {
        var _a;
        if (this.locked || (this.result && this.revealed))
            return;
        (_a = this.handle) === null || _a === void 0 ? void 0 : _a.play();
    }
    /** `copy_code` button. False when there is no code yet. */
    copyCode() {
        var _a;
        const code = this.revealed ? (_a = this.result) === null || _a === void 0 ? void 0 : _a.code : null;
        return code ? copyToClipboard(code) : Promise.resolve(false);
    }
}
//# sourceMappingURL=iamGames.js.map