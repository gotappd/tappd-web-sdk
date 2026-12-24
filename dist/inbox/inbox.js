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
 * Content card inbox (tappd.inbox): cards that journeys put in a customer's inbox, read through
 * the SDK API (/inbox on the api-sdk). Works for identified customers (external_id) and for
 * visitors who haven't identified (anonymousId). Nothing is fetched while tracking consent is
 * pending or refused.
 *
 *   tappd.inbox.list({ page, limit })   → { cards, hasMore, unreadCount }
 *   tappd.inbox.unreadCount()           → number
 *   tappd.inbox.markRead(id | ids)
 *   tappd.inbox.markClicked(id)         (the ready-made UI calls this when a card is tapped)
 *   tappd.inbox.dismiss(id)
 *   tappd.inbox.onChange(cb)            → unsubscribe; cb({ cards, unreadCount })
 *   tappd.inbox.showUI(options)         bell + panel, styled with the workspace look
 *   tappd.inbox.hideUI()
 */
import { liveCards, mergePage, normalizeCard, sortCards, withClicked, withoutCard, withRead, } from './model';
import { InboxUI } from './ui';
const MIN_POLL_SECONDS = 30;
export class TappdInbox {
    constructor(host) {
        this.state = { cards: [], unreadCount: 0 };
        this.page = 0;
        this.more = false;
        this.theme = null;
        this.listeners = new Set();
        this.ui = null;
        this.pollTimer = null;
        /** Bumped when the visitor changes, so answers for the previous one are dropped. */
        this.generation = 0;
        this.host = host;
    }
    /** Cards loaded so far and the unread count. */
    getState() {
        return { cards: this.state.cards.slice(), unreadCount: this.state.unreadCount };
    }
    hasMore() {
        return this.more;
    }
    getTheme() {
        return this.theme;
    }
    /** Listen for changes (load, read, click, dismiss, visitor change). Returns an unsubscribe. */
    onChange(cb) {
        if (typeof cb !== 'function')
            return () => { };
        this.listeners.add(cb);
        return () => {
            this.listeners.delete(cb);
        };
    }
    /** A page of cards, pinned first then newest. Page 1 replaces what's loaded. */
    list() {
        return __awaiter(this, arguments, void 0, function* (options = {}) {
            const page = Math.max(1, Math.floor(Number(options.page) || 1));
            const limit = Math.min(50, Math.max(1, Math.floor(Number(options.limit) || 20)));
            const gen = this.generation;
            const params = { page: String(page), limit: String(limit) };
            if (this.ui && !this.theme)
                params.theme = '1';
            const res = yield this.get('/inbox/cards', params);
            if (!res || gen !== this.generation)
                return { cards: [], hasMore: false, unreadCount: 0 };
            const data = res.data || {};
            const cards = sortCards((data.cards || []).map(normalizeCard).filter(Boolean));
            if (data.theme && typeof data.theme === 'object')
                this.theme = data.theme;
            this.page = page;
            this.more = data.hasMore === true;
            this.setState({
                cards: page === 1 ? cards : mergePage(this.state.cards, cards),
                unreadCount: Number(data.unreadCount) || 0,
            });
            return { cards, hasMore: this.more, unreadCount: this.state.unreadCount };
        });
    }
    /** Load the next page into the inbox state. */
    loadMore(limit) {
        return __awaiter(this, void 0, void 0, function* () {
            return this.list({ page: this.page + 1, limit });
        });
    }
    refresh() {
        return __awaiter(this, void 0, void 0, function* () {
            return this.list({ page: 1 });
        });
    }
    unreadCount() {
        return __awaiter(this, void 0, void 0, function* () {
            var _a;
            const gen = this.generation;
            const res = yield this.get('/inbox/unread-count', {});
            if (!res || gen !== this.generation)
                return 0;
            const count = Number((_a = res.data) === null || _a === void 0 ? void 0 : _a.count) || 0;
            if (count !== this.state.unreadCount)
                this.setState(Object.assign(Object.assign({}, this.state), { unreadCount: count }));
            return count;
        });
    }
    markRead(idOrIds) {
        return __awaiter(this, void 0, void 0, function* () {
            const ids = (Array.isArray(idOrIds) ? idOrIds : [idOrIds]).filter((id) => typeof id === 'string' && id).slice(0, 50);
            if (!ids.length)
                return;
            this.setState(withRead(this.state, ids));
            const res = yield this.post(ids.length === 1 ? `/inbox/cards/${encodeURIComponent(ids[0])}/read` : '/inbox/cards/read', ids.length === 1 ? {} : { ids });
            this.syncUnread(res);
        });
    }
    /** Record a tap on a card or its button (counts as read and clicked in your reports). */
    markClicked(id) {
        return __awaiter(this, void 0, void 0, function* () {
            if (!id)
                return;
            this.setState(withClicked(this.state, id));
            const res = yield this.post(`/inbox/cards/${encodeURIComponent(id)}/click`, {});
            this.syncUnread(res);
        });
    }
    /** Remove a card from the inbox for good. */
    dismiss(id) {
        return __awaiter(this, void 0, void 0, function* () {
            if (!id)
                return;
            this.setState(withoutCard(this.state, id));
            const res = yield this.post(`/inbox/cards/${encodeURIComponent(id)}/dismiss`, {});
            this.syncUnread(res);
        });
    }
    /** Show the ready-made inbox: a bell with an unread badge that opens a panel of cards. */
    showUI(options = {}) {
        if (typeof document === 'undefined')
            return;
        if (this.ui)
            this.ui.destroy();
        this.ui = new InboxUI(this, options);
        this.ui.mount();
        this.refresh().catch((err) => this.host.log('[Tappd SDK] Inbox load failed:', err));
        const seconds = Math.max(MIN_POLL_SECONDS, Number(options.pollSeconds) || 60);
        this.stopPolling();
        this.pollTimer = window.setInterval(() => {
            if (document.visibilityState === 'hidden')
                return;
            this.unreadCount().catch(() => { });
        }, seconds * 1000);
    }
    hideUI() {
        this.stopPolling();
        if (this.ui)
            this.ui.destroy();
        this.ui = null;
    }
    /** Called by the SDK when the visitor identifies, resets, or consent changes. */
    identityChanged() {
        this.generation += 1;
        this.page = 0;
        this.more = false;
        this.setState({ cards: [], unreadCount: 0 });
        if (this.ui)
            this.refresh().catch(() => { });
    }
    // ------------------------------------------------------------ internals
    stopPolling() {
        if (this.pollTimer !== null) {
            clearInterval(this.pollTimer);
            this.pollTimer = null;
        }
    }
    setState(next) {
        this.state = { cards: liveCards(next.cards), unreadCount: next.unreadCount };
        const snapshot = this.getState();
        this.listeners.forEach((cb) => {
            try {
                cb(snapshot);
            }
            catch (err) {
                this.host.log('[Tappd SDK] Inbox listener error:', err);
            }
        });
        if (this.ui)
            this.ui.render();
    }
    syncUnread(res) {
        var _a;
        const n = (_a = res === null || res === void 0 ? void 0 : res.data) === null || _a === void 0 ? void 0 : _a.unreadCount;
        if (typeof n === 'number' && n !== this.state.unreadCount)
            this.setState(Object.assign(Object.assign({}, this.state), { unreadCount: n }));
    }
    get(path, params) {
        return __awaiter(this, void 0, void 0, function* () {
            const identity = this.host.getIdentity();
            if (!identity)
                return null;
            const qs = new URLSearchParams(Object.assign(Object.assign({}, params), identity)).toString();
            const response = yield fetch(`${this.host.apiUrl}${path}?${qs}`, {
                method: 'GET',
                headers: { 'X-App-Id': this.host.appId },
            });
            if (!response.ok)
                throw new Error(`Inbox request failed: ${response.status}`);
            return response.json();
        });
    }
    post(path, body) {
        return __awaiter(this, void 0, void 0, function* () {
            const identity = this.host.getIdentity();
            if (!identity)
                return null;
            const gen = this.generation;
            try {
                const response = yield fetch(`${this.host.apiUrl}${path}`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'X-App-Id': this.host.appId },
                    body: JSON.stringify(Object.assign(Object.assign(Object.assign({}, body), identity), { appId: this.host.appId })),
                    // A click often navigates away straight after; keepalive lets the request finish.
                    keepalive: true,
                });
                if (!response.ok)
                    throw new Error(`Inbox request failed: ${response.status}`);
                return gen === this.generation ? response.json() : null;
            }
            catch (err) {
                // The change is already shown; reload so the inbox matches the server again.
                this.host.log('[Tappd SDK] Inbox update failed:', err);
                if (gen === this.generation)
                    this.refresh().catch(() => { });
                throw err;
            }
        });
    }
}
//# sourceMappingURL=inbox.js.map