/**
 * Tappd Web SDK
 * Customer Data Platform SDK for web applications
 */
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __rest = (this && this.__rest) || function (s, e) {
    var t = {};
    for (var p in s) if (Object.prototype.hasOwnProperty.call(s, p) && e.indexOf(p) < 0)
        t[p] = s[p];
    if (s != null && typeof Object.getOwnPropertySymbols === "function")
        for (var i = 0, p = Object.getOwnPropertySymbols(s); i < p.length; i++) {
            if (e.indexOf(p[i]) < 0 && Object.prototype.propertyIsEnumerable.call(s, p[i]))
                t[p[i]] = s[p[i]];
        }
    return t;
};
import { renderMessage } from './renderers/messageRenderer';
import { bannerStyleOf, ensureBannerStyles, renderStyledBanner } from './bannerStyles';
import { IamGameSession } from './iamGames';
import { getStyles } from './renderers/styles';
import { CUSTOMER_SYSTEM_ATTRIBUTE_KEYS, CUSTOMER_SYSTEM_ATTRIBUTE_KEY_LIST, } from './customerSystemAttributeKeys';
import { recordLocalTouch, getTouchesForConversion, flushAttributionSync, syncIdentifyMerge, } from './attributionStore';
import { sortInAppMessagesByPriority } from './iamDisplayPriority';
import { emptyPacingState, normalizePacingMode, parsePacingState, pickPacedMessage, recordPacedMessage, touchPacing, } from './iamPacing';
import { SignupForms } from './forms/signupForms';
import { InlineForms } from './forms/inlineForms';
import { FloatingPopups } from './popups/floatingPopups';
import { readPreviewToken, isInlineEligible, withView } from './popups/rules';
import { PopupBrowserState, hintsOf } from './popups/browserState';
import { storageGet, storageSet } from './forms/storage';
import { TappdInbox } from './inbox/inbox';
// Global reference to SDK instance for href="tappd.closeIAM()" support
let globalSDKInstance = null;
export class TappdSDK {
    constructor(config) {
        var _a, _b, _c;
        this.cartOverride = null;
        this.currentUserId = null;
        this.session = null;
        this.pageTracker = null;
        this.displayedMessages = new Set();
        this.shownMessages = new Set(); // Track messages shown in any previous session
        /** One-at-a-time IAM queue lock — id of the message currently on screen. */
        this.activeMessageId = null;
        this.messagePageIndices = new Map(); // Track current page index per message
        this.messageContainers = new Map(); // Track message containers for navigation
        /** Game result / reveal state per message id; pages re-render from config, this survives them. */
        this.iamGameSessions = new Map();
        this.messagePollingTimer = null;
        this.activityTimer = null;
        this.lastActivityTime = Date.now();
        this.isUserActive = true;
        this.messageCache = new Map();
        this.cacheKey = '_tappd_message_cache';
        this.lastFetchTime = 0;
        // No hardcoded cache expiry - each message has its own expiresAt from journey configuration
        this.eventListeners = new Map();
        this.recentEvents = new Map(); // eventName -> timestamp (for event triggers)
        this.eventTriggeredMessages = new Map(); // eventName -> Set of messageIds waiting for this event
        this.pushSubscription = null;
        this.serviceWorkerRegistration = null;
        this.promptElement = null;
        this.webPushConfigPromise = null;
        this.renderedBanners = new Map();
        this.signupForms = null;
        this.floatingPopups = null;
        this.popupState = null;
        this.consentState = 'pending';
        /** True while the SDK may track (consent allows it and start() has run). */
        this.running = false;
        /** Listeners/timers are installed once; a later re-grant only resumes. */
        this.listenersInstalled = false;
        /** identify/track calls made while consent is pending; replayed on grant. */
        this.pendingCalls = [];
        /** Content card inbox (src/inbox), created on first use of `inbox`. */
        this.inboxClient = null;
        /**
         * Banner API
         */
        this.banners = {
            /**
             * Manually track banner display
             * @param bannerId - Banner ID
             * @param variantId - Variant ID
             * @param selector - Placement selector
             * @returns Promise<string> - Display ID for use with click/dismiss
             */
            display: (bannerId, variantId, selector) => __awaiter(this, void 0, void 0, function* () {
                return yield this.trackBannerDisplay(bannerId, variantId, selector);
            }),
            /**
             * Manually track banner click
             */
            click: (bannerId, displayId) => __awaiter(this, void 0, void 0, function* () {
                yield this.trackBannerClick(bannerId, displayId);
            }),
            /**
             * Manually track banner dismiss
             */
            dismiss: (bannerId, displayId) => __awaiter(this, void 0, void 0, function* () {
                yield this.trackBannerDismiss(bannerId, displayId);
            }),
        };
        // Store global reference for href="tappd.closeIAM()" support
        globalSDKInstance = this;
        this.appId = config.appId;
        this.apiUrl = config.apiUrl || 'https://sdk.tappd.io/api/v1/sdk';
        this.autoTrack = config.autoTrack !== false;
        this.sessionTimeout = config.sessionTimeout || 30;
        this.enableAutoCapture = config.enableAutoCapture || false;
        this.debug = config.debug || false;
        this.enableInAppMessages = config.enableInAppMessages !== false;
        this.autoDisplayMessages = config.autoDisplayMessages !== false;
        this.messagePollingInterval = (_a = config.messagePollingInterval) !== null && _a !== void 0 ? _a : 60; // Default: 60s — frequent enough for test IAM
        this.minMessagePollingIntervalSeconds = Math.max(5, (_b = config.minMessagePollingIntervalSeconds) !== null && _b !== void 0 ? _b : 15);
        this.messageFetchDedupeMs =
            config.messageFetchDedupeMs !== undefined ? Math.max(0, config.messageFetchDedupeMs) : 2000;
        this.inactivityThreshold = (config.inactivityThreshold || 300) * 1000; // Convert to milliseconds, default: 5 minutes
        this.messageContainerId = config.messageContainerId;
        // Shopify storefronts can't serve /sw.js; the Tappd app proxy serves /apps/tappd/sw.js.
        const isShopifyStorefront = typeof window !== 'undefined' && !!((_c = window.Shopify) === null || _c === void 0 ? void 0 : _c.shop);
        this.serviceWorkerPath =
            config.serviceWorkerPath || (isShopifyStorefront ? '/apps/tappd/sw.js' : '/sw.js');
        this.serviceWorkerScope = config.serviceWorkerScope;
        this.autoPromptPush = config.autoPromptPush !== false;
        this.enableSignupForms = config.enableSignupForms !== false;
        this.inlineForms = new InlineForms({
            appId: this.appId,
            apiUrl: this.apiUrl,
            getAnonymousId: () => this.anonymousId,
            identify: (externalId, email) => this.identify({ external_id: externalId, email }),
            rememberEmail: (email) => {
                try {
                    localStorage.setItem('_tappd_email', email);
                }
                catch (_a) {
                    /* private mode */
                }
            },
            ensureStyles: () => this.injectStyles(),
            log: (...args) => this.log(...args),
        }, { autoMount: config.autoMountForms !== false });
        this.forms = {
            mount: (target, formId) => this.inlineForms.mount(target, formId),
            unmount: (target) => this.inlineForms.unmount(target),
            scan: (root) => this.inlineForms.scan(root),
        };
        this.enableFloatingPopups = config.enableFloatingPopups !== false;
        this.requireConsent = config.requireConsent === true;
        this.consentState = this.readStoredConsent();
        // Assigned in start(); empty until the visitor may be tracked
        this.anonymousId = '';
        if (!this.appId) {
            throw new Error('App ID is required');
        }
        if (this.consentAllowsTracking()) {
            this.start();
        }
        else {
            this.log('[Tappd SDK] Waiting for consent (' + this.consentState + ') — nothing is tracked');
        }
        this.log('[Tappd SDK] Initialized with App ID:', this.appId.substring(0, 15) + '...');
        // ?tappd_preview=<token> from the banner editor: show that banner now. Works before consent
        // too, since a preview stores nothing and tracks nothing.
        if (typeof window !== 'undefined' && this.enableFloatingPopups) {
            const token = readPreviewToken(window.location.search);
            if (token) {
                const run = () => this.getFloatingPopups().preview(token);
                if (document.readyState === 'loading')
                    document.addEventListener('DOMContentLoaded', run, { once: true });
                else
                    run();
            }
        }
        // Expose closeIAM, nextPage, previousPage globally for href support
        if (typeof window !== 'undefined') {
            window.tappd = {
                closeIAM: (messageId) => {
                    if (globalSDKInstance) {
                        return globalSDKInstance.closeIAM(messageId);
                    }
                },
                nextPage: (messageId) => {
                    if (globalSDKInstance) {
                        return globalSDKInstance.nextPage(messageId);
                    }
                },
                previousPage: (messageId) => {
                    if (globalSDKInstance) {
                        return globalSDKInstance.previousPage(messageId);
                    }
                },
                forms: {
                    mount: (target, formId) => globalSDKInstance ? globalSDKInstance.forms.mount(target, formId) : Promise.resolve(false),
                    unmount: (target) => globalSDKInstance === null || globalSDKInstance === void 0 ? void 0 : globalSDKInstance.forms.unmount(target),
                    scan: (root) => globalSDKInstance === null || globalSDKInstance === void 0 ? void 0 : globalSDKInstance.forms.scan(root),
                },
            };
        }
    }
    /**
     * Begin tracking: create IDs, start the session and install listeners. Runs at
     * construction when consent allows it, otherwise on setConsent(true).
     */
    start() {
        var _a;
        if (this.running)
            return;
        this.running = true;
        // Initialize anonymous ID (persists across sessions)
        this.anonymousId = this.getOrCreateAnonymousId();
        this.startNewSession();
        this.touchPacingSession();
        if (this.listenersInstalled) {
            // Consent was revoked and granted again: listeners are still installed, so resume.
            if (this.autoTrack)
                this.trackPageView();
            (_a = this.floatingPopups) === null || _a === void 0 ? void 0 : _a.start();
            if (typeof window !== 'undefined')
                this.inlineForms.start();
            if (this.enableInAppMessages && this.autoDisplayMessages) {
                this.isUserActive = true;
                this.lastActivityTime = Date.now();
                this.displayPendingMessages(true).catch(() => { });
                this.startMessagePolling();
            }
            return;
        }
        this.listenersInstalled = true;
        if (this.autoTrack) {
            this.setupAutoTracking();
        }
        if (this.enableAutoCapture) {
            this.setupAutoCapture();
        }
        // Initialize in-app messages if enabled
        if (this.enableInAppMessages) {
            this.initializeInAppMessages();
        }
        if (this.enableSignupForms && typeof window !== 'undefined') {
            this.initializeSignupForms();
        }
        if (this.enableFloatingPopups && typeof window !== 'undefined') {
            this.initializeFloatingPopups();
        }
        // Inline forms are page content, so they start as soon as the DOM is ready.
        if (typeof window !== 'undefined') {
            this.inlineForms.start();
        }
        // Attribution: flush offline queue when back online / on init
        this.setupAttributionSync();
        // Web push: keep an existing subscription linked, or schedule the opt-in prompt
        if (typeof window !== 'undefined') {
            const startPush = () => {
                if (!this.running)
                    return;
                this.initializeWebPush().catch((err) => this.log('[Tappd SDK] Web push init error:', err));
            };
            if (document.readyState === 'complete')
                startPush();
            else
                window.addEventListener('load', startPush, { once: true });
        }
    }
    readStoredConsent() {
        try {
            const v = localStorage.getItem(TappdSDK.CONSENT_KEY);
            return v === 'granted' || v === 'denied' ? v : 'pending';
        }
        catch (_a) {
            return 'pending';
        }
    }
    /** A stored refusal always wins; otherwise opt-in mode needs an explicit grant. */
    consentAllowsTracking() {
        if (this.consentState === 'denied')
            return false;
        return !this.requireConsent || this.consentState === 'granted';
    }
    /**
     * While the SDK isn't running: hold the call for replay if consent is still pending,
     * drop it if consent was refused. Returns true when the caller should stop.
     */
    deferUntilConsent(call) {
        if (this.running)
            return false;
        if (this.consentState === 'pending' && this.pendingCalls.length < TappdSDK.MAX_PENDING_CALLS) {
            this.pendingCalls.push(call);
        }
        return true;
    }
    /**
     * Record the visitor's tracking consent (persisted in localStorage).
     * - true: start tracking now and send identify/track calls held while waiting.
     * - false: stop tracking, drop held calls and delete Tappd identifiers and caches
     *   from this browser. An existing push subscription is left alone; call
     *   unsubscribeFromPush() as well if the visitor withdrew consent for push.
     */
    setConsent(granted) {
        var _a, _b;
        this.consentState = granted ? 'granted' : 'denied';
        try {
            localStorage.setItem(TappdSDK.CONSENT_KEY, this.consentState);
        }
        catch (_c) {
            /* storage unavailable: the choice lasts for this page only */
        }
        if (granted) {
            this.start();
            const calls = this.pendingCalls;
            this.pendingCalls = [];
            calls.forEach((call) => {
                try {
                    call();
                }
                catch (err) {
                    this.log('[Tappd SDK] Replayed call failed:', err);
                }
            });
            this.log('[Tappd SDK] Consent granted');
            (_a = this.inboxClient) === null || _a === void 0 ? void 0 : _a.identityChanged();
            return;
        }
        this.pendingCalls = [];
        this.stopTracking();
        (_b = this.inboxClient) === null || _b === void 0 ? void 0 : _b.identityChanged();
        this.log('[Tappd SDK] Consent denied — tracking stopped and local data cleared');
    }
    /** Current consent choice ('pending' when none was made). */
    getConsent() {
        return this.consentState;
    }
    /** True when the SDK is allowed to track this visitor right now. */
    hasConsent() {
        return this.consentAllowsTracking();
    }
    stopTracking() {
        var _a;
        this.running = false;
        (_a = this.floatingPopups) === null || _a === void 0 ? void 0 : _a.stop();
        this.inlineForms.stop();
        this.stopMessagePolling();
        this.hidePermissionPrompt();
        this.session = null;
        this.pageTracker = null;
        this.currentUserId = null;
        this.anonymousId = '';
        this.messageCache.clear();
        this.recentEvents.clear();
        this.eventTriggeredMessages.clear();
        this.clearStoredData();
    }
    /** Remove every Tappd key except the consent choice and push bookkeeping. */
    clearStoredData() {
        const keep = new Set([
            TappdSDK.CONSENT_KEY,
            TappdSDK.PUSH_ENDPOINT_KEY,
            TappdSDK.PUSH_OPTED_OUT_KEY,
            TappdSDK.PUSH_PROMPT_DISMISSED_KEY,
        ]);
        const clear = (store) => {
            if (!store)
                return;
            const keys = [];
            for (let i = 0; i < store.length; i++) {
                const key = store.key(i);
                if (key && key.startsWith('_tappd_') && !keep.has(key))
                    keys.push(key);
            }
            keys.forEach((key) => store.removeItem(key));
        };
        try {
            clear(typeof localStorage !== 'undefined' ? localStorage : undefined);
            clear(typeof sessionStorage !== 'undefined' ? sessionStorage : undefined);
        }
        catch (_a) {
            /* storage unavailable */
        }
    }
    /**
     * Get or create anonymous ID (stored in localStorage)
     */
    getOrCreateAnonymousId() {
        const key = '_tappd_anonymous_id';
        let anonymousId = localStorage.getItem(key);
        if (!anonymousId) {
            anonymousId = 'anon_' + Math.random().toString(36).substring(2, 15) + Date.now().toString(36);
            localStorage.setItem(key, anonymousId);
        }
        return anonymousId;
    }
    /**
     * Start a new session (client-side) and persist to server/ClickHouse.
     * Does not require identify — anonymousId is enough for Session Analytics totals.
     */
    startNewSession() {
        const sessionId = 'sess_' + Math.random().toString(36).substring(2, 15) + Date.now().toString(36);
        this.session = {
            sessionId,
            startedAt: Date.now(),
            lastActivityAt: Date.now()
        };
        this.log('[Tappd SDK] New session started:', sessionId.substring(0, 15));
        this.persistSessionStart().catch((err) => {
            this.log('[Tappd SDK] session/start failed:', err);
        });
    }
    persistSessionStart() {
        return __awaiter(this, void 0, void 0, function* () {
            if (!this.session)
                return;
            const externalId = this.getExternalId();
            yield this.post('/session/start', Object.assign({ sessionId: this.session.sessionId, anonymousId: this.anonymousId, userId: this.currentUserId || undefined, external_id: externalId || undefined, startedAt: this.session.startedAt, referrer: typeof document !== 'undefined' ? document.referrer : undefined }, this.getDeviceInfo()));
        });
    }
    persistSessionHeartbeat() {
        return __awaiter(this, void 0, void 0, function* () {
            if (!this.session)
                return;
            const externalId = this.getExternalId();
            yield this.post('/session/heartbeat', {
                sessionId: this.session.sessionId,
                anonymousId: this.anonymousId,
                userId: this.currentUserId || undefined,
                external_id: externalId || undefined,
            });
        });
    }
    /**
     * Check if session has expired and start a new one if needed
     */
    checkAndRefreshSession() {
        if (!this.session) {
            this.startNewSession();
            return;
        }
        const elapsed = Date.now() - this.session.lastActivityAt;
        const timeoutMs = this.sessionTimeout * 60 * 1000;
        if (elapsed > timeoutMs) {
            this.log('[Tappd SDK] Session expired, starting new session');
            this.startNewSession();
        }
    }
    /**
     * Update session activity
     */
    updateSessionActivity() {
        if (this.session) {
            this.session.lastActivityAt = Date.now();
        }
        this.touchPacingSession();
    }
    /** In-app pacing state. Read from storage every time: other tabs share the session. */
    readPacing() {
        return parsePacingState(storageGet(window.localStorage, TappdSDK.PACING_KEY));
    }
    writePacing(state) {
        storageSet(window.localStorage, TappdSDK.PACING_KEY, JSON.stringify(state));
    }
    /** Activity for in-app pacing: keeps its session going across page loads, or starts a new one. */
    touchPacingSession() {
        if (!this.running || !this.enableInAppMessages)
            return;
        this.writePacing(touchPacing(this.readPacing(), Date.now(), this.sessionTimeout * 60 * 1000));
    }
    /** The API sends the workspace's setting with the messages. Older APIs don't: keep what we have. */
    applyPacingMode(raw) {
        if (raw == null)
            return;
        const state = this.readPacing();
        const mode = normalizePacingMode(raw);
        if (state.mode !== mode)
            this.writePacing(Object.assign(Object.assign({}, state), { mode }));
    }
    /**
     * Setup auto tracking
     */
    setupAutoTracking() {
        // Track initial page view
        this.trackPageView();
        // Track page views on navigation (SPA support)
        this.trackPageViewOnNavigation();
        // Handle visibility changes
        document.addEventListener('visibilitychange', () => {
            this.handleVisibilityChange();
        });
        // Send final data on unload
        window.addEventListener('beforeunload', () => {
            this.handleUnload();
        });
    }
    /**
     * Handle visibility changes (page hidden/shown)
     */
    handleVisibilityChange() {
        var _a;
        if (document.hidden) {
            // Page went to background - session is paused
            this.log('[Tappd SDK] Page hidden - session paused');
            // Can optionally send a "session paused" event here
        }
        else {
            // Page came to foreground — refresh session lifecycle / lastSeen
            const previousSessionId = (_a = this.session) === null || _a === void 0 ? void 0 : _a.sessionId;
            this.checkAndRefreshSession();
            this.updateSessionActivity();
            if (this.session && this.session.sessionId === previousSessionId) {
                this.persistSessionHeartbeat().catch((err) => {
                    this.log('[Tappd SDK] session/heartbeat failed:', err);
                });
            }
            // Track page view on visibility
            this.trackPageView();
        }
    }
    /**
     * Handle page unload (send final data)
     */
    handleUnload() {
        var _a, _b;
        // Send final page view data using sendBeacon (reliable even on close)
        if (this.running && this.pageTracker) {
            const duration = Math.floor((Date.now() - this.pageTracker.startTime) / 1000);
            const eventData = {
                appId: this.appId,
                eventName: 'page_unload',
                properties: {},
                sessionId: (_a = this.session) === null || _a === void 0 ? void 0 : _a.sessionId,
                sessionStartTime: (_b = this.session) === null || _b === void 0 ? void 0 : _b.startedAt,
                sessionDuration: this.session ? Math.floor((Date.now() - this.session.startedAt) / 1000) : 0,
                userId: this.currentUserId || this.anonymousId,
                pageUrl: this.pageTracker.url,
                pageTitle: this.pageTracker.title,
                duration
            };
            // Use sendBeacon for reliability (works even if tab closes)
            navigator.sendBeacon(`${this.apiUrl}/track`, JSON.stringify(eventData));
            this.log('[Tappd SDK] Final data sent on unload');
        }
    }
    /**
     * Track page view on navigation (SPA support)
     */
    trackPageViewOnNavigation() {
        // Track pushState/replaceState
        const originalPushState = history.pushState;
        const originalReplaceState = history.replaceState;
        history.pushState = (...args) => {
            originalPushState.apply(history, args);
            this.trackPageView();
        };
        history.replaceState = (...args) => {
            originalReplaceState.apply(history, args);
            this.trackPageView();
        };
        // Track popstate
        window.addEventListener('popstate', () => {
            this.trackPageView();
        });
    }
    /**
     * Setup auto capture (clicks, form submits, etc.)
     */
    setupAutoCapture() {
        // Track link clicks
        document.addEventListener('click', (e) => {
            var _a;
            const target = e.target;
            const link = target.closest('a');
            if (link) {
                this.track('link_click', {
                    url: link.href,
                    text: (_a = link.textContent) === null || _a === void 0 ? void 0 : _a.trim()
                });
            }
        });
        // Track form submissions
        document.addEventListener('submit', (e) => {
            const form = e.target;
            this.track('form_submit', {
                formId: form.id,
                formAction: form.action,
                formMethod: form.method
            });
        });
    }
    /**
     * Extract UTM parameters from URL
     */
    extractUTMParams(url) {
        try {
            const urlObj = new URL(url);
            const utm = {};
            ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'].forEach(param => {
                const value = urlObj.searchParams.get(param);
                if (value) {
                    utm[param.replace('utm_', '')] = value;
                }
            });
            return Object.keys(utm).length > 0 ? utm : undefined;
        }
        catch (e) {
            return undefined;
        }
    }
    /**
     * Get comprehensive device information
     */
    getDeviceInfo() {
        var _a;
        const screen = window.screen;
        return {
            userAgent: navigator.userAgent,
            browser: {
                name: this.getBrowserName(),
                version: this.getBrowserVersion()
            },
            os: {
                name: this.getOSName(),
                version: this.getOSVersion()
            },
            device: {
                type: this.getDeviceType()
            },
            screenSize: {
                width: screen.width,
                height: screen.height,
                pixelRatio: window.devicePixelRatio
            },
            timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
            language: navigator.language,
            platform: navigator.platform,
            connection: (_a = navigator.connection) === null || _a === void 0 ? void 0 : _a.effectiveType
        };
    }
    getBrowserName() {
        const ua = navigator.userAgent.toLowerCase();
        if (ua.includes('firefox'))
            return 'Firefox';
        if (ua.includes('chrome'))
            return 'Chrome';
        if (ua.includes('safari'))
            return 'Safari';
        if (ua.includes('edge'))
            return 'Edge';
        if (ua.includes('opera'))
            return 'Opera';
        return 'Unknown';
    }
    getBrowserVersion() {
        const ua = navigator.userAgent;
        const match = ua.match(/(firefox|chrome|safari|edge|opera)[\/:\s](\d+)/i);
        return match ? match[2] : 'Unknown';
    }
    getOSName() {
        const ua = navigator.userAgent.toLowerCase();
        if (ua.includes('windows'))
            return 'Windows';
        if (ua.includes('mac'))
            return 'macOS';
        if (ua.includes('linux'))
            return 'Linux';
        if (ua.includes('android'))
            return 'Android';
        if (ua.includes('ios'))
            return 'iOS';
        return 'Unknown';
    }
    getOSVersion() {
        const ua = navigator.userAgent;
        const match = ua.match(/(windows nt|android|iphone os|mac os x)[\s\/:](\d+\.\d+)/i);
        return match ? match[2] : 'Unknown';
    }
    getDeviceType() {
        const ua = navigator.userAgent.toLowerCase();
        if (/(tablet|ipad|playbook|silk)/i.test(ua))
            return 'tablet';
        if (/mobile|iphone|ipod|android|blackberry|opera|mini|windows\sce|palm|smartphone|iemobile/i.test(ua))
            return 'mobile';
        return 'desktop';
    }
    /** Normalize navigator.language style tags to e.g. en_AU */
    normalizeLocaleTag(raw) {
        var _a;
        const s = raw.trim();
        const seg = s.split(/[-_]/).filter(Boolean);
        if (seg.length >= 2) {
            return `${seg[0].toLowerCase()}_${seg[seg.length - 1].toUpperCase()}`;
        }
        return ((_a = seg[0]) === null || _a === void 0 ? void 0 : _a.toLowerCase()) || '';
    }
    inferLocaleTag() {
        if (typeof navigator === 'undefined' || !navigator.language)
            return undefined;
        const n = this.normalizeLocaleTag(navigator.language);
        return n || undefined;
    }
    getDefaultLastDeviceName() {
        const d = this.getDeviceInfo();
        return `${d.browser.name} ${d.browser.version} / ${d.os.name}`;
    }
    buildSystemAttributesPayload(attributes) {
        const K = CUSTOMER_SYSTEM_ATTRIBUTE_KEYS;
        const allowed = new Set([...CUSTOMER_SYSTEM_ATTRIBUTE_KEY_LIST]);
        const out = {};
        if (attributes.systemAttributes) {
            for (const [key, val] of Object.entries(attributes.systemAttributes)) {
                if (val === undefined || val === null)
                    continue;
                if (!allowed.has(key))
                    continue;
                out[key] = String(val);
            }
        }
        const tz = attributes.timezone || this.getCurrentTimezone();
        if (tz)
            out[K.TIMEZONE] = String(tz);
        if (attributes.locale) {
            out[K.LOCALE] = String(attributes.locale);
        }
        else if (!out[K.LOCALE]) {
            const auto = this.inferLocaleTag();
            if (auto)
                out[K.LOCALE] = auto;
        }
        if (attributes.country)
            out[K.COUNTRY] = String(attributes.country);
        if (attributes.city)
            out[K.CITY] = String(attributes.city);
        const deviceLabel = attributes.last_device_name ||
            attributes.deviceName ||
            out[K.LAST_DEVICE_NAME] ||
            this.getDefaultLastDeviceName();
        if (deviceLabel)
            out[K.LAST_DEVICE_NAME] = String(deviceLabel);
        return Object.keys(out).length ? out : undefined;
    }
    /**
     * Identify a user
     * Requires external_id in attributes - SDK will generate internal userId automatically
     */
    identify(attributes) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a, _b, _c;
            if (this.deferUntilConsent(() => { this.identify(attributes).catch(() => { }); }))
                return;
            try {
                if (!(attributes === null || attributes === void 0 ? void 0 : attributes.external_id)) {
                    throw new Error('external_id is required in attributes');
                }
                // Store external_id for future use
                this.setExternalId(attributes.external_id);
                // Generate internal userId (use external_id as base)
                // API will create/find customer by external_id and return/create userId
                const internalUserId = `usr_${attributes.external_id}`;
                this.currentUserId = internalUserId;
                // Capture timezone (use provided timezone or detect current)
                const timezone = (attributes === null || attributes === void 0 ? void 0 : attributes.timezone) || this.getCurrentTimezone();
                if (timezone) {
                    this.setStoredTimezone(timezone);
                }
                const systemAttributes = this.buildSystemAttributesPayload(attributes);
                const response = yield this.post('/identify', Object.assign(Object.assign({ external_id: attributes.external_id, name: attributes === null || attributes === void 0 ? void 0 : attributes.name, email: attributes === null || attributes === void 0 ? void 0 : attributes.email, phone: attributes === null || attributes === void 0 ? void 0 : attributes.phone, timezone: timezone || undefined }, (systemAttributes ? { systemAttributes } : {})), { 
                    // Include anonymousId so the API can merge pre-login events/sessions
                    anonymousId: this.anonymousId, attributes: this.extractCustomAttributes(attributes) }));
                // Store the returned userId if API generates one
                if ((_a = response === null || response === void 0 ? void 0 : response.data) === null || _a === void 0 ? void 0 : _a.userId) {
                    this.currentUserId = response.data.userId;
                }
                try {
                    yield syncIdentifyMerge((path, body) => this.post(path, body), {
                        anonymousId: this.anonymousId,
                        userId: this.currentUserId,
                        externalId: attributes.external_id,
                        customerId: (_b = response === null || response === void 0 ? void 0 : response.data) === null || _b === void 0 ? void 0 : _b.customerId,
                    });
                    yield this.flushAttribution();
                }
                catch (attrErr) {
                    this.log('[Tappd SDK] Attribution identify-merge error:', attrErr);
                }
                this.log('[Tappd SDK] Customer identified:', attributes.external_id);
                (_c = this.inboxClient) === null || _c === void 0 ? void 0 : _c.identityChanged();
                // Move an anonymous push subscription onto the identified customer
                this.syncPushSubscription().catch(() => { });
                this.persistSessionHeartbeat().catch((err) => {
                    this.log('[Tappd SDK] session/heartbeat after identify failed:', err);
                });
                // After identification, fetch messages immediately
                if (this.enableInAppMessages && this.autoDisplayMessages) {
                    setTimeout(() => {
                        this.displayPendingMessages(true).catch(() => { });
                    }, 500);
                }
                return response;
            }
            catch (error) {
                this.log('[Tappd SDK] Identify error:', error);
                throw error;
            }
        });
    }
    /**
     * Update user attributes
     */
    setUserAttributes(attributes) {
        return __awaiter(this, void 0, void 0, function* () {
            if (!this.currentUserId) {
                throw new Error('User must be identified first. Call identify() first.');
            }
            // Get existing external_id from storage or require it
            const existingExternalId = this.getExternalId();
            if (!existingExternalId && !attributes.external_id) {
                throw new Error('external_id is required. User must be identified first.');
            }
            return this.identify(Object.assign({ external_id: attributes.external_id || existingExternalId }, attributes));
        });
    }
    /**
     * Set custom attributes only (doesn't require external_id)
     */
    setCustomAttributes(attributes) {
        return __awaiter(this, void 0, void 0, function* () {
            if (!this.currentUserId) {
                throw new Error('User must be identified first. Call identify() first.');
            }
            const existingExternalId = this.getExternalId();
            if (!existingExternalId) {
                throw new Error('User must be identified first. Call identify() first.');
            }
            return this.identify(Object.assign({ external_id: existingExternalId }, attributes));
        });
    }
    /**
     * Get stored external ID
     */
    getExternalId() {
        try {
            return localStorage.getItem('_tappd_external_id');
        }
        catch (_a) {
            return null;
        }
    }
    /**
     * Store external ID
     */
    setExternalId(externalId) {
        try {
            localStorage.setItem('_tappd_external_id', externalId);
        }
        catch (_a) {
            // localStorage not available
        }
    }
    /**
     * Track an event with automatic session management
     */
    track(eventName, properties) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a, _b, _c, _d, _e;
            if (this.deferUntilConsent(() => { this.track(eventName, properties).catch(() => { }); }))
                return;
            (_a = this.signupForms) === null || _a === void 0 ? void 0 : _a.onEvent(eventName);
            try {
                // Check if session expired
                this.checkAndRefreshSession();
                if (!this.session) {
                    this.startNewSession();
                }
                // Update session activity
                this.updateSessionActivity();
                const deviceInfo = this.getDeviceInfo();
                const pageUrl = window.location.href;
                const pageTitle = document.title;
                const pagePath = window.location.pathname;
                const referrer = document.referrer;
                // Always use userId (either identified or anonymous)
                const userId = this.currentUserId || this.anonymousId;
                // If identified, also send external_id for lookup
                const externalId = this.getExternalId();
                // Calculate session duration
                const sessionDuration = this.session ? Math.floor((Date.now() - this.session.startedAt) / 1000) : 0;
                // Check if timezone has changed (only if user is identified)
                const timezoneChanged = this.currentUserId ? this.checkTimezoneChange() : null;
                const response = yield this.post('/track', {
                    eventName,
                    properties: properties || {},
                    sessionId: (_b = this.session) === null || _b === void 0 ? void 0 : _b.sessionId,
                    sessionStartTime: (_c = this.session) === null || _c === void 0 ? void 0 : _c.startedAt,
                    sessionDuration,
                    userId,
                    external_id: externalId, // Include external_id if available
                    anonymousId: this.anonymousId,
                    timezone: timezoneChanged || undefined, // Send timezone if it changed
                    pageUrl,
                    pageTitle,
                    pagePath,
                    referrer,
                    attributionTouches: getTouchesForConversion(),
                });
                // Store event for trigger evaluation
                this.recentEvents.set(eventName, Date.now());
                // Clean old events (older than 1 hour)
                this.cleanOldEvents();
                // Handle personalized in-app messages returned from trackEvent
                this.applyPacingMode((_d = response === null || response === void 0 ? void 0 : response.data) === null || _d === void 0 ? void 0 : _d.inAppPacing);
                if (((_e = response === null || response === void 0 ? void 0 : response.data) === null || _e === void 0 ? void 0 : _e.inAppMessages) && Array.isArray(response.data.inAppMessages)) {
                    this.log(`[Tappd SDK] Received ${response.data.inAppMessages.length} personalized message(s) from event tracking`);
                    // Add messages to cache
                    response.data.inAppMessages.forEach((msg) => {
                        if (msg._id) {
                            this.messageCache.set(msg._id, msg);
                        }
                    });
                    // Save cache
                    this.saveMessageCache();
                    // Queue: show at most one (highest priority eligible)
                    yield this.displayPendingMessages(false);
                }
                else {
                    // Check if any pending messages are waiting for this event (fallback)
                    this.checkEventTriggers(eventName);
                }
                this.log('[Tappd SDK] Event tracked:', eventName);
                return response;
            }
            catch (error) {
                this.log('[Tappd SDK] Track error:', error);
                throw error;
            }
        });
    }
    /**
     * Track push notification interaction (opened/clicked)
     * Convenience wrapper around track() for push events
     */
    trackPushInteraction(type, properties) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a;
            if (this.deferUntilConsent(() => { this.trackPushInteraction(type, properties).catch(() => { }); }))
                return;
            const deliveryLogId = (properties === null || properties === void 0 ? void 0 : properties.deliveryLogId) ? String(properties.deliveryLogId) : undefined;
            const messageId = (properties === null || properties === void 0 ? void 0 : properties.messageId)
                ? String(properties.messageId)
                : deliveryLogId;
            recordLocalTouch({
                channel: 'push',
                touchType: type === 'clicked' ? 'click' : 'impression',
                messageId,
                deliveryLogId,
                journeyId: (properties === null || properties === void 0 ? void 0 : properties.journeyId) ? String(properties.journeyId) : undefined,
                enrollmentId: (properties === null || properties === void 0 ? void 0 : properties.enrollmentId) ? String(properties.enrollmentId) : undefined,
                stepId: (properties === null || properties === void 0 ? void 0 : properties.stepId) ? String(properties.stepId) : undefined,
                source: 'push',
                sessionId: (_a = this.session) === null || _a === void 0 ? void 0 : _a.sessionId,
                isTest: !!(properties === null || properties === void 0 ? void 0 : properties.isTest),
            });
            // Prefer dedicated push interactions endpoint when deliveryLogId is present
            if (deliveryLogId) {
                try {
                    yield this.post('/push/interactions', {
                        type,
                        deliveryLogId,
                        enrollmentId: properties === null || properties === void 0 ? void 0 : properties.enrollmentId,
                        journeyId: properties === null || properties === void 0 ? void 0 : properties.journeyId,
                        stepId: properties === null || properties === void 0 ? void 0 : properties.stepId,
                        customerId: properties === null || properties === void 0 ? void 0 : properties.customerId,
                        providerMessageId: properties === null || properties === void 0 ? void 0 : properties.providerMessageId,
                        platform: properties === null || properties === void 0 ? void 0 : properties.platform,
                        deviceId: properties === null || properties === void 0 ? void 0 : properties.deviceId,
                        anonymousId: this.anonymousId,
                        metadata: properties || {},
                    });
                    yield this.flushAttribution();
                    return;
                }
                catch (err) {
                    this.log('[Tappd SDK] Push interactions endpoint error, falling back to track:', err);
                }
            }
            const eventName = `push_notification.${type}`;
            yield this.track(eventName, properties);
            yield this.flushAttribution();
        });
    }
    /**
     * Record a content-card click for attribution.
     */
    recordCardClick(params) {
        var _a;
        if (!this.running) {
            // No consent: describe the touch but store and send nothing
            return {
                clientTouchId: '',
                channel: 'card',
                touchType: 'click',
                timestamp: new Date().toISOString(),
                messageId: params.messageId,
                deliveryLogId: params.deliveryLogId,
                journeyId: params.journeyId,
                enrollmentId: params.enrollmentId,
                stepId: params.stepId,
                source: 'card',
                isTest: params.isTest,
            };
        }
        const touch = recordLocalTouch({
            channel: 'card',
            touchType: 'click',
            messageId: params.messageId,
            deliveryLogId: params.deliveryLogId,
            journeyId: params.journeyId,
            enrollmentId: params.enrollmentId,
            stepId: params.stepId,
            source: 'card',
            sessionId: (_a = this.session) === null || _a === void 0 ? void 0 : _a.sessionId,
            isTest: params.isTest,
        });
        this.flushAttribution().catch(() => { });
        return touch;
    }
    setupAttributionSync() {
        if (typeof window === 'undefined')
            return;
        const flush = () => {
            this.flushAttribution().catch(() => { });
        };
        window.addEventListener('online', flush);
        // Initial flush shortly after init
        setTimeout(flush, 1500);
    }
    flushAttribution() {
        return __awaiter(this, void 0, void 0, function* () {
            yield flushAttributionSync((path, body) => this.post(path, body), {
                anonymousId: this.anonymousId,
                userId: this.currentUserId,
                externalId: this.getExternalId(),
            });
        });
    }
    /**
     * Track page view
     */
    trackPageView(url, properties) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a, _b, _c, _d;
            // Not held for replay: start() records the current page when consent arrives
            if (!this.running)
                return;
            (_a = this.signupForms) === null || _a === void 0 ? void 0 : _a.onPageView();
            (_b = this.floatingPopups) === null || _b === void 0 ? void 0 : _b.onPageView();
            try {
                // End previous page tracking if exists
                if (this.pageTracker) {
                    const duration = Math.floor((Date.now() - this.pageTracker.startTime) / 1000);
                    // Optionally send the previous page view data
                }
                // Check if session expired
                this.checkAndRefreshSession();
                if (!this.session) {
                    this.startNewSession();
                }
                // Update session activity
                this.updateSessionActivity();
                // Start new page tracking
                const currentUrl = url || window.location.href;
                const currentTitle = document.title;
                this.pageTracker = {
                    url: currentUrl,
                    title: currentTitle,
                    startTime: Date.now()
                };
                const deviceInfo = this.getDeviceInfo();
                const pagePath = new URL(currentUrl).pathname;
                const referrer = url ? document.referrer : undefined;
                const utm = this.extractUTMParams(currentUrl);
                // Always use userId (either identified or anonymous)
                const userId = this.currentUserId || this.anonymousId;
                // If identified, also send external_id for lookup
                const externalId = this.getExternalId();
                // Calculate session duration
                const sessionDuration = this.session ? Math.floor((Date.now() - this.session.startedAt) / 1000) : 0;
                // Check if timezone has changed (only if user is identified)
                const timezoneChanged = this.currentUserId ? this.checkTimezoneChange() : null;
                const response = yield this.post('/page', {
                    url: currentUrl,
                    path: pagePath,
                    title: currentTitle,
                    referrer,
                    duration: 0, // Current page duration is 0
                    sessionId: (_c = this.session) === null || _c === void 0 ? void 0 : _c.sessionId,
                    sessionStartTime: (_d = this.session) === null || _d === void 0 ? void 0 : _d.startedAt,
                    sessionDuration,
                    userId,
                    external_id: externalId, // Include external_id if available
                    timezone: timezoneChanged || undefined // Send timezone if it changed
                });
                this.log('[Tappd SDK] Page view tracked:', currentUrl);
                return response;
            }
            catch (error) {
                this.log('[Tappd SDK] Track page view error:', error);
                throw error;
            }
        });
    }
    /**
     * Get session ID
     */
    getSessionId() {
        var _a;
        return ((_a = this.session) === null || _a === void 0 ? void 0 : _a.sessionId) || null;
    }
    /**
     * Get anonymous ID
     */
    getAnonymousId() {
        return this.anonymousId;
    }
    /**
     * Reset SDK (clear user data)
     */
    reset() {
        var _a;
        if (!this.running) {
            // Nothing is being tracked; just forget anything held for replay
            this.pendingCalls = [];
            return;
        }
        this.currentUserId = null;
        // Sign-out: start a new anonymous id, so the next person on this browser is a new visitor
        // and their browsing never lands on the profile of the person who just signed out.
        try {
            localStorage.removeItem('_tappd_anonymous_id');
        }
        catch (_b) {
            // localStorage not available
        }
        this.anonymousId = this.getOrCreateAnonymousId();
        this.pageTracker = null;
        this.startNewSession();
        // The next person starts with nothing shown; the workspace's setting stays.
        if (this.enableInAppMessages)
            this.writePacing(emptyPacingState(this.readPacing().mode));
        this.touchPacingSession();
        // Stop polling
        this.stopMessagePolling();
        // Clear activity timer
        if (this.activityTimer) {
            clearInterval(this.activityTimer);
            this.activityTimer = null;
        }
        // Clear cache
        this.messageCache.clear();
        this.recentEvents.clear();
        this.eventTriggeredMessages.clear();
        try {
            localStorage.removeItem('_tappd_external_id');
            localStorage.removeItem(this.cacheKey);
        }
        catch (_c) {
            // localStorage not available
        }
        (_a = this.inboxClient) === null || _a === void 0 ? void 0 : _a.identityChanged();
        this.log('[Tappd SDK] Reset');
    }
    /**
     * Content card inbox: tappd.inbox.list(), .unreadCount(), .markRead(id), .markClicked(id),
     * .dismiss(id), .onChange(cb), and .showUI() for a ready-made bell and panel.
     * See src/inbox/inbox.ts.
     */
    get inbox() {
        if (!this.inboxClient) {
            this.inboxClient = new TappdInbox({
                appId: this.appId,
                apiUrl: this.apiUrl,
                getIdentity: () => {
                    if (!this.running || !this.anonymousId)
                        return null;
                    const identity = { anonymousId: this.anonymousId };
                    const externalId = this.getExternalId();
                    if (externalId)
                        identity.external_id = externalId;
                    if (this.currentUserId && this.currentUserId !== this.anonymousId)
                        identity.userId = this.currentUserId;
                    return identity;
                },
                log: (...args) => this.log(...args),
            });
        }
        return this.inboxClient;
    }
    /**
     * Get current timezone
     */
    getCurrentTimezone() {
        try {
            return Intl.DateTimeFormat().resolvedOptions().timeZone;
        }
        catch (error) {
            this.log('[Tappd SDK] Error getting timezone:', error);
            return '';
        }
    }
    /**
     * Get stored timezone from localStorage
     */
    getStoredTimezone() {
        try {
            return localStorage.getItem('_tappd_timezone');
        }
        catch (_a) {
            return null;
        }
    }
    /**
     * Store timezone in localStorage
     */
    setStoredTimezone(timezone) {
        try {
            localStorage.setItem('_tappd_timezone', timezone);
        }
        catch (_a) {
            // localStorage not available
        }
    }
    /**
     * Check if timezone has changed and return current timezone if changed
     */
    checkTimezoneChange() {
        const currentTimezone = this.getCurrentTimezone();
        if (!currentTimezone) {
            return null;
        }
        const storedTimezone = this.getStoredTimezone();
        if (storedTimezone !== currentTimezone) {
            this.setStoredTimezone(currentTimezone);
            return currentTimezone;
        }
        return null;
    }
    /**
     * Extract custom attributes (exclude standard fields)
     */
    extractCustomAttributes(attributes) {
        const { external_id, name, email, phone, timezone, locale, country, city, last_device_name, deviceName, systemAttributes } = attributes, custom = __rest(attributes, ["external_id", "name", "email", "phone", "timezone", "locale", "country", "city", "last_device_name", "deviceName", "systemAttributes"]);
        return custom;
    }
    /**
     * Make POST request
     */
    post(endpoint, data) {
        return __awaiter(this, void 0, void 0, function* () {
            // Backstop for timers/listeners that fire after consent was withdrawn
            if (!this.running)
                return null;
            try {
                // Add appId to the payload
                const payload = Object.assign(Object.assign({}, data), { appId: this.appId });
                const response = yield fetch(`${this.apiUrl}${endpoint}`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify(payload)
                });
                if (!response.ok) {
                    throw new Error(`Request failed: ${response.statusText}`);
                }
                return yield response.json();
            }
            catch (error) {
                this.log('Request error:', error);
                throw error;
            }
        });
    }
    /**
     * Log debug messages
     */
    log(...args) {
        if (this.debug) {
            console.log('[Tappd SDK]', ...args);
        }
    }
    /**
     * Initialize in-app messages - sync on launch and smart polling
     */
    initializeInAppMessages() {
        // Inject styles for message rendering
        this.injectStyles();
        // Load cached messages immediately (from previous session)
        this.loadMessageCache();
        // Start polling if auto-display is enabled
        if (this.autoDisplayMessages) {
            // Always sync messages on app launch (immediate)
            // This ensures messages are downloaded as soon as app opens
            setTimeout(() => {
                this.displayPendingMessages(true).catch((error) => {
                    this.log('[Tappd SDK] Error fetching messages on launch:', error);
                });
            }, 1000);
            // Set up smart polling (only when active) - reduced frequency as fallback
            this.setupSmartPolling();
            // Set up activity detection
            this.setupActivityDetection();
        }
    }
    /**
     * Setup smart polling - only polls when user is active
     */
    setupSmartPolling() {
        // Start polling if user is active
        if (this.isUserActive) {
            this.startMessagePolling();
        }
    }
    /**
     * Start message polling (only when user is active)
     * Polling is a fallback mechanism - primary sync happens on app launch
     */
    startMessagePolling() {
        // Clear existing timer
        if (this.messagePollingTimer) {
            clearInterval(this.messagePollingTimer);
        }
        // Only poll if user is active (and may be tracked)
        if (!this.isUserActive || !this.running) {
            this.log('[Tappd SDK] Polling stopped - user inactive');
            return;
        }
        const pollingInterval = Math.max(this.messagePollingInterval, this.minMessagePollingIntervalSeconds);
        this.log('[Tappd SDK] Starting message polling (interval: ' + pollingInterval + 's)');
        this.messagePollingTimer = window.setInterval(() => {
            // Check if user is still active before polling
            if (this.isUserActive) {
                this.displayPendingMessages(false).catch((error) => {
                    this.log('[Tappd SDK] Error polling messages:', error);
                });
            }
            else {
                // Stop polling if user became inactive
                this.stopMessagePolling();
            }
        }, pollingInterval * 1000);
    }
    /**
     * Stop message polling
     */
    stopMessagePolling() {
        if (this.messagePollingTimer) {
            clearInterval(this.messagePollingTimer);
            this.messagePollingTimer = null;
            this.log('[Tappd SDK] Message polling stopped');
        }
    }
    /**
     * Setup activity detection
     * Tracks user activity and stops/starts polling accordingly
     */
    setupActivityDetection() {
        // Track various user activities
        const activityEvents = [
            'mousedown',
            'mousemove',
            'keypress',
            'scroll',
            'touchstart',
            'click',
            'focus',
        ];
        // Activity handler
        const handleActivity = () => {
            const wasInactive = !this.isUserActive;
            this.lastActivityTime = Date.now();
            // If user was inactive, resume polling
            if (wasInactive) {
                this.isUserActive = true;
                this.log('[Tappd SDK] User became active - resuming polling');
                // Fetch immediately when user returns
                this.displayPendingMessages(true).catch((error) => {
                    this.log('[Tappd SDK] Error fetching messages on activity:', error);
                });
                // Resume polling
                this.startMessagePolling();
            }
        };
        // Attach activity listeners
        activityEvents.forEach(event => {
            document.addEventListener(event, handleActivity, { passive: true });
        });
        // Check for inactivity periodically
        this.activityTimer = window.setInterval(() => {
            const timeSinceActivity = Date.now() - this.lastActivityTime;
            if (timeSinceActivity >= this.inactivityThreshold && this.isUserActive) {
                // User has been inactive for threshold time
                this.isUserActive = false;
                this.log('[Tappd SDK] User inactive for ' + Math.floor(timeSinceActivity / 1000) + 's - stopping polling');
                this.stopMessagePolling();
            }
        }, 60000); // Check every minute
        // Handle page visibility changes
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) {
                // Page is hidden - stop polling
                this.log('[Tappd SDK] Page hidden - stopping polling');
                this.stopMessagePolling();
            }
            else {
                // Page is visible - user is back
                this.log('[Tappd SDK] Page visible - fetching messages and resuming polling');
                this.lastActivityTime = Date.now();
                this.isUserActive = true;
                // Fetch immediately when page becomes visible
                this.displayPendingMessages(true).catch((error) => {
                    this.log('[Tappd SDK] Error fetching messages on visibility:', error);
                });
                // Resume polling
                this.startMessagePolling();
            }
        });
        // Handle page unload
        window.addEventListener('beforeunload', () => {
            this.stopMessagePolling();
            if (this.activityTimer) {
                clearInterval(this.activityTimer);
            }
        });
    }
    /**
     * Load cached messages from localStorage
     */
    /**
     * Load messages from localStorage cache
     * Messages are stored locally and evaluated for triggers immediately
     * Filters out expired messages based on each message's expiresAt
     */
    loadMessageCache() {
        try {
            const cached = localStorage.getItem(this.cacheKey);
            if (cached) {
                const data = JSON.parse(cached);
                const now = new Date();
                // Filter out expired messages based on their individual expiresAt
                const validMessages = (data.messages || []).filter(([messageId, message]) => {
                    if (!message.expiresAt) {
                        return true; // No expiry, keep message
                    }
                    const expiresAt = new Date(message.expiresAt);
                    return expiresAt > now; // Keep if not expired
                });
                if (validMessages.length > 0) {
                    this.messageCache = new Map(validMessages);
                    this.lastFetchTime = data.timestamp;
                    this.log('[Tappd SDK] Loaded ' + this.messageCache.size + ' valid cached messages (filtered ' + ((data.messages || []).length - validMessages.length) + ' expired)');
                    // Save filtered cache back to localStorage
                    this.saveMessageCache();
                    // Display cached messages immediately (if auto-display enabled)
                    if (this.autoDisplayMessages) {
                        this.displayPendingMessages(false).catch(() => { });
                    }
                }
                else {
                    // No valid messages, clear cache
                    if ((data.messages || []).length > 0) {
                        this.log('[Tappd SDK] All cached messages expired, clearing cache');
                    }
                    localStorage.removeItem(this.cacheKey);
                    this.messageCache.clear();
                }
            }
            // Load shown messages (persisted across sessions)
            const shownKey = '_tappd_shown_messages';
            const shownCached = localStorage.getItem(shownKey);
            if (shownCached) {
                try {
                    const shownData = JSON.parse(shownCached);
                    this.shownMessages = new Set(shownData.messageIds || []);
                }
                catch (e) {
                    this.log('Failed to load shown messages:', e);
                }
            }
        }
        catch (e) {
            this.log('Failed to load message cache:', e);
        }
    }
    /**
     * Save shown messages to localStorage
     */
    saveShownMessages() {
        try {
            const shownKey = '_tappd_shown_messages';
            localStorage.setItem(shownKey, JSON.stringify({
                messageIds: Array.from(this.shownMessages),
                timestamp: Date.now(),
            }));
        }
        catch (e) {
            this.log('Failed to save shown messages:', e);
        }
    }
    /**
     * Save messages to localStorage cache
     */
    saveMessageCache() {
        try {
            const data = {
                messages: Array.from(this.messageCache.entries()),
                timestamp: Date.now(),
            };
            localStorage.setItem(this.cacheKey, JSON.stringify(data));
        }
        catch (e) {
            this.log('Failed to save message cache:', e);
        }
    }
    /**
     * Get pending in-app messages (with caching)
     * Filters out expired messages based on each message's expiresAt
     */
    getInAppMessages() {
        return __awaiter(this, arguments, void 0, function* (forceRefresh = false) {
            var _a, _b;
            if (!this.running)
                return [];
            // Filter expired messages from cache
            const now = new Date();
            const validCachedMessages = Array.from(this.messageCache.values()).filter((msg) => {
                if (!msg.expiresAt) {
                    return true; // No expiry, keep message
                }
                const expiresAt = new Date(msg.expiresAt);
                return expiresAt > now; // Keep if not expired
            });
            // Remove expired messages from cache
            if (validCachedMessages.length < this.messageCache.size) {
                const expiredCount = this.messageCache.size - validCachedMessages.length;
                this.messageCache.clear();
                validCachedMessages.forEach((msg) => {
                    this.messageCache.set(msg._id, msg);
                });
                if (expiredCount > 0) {
                    this.log(`[Tappd SDK] Removed ${expiredCount} expired message(s) from cache`);
                    this.saveMessageCache();
                }
            }
            // Dedupe rapid repeat calls only (never skip network just because cache is non-empty — new pending IAMs must be fetched).
            if (!forceRefresh &&
                this.messageFetchDedupeMs > 0 &&
                this.lastFetchTime > 0 &&
                Date.now() - this.lastFetchTime < this.messageFetchDedupeMs) {
                this.log('[Tappd SDK] Using cached messages (fetch dedupe window)');
                return validCachedMessages;
            }
            // Fetch from API
            try {
                const userId = this.currentUserId || this.anonymousId;
                const externalId = this.getExternalId();
                // Build query parameters
                const params = {};
                if (userId)
                    params.userId = userId;
                if (externalId)
                    params.externalId = externalId;
                // Email would be in customer attributes, but we don't store it in SDK
                // API will look it up from customer record
                const queryString = new URLSearchParams(params).toString();
                const url = `${this.apiUrl}/in-app-messages${queryString ? `?${queryString}` : ''}`;
                const response = yield fetch(url, {
                    method: 'GET',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-App-Id': this.appId,
                    },
                });
                if (!response.ok) {
                    throw new Error(`Request failed: ${response.statusText}`);
                }
                const result = yield response.json();
                const messages = ((_a = result.data) === null || _a === void 0 ? void 0 : _a.messages) || [];
                this.applyPacingMode((_b = result.data) === null || _b === void 0 ? void 0 : _b.inAppPacing);
                // Filter out expired messages (API should already filter, but double-check)
                const now = new Date();
                const validMessages = messages.filter((msg) => {
                    if (!msg.expiresAt) {
                        return true; // No expiry, keep message
                    }
                    const expiresAt = new Date(msg.expiresAt);
                    return expiresAt > now; // Keep if not expired
                });
                // Update cache with valid messages only
                // Keep existing non-expired messages that weren't in this fetch
                const fetchedMessageIds = new Set(validMessages.map((msg) => msg._id));
                const existingValidMessages = Array.from(this.messageCache.values()).filter((msg) => {
                    // Keep if not in fetched messages and not expired
                    if (fetchedMessageIds.has(msg._id)) {
                        return false; // Will be replaced by fetched version
                    }
                    if (!msg.expiresAt) {
                        return true;
                    }
                    const expiresAt = new Date(msg.expiresAt);
                    return expiresAt > now;
                });
                this.messageCache.clear();
                // Add existing valid messages
                existingValidMessages.forEach((msg) => {
                    this.messageCache.set(msg._id, msg);
                });
                // Add/update fetched messages
                validMessages.forEach((msg) => {
                    var _a;
                    this.messageCache.set(msg._id, msg);
                    // Register event-triggered messages to wait for events
                    const triggerConfig = msg.triggerConfig || ((_a = msg.config) === null || _a === void 0 ? void 0 : _a.triggerConfig);
                    if ((triggerConfig === null || triggerConfig === void 0 ? void 0 : triggerConfig.type) === 'event' && triggerConfig.eventName) {
                        // Check if event already occurred
                        if (!this.hasEventOccurred(triggerConfig.eventName)) {
                            this.registerEventTrigger(triggerConfig.eventName, msg._id);
                        }
                    }
                });
                this.lastFetchTime = Date.now();
                this.saveMessageCache();
                this.log('[Tappd SDK] Fetched ' + messages.length + ' messages from API');
                return messages;
            }
            catch (error) {
                // Fallback to stale cache if API fails (filter expired messages)
                if (this.messageCache.size > 0) {
                    const now = new Date();
                    const validCachedMessages = Array.from(this.messageCache.values()).filter((msg) => {
                        if (!msg.expiresAt) {
                            return true; // No expiry, keep message
                        }
                        const expiresAt = new Date(msg.expiresAt);
                        return expiresAt > now; // Keep if not expired
                    });
                    if (validCachedMessages.length > 0) {
                        this.log('[Tappd SDK] API failed, using stale cache (filtered expired messages)');
                        return validCachedMessages;
                    }
                }
                this.log('[Tappd SDK] Get in-app messages error:', error);
                throw error;
            }
        });
    }
    /**
     * Display a single in-app message
     */
    displayInAppMessage(message, options) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a;
            try {
                const forceDisplay = (options === null || options === void 0 ? void 0 : options.forceDisplay) === true;
                const isTest = message.isTest === true;
                // One-at-a-time queue: skip if another message is already on screen
                if (this.activeMessageId && !forceDisplay && !isTest) {
                    this.log('[Tappd SDK] Another message is active, deferring:', message._id);
                    return;
                }
                // Check if message has expired
                if (this.checkMessageExpiration(message)) {
                    this.log('[Tappd SDK] Message expired, skipping:', message._id);
                    return;
                }
                // Check if message is already displayed
                if (!forceDisplay && !isTest && this.displayedMessages.has(message._id)) {
                    this.log('[Tappd SDK] Message already displayed:', message._id);
                    return;
                }
                // Check if message has been shown before (persisted across sessions)
                // For immediate triggers, only show again if journey is recurring
                const triggerConfig = message.triggerConfig || ((_a = message.config) === null || _a === void 0 ? void 0 : _a.triggerConfig);
                if (!forceDisplay &&
                    !isTest &&
                    (triggerConfig === null || triggerConfig === void 0 ? void 0 : triggerConfig.type) === 'immediate' &&
                    this.shownMessages.has(message._id)) {
                    const isRecurring = message.journeyRecurring === true;
                    if (!isRecurring) {
                        this.log('[Tappd SDK] Message already shown and journey is not recurring, skipping:', message._id);
                        return;
                    }
                }
                // Evaluate trigger (pass message for event trigger registration)
                if (!forceDisplay && !this.evaluateTrigger(triggerConfig, message)) {
                    this.log('[Tappd SDK] Trigger condition not met for message:', message._id);
                    return;
                }
                // Initialize page index for this message (navigateToPage re-renders with the new index set)
                if (!this.messagePageIndices.has(message._id)) {
                    this.messagePageIndices.set(message._id, 0);
                }
                // Lock queue before render
                this.activeMessageId = message._id;
                // Render the message
                const container = renderMessage(message, {
                    onDismiss: (messageId) => {
                        this.dismissMessage(messageId);
                    },
                    onButtonClick: (messageId, buttonLink, buttonText, action) => __awaiter(this, void 0, void 0, function* () {
                        var _a, _b;
                        // Track button click event
                        yield this.trackMessageEvent(messageId, 'clicked', {
                            buttonText,
                            buttonLink,
                            actionType: action === null || action === void 0 ? void 0 : action.type,
                        });
                        // Handle bridge actions
                        if (action && action.type !== 'none') {
                            if (action.type === 'close') {
                                // Close the message
                                this.dismissMessage(messageId);
                            }
                            else if (action.type === 'track_event') {
                                // Track custom event
                                yield this.handleBridgeAction(messageId, 'track_event', {
                                    eventName: action.eventName,
                                    eventProperties: action.eventProperties,
                                });
                            }
                            else if (action.type === 'update_profile') {
                                // Update customer profile
                                yield this.handleBridgeAction(messageId, 'update_profile', {
                                    profileAttributes: action.profileAttributes,
                                });
                            }
                            else if (action.type === 'link') {
                                // Handle link
                                const link = action.link || buttonLink;
                                if (link && link !== '#') {
                                    const linkBehavior = ((_b = (_a = message.config) === null || _a === void 0 ? void 0 : _a.button) === null || _b === void 0 ? void 0 : _b.linkBehavior) || 'browser';
                                    if (linkBehavior === 'browser') {
                                        window.open(link, '_blank');
                                    }
                                    else {
                                        window.location.href = link;
                                    }
                                }
                            }
                        }
                        else {
                            // Legacy: handle link behavior
                            if (buttonLink && buttonLink !== '#') {
                                window.open(buttonLink, '_blank');
                            }
                        }
                    }),
                    onNavigatePage: (messageId, pageIndex) => {
                        this.navigateToPage(messageId, pageIndex);
                    },
                    onFormSubmit: (messageId, formData, submitAction) => __awaiter(this, void 0, void 0, function* () {
                        yield this.trackMessageEvent(messageId, 'form_submitted', {
                            fieldKeys: Object.keys(formData || {}),
                        });
                        yield this.captureFormData(messageId, formData, submitAction);
                    }),
                    currentPageIndex: this.messagePageIndices.get(message._id) || 0,
                    containerId: this.messageContainerId,
                    game: this.getIamGameSession(message),
                });
                // Store container reference
                this.messageContainers.set(message._id, container);
                // Mark as displayed
                this.displayedMessages.add(message._id);
                // Mark as shown (persisted across sessions)
                this.shownMessages.add(message._id);
                this.saveShownMessages();
                // Uses up a turn in this session (tests don't)
                if (!isTest) {
                    this.writePacing(recordPacedMessage(this.readPacing(), message, Date.now(), Array.from(this.messageCache.values())));
                }
                // Track viewed event
                yield this.trackMessageEvent(message._id, 'viewed', {});
                // Mark as delivered in API
                yield this.markMessageDelivered(message._id);
                this.log('[Tappd SDK] Message displayed:', message._id);
            }
            catch (error) {
                if (this.activeMessageId === (message === null || message === void 0 ? void 0 : message._id)) {
                    this.activeMessageId = null;
                }
                this.log('[Tappd SDK] Display message error:', error);
            }
        });
    }
    /**
     * Pick the highest-priority eligible message for the one-at-a-time queue.
     * Does not display — caller must call displayInAppMessage.
     */
    pickNextEligibleMessage(messages) {
        const candidates = messages.filter((msg) => {
            var _a;
            if (!msg || !msg._id)
                return false;
            if (this.displayedMessages.has(msg._id))
                return false;
            if (this.checkMessageExpiration(msg))
                return false;
            // Already shown — skip unless recurring journey allows re-display
            if (this.shownMessages.has(msg._id) && msg.journeyRecurring !== true) {
                return false;
            }
            const triggerConfig = msg.triggerConfig || ((_a = msg.config) === null || _a === void 0 ? void 0 : _a.triggerConfig);
            return this.evaluateTrigger(triggerConfig, msg);
        });
        if (candidates.length === 0)
            return null;
        return this.takePacedTurn(candidates);
    }
    /**
     * The message whose turn it is: highest priority first, within what the workspace's in-app
     * pacing setting allows this session (see iamPacing.ts).
     */
    takePacedTurn(candidates) {
        const { message, state } = pickPacedMessage(sortInAppMessagesByPriority(candidates), this.readPacing(), Date.now(), (eventName) => this.recentEvents.get(eventName));
        this.writePacing(state);
        return message;
    }
    /**
     * Trigger a specific in-app message by ID (e.g. from push payload).
     * Uses the existing getInAppMessages + displayInAppMessage pipeline so
     * triggers, expiration, and tracking behavior stay consistent.
     */
    triggerInAppMessageById(messageId_1) {
        return __awaiter(this, arguments, void 0, function* (messageId, forceRefresh = true, options) {
            try {
                const forceDisplay = (options === null || options === void 0 ? void 0 : options.forceDisplay) === true;
                if (this.activeMessageId && !forceDisplay) {
                    this.log('[Tappd SDK] triggerInAppMessageById deferred — another message is active');
                    return;
                }
                const messages = yield this.getInAppMessages(forceRefresh);
                const target = messages.find((msg) => msg && (msg._id === messageId || msg.id === messageId));
                if (!target) {
                    this.log('[Tappd SDK] triggerInAppMessageById: no message found for id:', messageId);
                    return;
                }
                yield this.displayInAppMessage(target, options);
            }
            catch (error) {
                this.log('[Tappd SDK] triggerInAppMessageById error:', error);
            }
        });
    }
    /**
     * Display all pending messages
     */
    displayPendingMessages() {
        return __awaiter(this, arguments, void 0, function* (forceRefresh = false) {
            if (!this.enableInAppMessages || !this.running) {
                return;
            }
            try {
                // One-at-a-time: wait until the active message is dismissed
                if (this.activeMessageId) {
                    this.log('[Tappd SDK] Display pending skipped — message already active:', this.activeMessageId);
                    return;
                }
                const messages = yield this.getInAppMessages(forceRefresh);
                const candidate = this.pickNextEligibleMessage(messages);
                if (candidate) {
                    yield this.displayInAppMessage(candidate);
                }
            }
            catch (error) {
                this.log('[Tappd SDK] Display pending messages error:', error);
            }
        });
    }
    /**
     * Force-fetch pending IAM from the API and display any new ones. Call after identify or when you need fresh messages (e.g. after dashboard test send).
     */
    syncInAppMessages() {
        return __awaiter(this, void 0, void 0, function* () {
            return this.displayPendingMessages(true);
        });
    }
    /**
     * Dismiss an in-app message
     */
    dismissMessage(messageId) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a;
            try {
                // Remove from displayed set
                this.displayedMessages.delete(messageId);
                // Track dismissed event (including close source)
                yield this.trackMessageEvent(messageId, 'dismissed', {
                    closeSource: 'programmatic',
                });
                // Remove from DOM
                this.removeMessage(messageId);
                // Clean up tracking (the game session stays, so a re-show keeps the result)
                this.messagePageIndices.delete(messageId);
                this.messageContainers.delete(messageId);
                (_a = this.iamGameSessions.get(messageId)) === null || _a === void 0 ? void 0 : _a.cancelAdvance();
                // Track navigation clicks
                yield this.trackMessageEvent(messageId, 'navigation_click', {
                    action: 'close',
                    source: 'dismiss',
                });
                // Mark as dismissed in API
                yield this.markMessageDismissed(messageId);
                // Release queue lock and try next eligible message
                if (this.activeMessageId === messageId) {
                    this.activeMessageId = null;
                }
                yield this.displayPendingMessages(false);
                this.log('[Tappd SDK] Message dismissed:', messageId);
            }
            catch (error) {
                if (this.activeMessageId === messageId) {
                    this.activeMessageId = null;
                }
                this.log('[Tappd SDK] Dismiss message error:', error);
            }
        });
    }
    /**
     * Close IAM (alias for dismissMessage with tracking)
     */
    closeIAM(messageId) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a;
            if (((_a = this.signupForms) === null || _a === void 0 ? void 0 : _a.isOpen()) && (!messageId || messageId.startsWith('form_'))) {
                this.signupForms.closeFromButton();
                return;
            }
            let targetMessageId = messageId;
            // If no messageId provided, find currently displayed message
            if (!targetMessageId) {
                // Find the first displayed message (typically only one is displayed at a time)
                const displayedIds = Array.from(this.displayedMessages);
                if (displayedIds.length > 0) {
                    targetMessageId = displayedIds[0];
                }
                else {
                    this.log('[Tappd SDK] No message to close');
                    return;
                }
            }
            // Track close action before dismissing
            yield this.trackMessageEvent(targetMessageId, 'closed', {
                closeSource: 'closeIAM_method',
            });
            yield this.dismissMessage(targetMessageId);
        });
    }
    /**
     * Navigate to specific page in a message
     */
    navigateToPage(messageId, pageIndex) {
        return __awaiter(this, void 0, void 0, function* () {
            const message = this.messageCache.get(messageId);
            if (!message) {
                this.log('[Tappd SDK] Message not found for navigation:', messageId);
                return;
            }
            const config = message.config;
            if (!config.pages || config.pages.length === 0) {
                this.log('[Tappd SDK] Message has no pages:', messageId);
                return;
            }
            if (pageIndex < 0 || pageIndex >= config.pages.length) {
                this.log('[Tappd SDK] Invalid page index:', pageIndex);
                return;
            }
            // Update page index
            this.messagePageIndices.set(messageId, pageIndex);
            // Track navigation
            yield this.trackMessageEvent(messageId, 'page_navigated', {
                pageIndex,
                totalPages: config.pages.length,
                action: 'navigate',
            });
            // Track navigation click
            yield this.trackMessageEvent(messageId, 'navigation_click', {
                action: 'navigate',
                pageIndex,
                totalPages: config.pages.length,
            });
            // Re-render message with new page
            const container = this.messageContainers.get(messageId);
            if (container) {
                // Remove old container
                container.remove();
                this.messageContainers.delete(messageId);
            }
            // Re-render message
            yield this.displayInAppMessage(message, { forceDisplay: true });
        });
    }
    /**
     * Navigate to next page
     */
    nextPage(messageId) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a;
            if (((_a = this.signupForms) === null || _a === void 0 ? void 0 : _a.isOpen()) && (!messageId || messageId.startsWith('form_'))) {
                this.signupForms.nextFromButton();
                return;
            }
            let targetMessageId = messageId;
            if (!targetMessageId) {
                const displayedIds = Array.from(this.displayedMessages);
                if (displayedIds.length > 0) {
                    targetMessageId = displayedIds[0];
                }
                else {
                    this.log('[Tappd SDK] No message to navigate');
                    return;
                }
            }
            const currentPageIndex = this.messagePageIndices.get(targetMessageId) || 0;
            const message = this.messageCache.get(targetMessageId);
            if (!message || !message.config.pages) {
                this.log('[Tappd SDK] Message has no pages');
                return;
            }
            if (currentPageIndex < message.config.pages.length - 1) {
                yield this.navigateToPage(targetMessageId, currentPageIndex + 1);
            }
        });
    }
    /**
     * Navigate to previous page
     */
    previousPage(messageId) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a;
            if (((_a = this.signupForms) === null || _a === void 0 ? void 0 : _a.isOpen()) && (!messageId || messageId.startsWith('form_'))) {
                this.signupForms.previousFromButton();
                return;
            }
            let targetMessageId = messageId;
            if (!targetMessageId) {
                const displayedIds = Array.from(this.displayedMessages);
                if (displayedIds.length > 0) {
                    targetMessageId = displayedIds[0];
                }
                else {
                    this.log('[Tappd SDK] No message to navigate');
                    return;
                }
            }
            const currentPageIndex = this.messagePageIndices.get(targetMessageId) || 0;
            if (currentPageIndex > 0) {
                yield this.navigateToPage(targetMessageId, currentPageIndex - 1);
            }
        });
    }
    /**
     * Track message event
     */
    trackMessageEvent(messageId, eventType, metadata) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a;
            try {
                if (eventType === 'clicked') {
                    const cached = this.messageCache.get(messageId);
                    recordLocalTouch({
                        channel: 'in_app_message',
                        touchType: 'click',
                        messageId,
                        deliveryLogId: (metadata === null || metadata === void 0 ? void 0 : metadata.deliveryLogId) || (cached === null || cached === void 0 ? void 0 : cached.deliveryLogId),
                        journeyId: (metadata === null || metadata === void 0 ? void 0 : metadata.journeyId) || (cached === null || cached === void 0 ? void 0 : cached.journeyId),
                        enrollmentId: (metadata === null || metadata === void 0 ? void 0 : metadata.enrollmentId) || (cached === null || cached === void 0 ? void 0 : cached.enrollmentId),
                        stepId: (metadata === null || metadata === void 0 ? void 0 : metadata.stepId) || (cached === null || cached === void 0 ? void 0 : cached.stepId),
                        source: 'iam',
                        sessionId: (_a = this.session) === null || _a === void 0 ? void 0 : _a.sessionId,
                    });
                }
                yield this.track(`message.${eventType}`, Object.assign({ messageId }, metadata));
                // Promote impressions/clicks to first-class delivery-log status (opened/clicked)
                // so in-app message reporting matches push/email.
                if (eventType === 'viewed') {
                    yield this.markMessageInteraction(messageId, 'opened');
                }
                else if (eventType === 'clicked') {
                    yield this.markMessageInteraction(messageId, 'clicked');
                    yield this.flushAttribution();
                }
            }
            catch (error) {
                this.log('[Tappd SDK] Track message event error:', error);
            }
        });
    }
    /**
     * Game state for a message with `config.game` (wheel / scratch / giftbox), created on first
     * render and reused for every page render after that.
     */
    getIamGameSession(message) {
        var _a;
        const id = message === null || message === void 0 ? void 0 : message._id;
        const game = (_a = message === null || message === void 0 ? void 0 : message.config) === null || _a === void 0 ? void 0 : _a.game;
        if (!id || !game || !Array.isArray(game.prizes) || game.prizes.length === 0)
            return undefined;
        const existing = this.iamGameSessions.get(id);
        if (existing)
            return existing;
        const session = new IamGameSession(message.config, {
            requestPlay: () => this.playInAppMessageGame(id),
            onPlayed: (result, alreadyPlayed) => {
                var _a;
                // Keep the result on the cached copy so a later render (or reload) shows it revealed.
                const cached = this.messageCache.get(id);
                if ((_a = cached === null || cached === void 0 ? void 0 : cached.config) === null || _a === void 0 ? void 0 : _a.game) {
                    cached.config.game = Object.assign(Object.assign({}, cached.config.game), { result });
                    this.saveMessageCache();
                }
                this.trackMessageEvent(id, 'game_played', Object.assign({ prizeIndex: result.prizeIndex, label: result.label }, (alreadyPlayed ? { alreadyPlayed: true } : {})));
            },
            getPageIndex: () => this.displayedMessages.has(id) && this.messageContainers.has(id)
                ? this.messagePageIndices.get(id) || 0
                : null,
            pageCount: () => {
                var _a, _b;
                const pages = (_b = (_a = (this.messageCache.get(id) || message)) === null || _a === void 0 ? void 0 : _a.config) === null || _b === void 0 ? void 0 : _b.pages;
                return Array.isArray(pages) ? pages.length : 0;
            },
            navigate: (pageIndex) => {
                this.navigateToPage(id, pageIndex);
            },
        });
        this.iamGameSessions.set(id, session);
        return session;
    }
    /**
     * Server draws the prize for a game message. One play per message; retries return the
     * same prize. Resolves with the response `data`.
     */
    playInAppMessageGame(messageId) {
        return __awaiter(this, void 0, void 0, function* () {
            const response = yield fetch(`${this.apiUrl}/in-app-messages/${encodeURIComponent(messageId)}/play`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-App-Id': this.appId,
                },
                body: JSON.stringify({}),
            });
            if (!response.ok) {
                throw new Error(`Request failed: ${response.statusText}`);
            }
            const result = yield response.json();
            if (!(result === null || result === void 0 ? void 0 : result.success) || !result.data) {
                throw new Error('Game play failed');
            }
            return result.data;
        });
    }
    /**
     * Promote an in-app message open/click to the server delivery log.
     */
    markMessageInteraction(messageId, type) {
        return __awaiter(this, void 0, void 0, function* () {
            try {
                const response = yield fetch(`${this.apiUrl}/in-app-messages/${messageId}/interactions`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-App-Id': this.appId,
                    },
                    body: JSON.stringify({ type }),
                });
                if (!response.ok) {
                    throw new Error(`Request failed: ${response.statusText}`);
                }
            }
            catch (error) {
                this.log('[Tappd SDK] Mark message interaction error:', error);
            }
        });
    }
    /**
     * Mark message as delivered
     */
    markMessageDelivered(messageId) {
        return __awaiter(this, void 0, void 0, function* () {
            try {
                const response = yield fetch(`${this.apiUrl}/in-app-messages/${messageId}/delivered`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-App-Id': this.appId,
                    },
                });
                if (!response.ok) {
                    throw new Error(`Request failed: ${response.statusText}`);
                }
            }
            catch (error) {
                this.log('[Tappd SDK] Mark message delivered error:', error);
            }
        });
    }
    /**
     * Mark message as dismissed
     */
    markMessageDismissed(messageId) {
        return __awaiter(this, void 0, void 0, function* () {
            try {
                const response = yield fetch(`${this.apiUrl}/in-app-messages/${messageId}/dismiss`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-App-Id': this.appId,
                    },
                });
                if (!response.ok) {
                    throw new Error(`Request failed: ${response.statusText}`);
                }
            }
            catch (error) {
                this.log('[Tappd SDK] Mark message dismissed error:', error);
            }
        });
    }
    /**
     * Handle bridge action (Braze-like functionality)
     */
    handleBridgeAction(messageId, actionType, actionData, formData) {
        return __awaiter(this, void 0, void 0, function* () {
            try {
                const userId = this.currentUserId || this.anonymousId;
                const externalId = this.getExternalId() || undefined;
                const email = this.getEmail();
                const phone = this.getPhone();
                const response = yield fetch(`${this.apiUrl}/bridge/action`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-App-Id': this.appId,
                    },
                    body: JSON.stringify({
                        messageId,
                        actionType,
                        actionData,
                        formData,
                        userId,
                        external_id: externalId,
                        email,
                        phone,
                    }),
                });
                if (!response.ok) {
                    throw new Error(`Bridge action failed: ${response.statusText}`);
                }
                const result = yield response.json();
                this.log('[Tappd SDK] Bridge action processed:', result);
            }
            catch (error) {
                this.log('[Tappd SDK] Bridge action error:', error);
            }
        });
    }
    /**
     * Capture form data from in-app messages
     */
    captureFormData(messageId, formData, submitAction) {
        return __awaiter(this, void 0, void 0, function* () {
            try {
                const userId = this.currentUserId || this.anonymousId;
                const externalId = this.getExternalId() || undefined;
                const email = this.getEmail();
                const phone = this.getPhone();
                const response = yield fetch(`${this.apiUrl}/bridge/capture`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-App-Id': this.appId,
                    },
                    body: JSON.stringify({
                        messageId,
                        formData,
                        submitAction,
                        userId,
                        external_id: externalId,
                        email,
                        phone,
                    }),
                });
                if (!response.ok) {
                    throw new Error(`Form capture failed: ${response.statusText}`);
                }
                const result = yield response.json();
                this.log('[Tappd SDK] Form data captured:', result);
            }
            catch (error) {
                this.log('[Tappd SDK] Form capture error:', error);
            }
        });
    }
    /**
     * Signup forms share the one-at-a-time slot with in-app messages and start after the page
     * has settled so they never compete with the site's own loading.
     */
    initializeSignupForms() {
        this.signupForms = new SignupForms({
            appId: this.appId,
            apiUrl: this.apiUrl,
            containerId: this.messageContainerId,
            getAnonymousId: () => this.anonymousId,
            getExternalId: () => this.getExternalId(),
            getEmail: () => this.getEmail(),
            isSlotFree: () => !this.activeMessageId,
            claimSlot: (id) => {
                this.activeMessageId = id;
            },
            releaseSlot: (id) => {
                if (this.activeMessageId === id)
                    this.activeMessageId = null;
            },
            ensureStyles: () => this.injectStyles(),
            identify: (externalId, email) => this.identify({ external_id: externalId, email }),
            rememberEmail: (email) => {
                try {
                    localStorage.setItem('_tappd_email', email);
                }
                catch (_a) {
                    /* private mode */
                }
            },
            log: (...args) => this.log(...args),
        });
        const start = () => { var _a; return (_a = this.signupForms) === null || _a === void 0 ? void 0 : _a.start(); };
        const idle = window.requestIdleCallback;
        if (document.readyState === 'complete') {
            idle ? idle(start, { timeout: 3000 }) : setTimeout(start, 1000);
        }
        else {
            window.addEventListener('load', () => (idle ? idle(start, { timeout: 3000 }) : setTimeout(start, 1000)), { once: true });
        }
    }
    /** Visit marker and banner history in this browser (shared by inline and floating banners). */
    getPopupState() {
        if (!this.popupState) {
            this.popupState = new PopupBrowserState(() => this.anonymousId, this.sessionTimeout * 60 * 1000);
        }
        return this.popupState;
    }
    /** Floating popups (centre / corner / top bar banners), created on first use. */
    getFloatingPopups() {
        if (this.floatingPopups)
            return this.floatingPopups;
        this.floatingPopups = new FloatingPopups({
            appId: this.appId,
            apiUrl: this.apiUrl,
            state: this.getPopupState(),
            getUserId: () => this.currentUserId || this.anonymousId,
            getExternalId: () => this.getExternalId(),
            isSlotFree: () => !this.activeMessageId,
            claimSlot: (id) => {
                this.activeMessageId = id;
            },
            releaseSlot: (id) => {
                if (this.activeMessageId === id)
                    this.activeMessageId = null;
            },
            buildContent: (banner, variant, opts) => this.buildBannerContent(banner, variant, opts),
            trackDisplay: (bannerId, variantId, selector) => this.trackBannerDisplay(bannerId, variantId, selector),
            trackClick: (bannerId, displayId) => this.trackBannerClick(bannerId, displayId),
            trackDismiss: (bannerId, displayId) => this.trackBannerDismiss(bannerId, displayId),
            log: (...args) => this.log(...args),
        });
        return this.floatingPopups;
    }
    /** Like signup forms, floating popups start once the page has settled. */
    initializeFloatingPopups() {
        const popups = this.getFloatingPopups();
        const start = () => {
            if (this.running)
                popups.start();
        };
        const idle = window.requestIdleCallback;
        const schedule = () => (idle ? idle(start, { timeout: 2000 }) : setTimeout(start, 500));
        if (document.readyState === 'complete')
            schedule();
        else
            window.addEventListener('load', schedule, { once: true });
    }
    /**
     * Get email (if user is identified)
     */
    getEmail() {
        try {
            return localStorage.getItem('_tappd_email') || undefined;
        }
        catch (_a) {
            return undefined;
        }
    }
    /**
     * Get phone (if user is identified)
     */
    getPhone() {
        try {
            return localStorage.getItem('_tappd_phone') || undefined;
        }
        catch (_a) {
            return undefined;
        }
    }
    /**
     * Evaluate trigger conditions
     */
    evaluateTrigger(triggerConfig, message) {
        if (!triggerConfig || triggerConfig.type === 'immediate') {
            // For immediate triggers, check if message has been shown before
            // Only show again if journey is recurring
            if (message && message._id) {
                const hasBeenShown = this.shownMessages && this.shownMessages.has(message._id);
                if (hasBeenShown) {
                    // Check if journey is recurring - only show again if recurring
                    const isRecurring = message.journeyRecurring === true;
                    if (!isRecurring) {
                        this.log('[Tappd SDK] Message already shown and journey is not recurring, skipping:', message._id);
                        return false;
                    }
                }
            }
            return true;
        }
        if (triggerConfig.type === 'delay') {
            // Delay triggers are handled server-side (triggeredAt)
            // If message has triggeredAt and it's in the past, trigger is met
            return true;
        }
        if (triggerConfig.type === 'page_visit') {
            const currentPath = window.location.pathname;
            const targetPath = triggerConfig.pagePath;
            if (targetPath) {
                return currentPath === targetPath || currentPath.startsWith(targetPath);
            }
        }
        if (triggerConfig.type === 'event') {
            // Check if the event has occurred recently (within last hour)
            if (!triggerConfig.eventName) {
                return false;
            }
            const hasEventOccurred = this.hasEventOccurred(triggerConfig.eventName, 3600000); // 1 hour window
            if (!hasEventOccurred) {
                // Event hasn't occurred yet - register this message to wait for the event
                if (message && message._id) {
                    this.registerEventTrigger(triggerConfig.eventName, message._id);
                }
                return false; // Don't display yet
            }
            return true; // Event occurred, display message
        }
        return true;
    }
    /**
     * Check if message has expired
     */
    checkMessageExpiration(message) {
        if (!message.expiresAt) {
            return false;
        }
        const expiresAt = new Date(message.expiresAt);
        const now = new Date();
        return now > expiresAt;
    }
    /**
     * Check if an event has occurred recently
     */
    hasEventOccurred(eventName, withinMs = 3600000) {
        const timestamp = this.recentEvents.get(eventName);
        if (!timestamp) {
            return false;
        }
        return (Date.now() - timestamp) < withinMs;
    }
    /**
     * Clean old events from recent events map (older than 1 hour)
     */
    cleanOldEvents() {
        const oneHourAgo = Date.now() - 3600000;
        for (const [eventName, timestamp] of this.recentEvents.entries()) {
            if (timestamp < oneHourAgo) {
                this.recentEvents.delete(eventName);
            }
        }
    }
    /**
     * Register a message to wait for a specific event
     */
    registerEventTrigger(eventName, messageId) {
        if (!this.eventTriggeredMessages.has(eventName)) {
            this.eventTriggeredMessages.set(eventName, new Set());
        }
        this.eventTriggeredMessages.get(eventName).add(messageId);
        this.log('[Tappd SDK] Message ' + messageId + ' registered to wait for event: ' + eventName);
    }
    /**
     * Check if any pending messages are waiting for a tracked event
     */
    checkEventTriggers(eventName) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a;
            const waitingMessageIds = this.eventTriggeredMessages.get(eventName);
            if (!waitingMessageIds || waitingMessageIds.size === 0) {
                return; // No messages waiting for this event
            }
            this.log('[Tappd SDK] Event ' + eventName + ' occurred, checking ' + waitingMessageIds.size + ' waiting messages');
            // Get messages from cache
            const messagesToDisplay = [];
            for (const messageId of waitingMessageIds) {
                const message = this.messageCache.get(messageId);
                if (message && !this.displayedMessages.has(messageId)) {
                    // Verify trigger still matches
                    const triggerConfig = message.triggerConfig || ((_a = message.config) === null || _a === void 0 ? void 0 : _a.triggerConfig);
                    if ((triggerConfig === null || triggerConfig === void 0 ? void 0 : triggerConfig.type) === 'event' && triggerConfig.eventName === eventName) {
                        messagesToDisplay.push(message);
                    }
                }
            }
            // Display highest-priority waiting message (one-at-a-time queue)
            if (messagesToDisplay.length > 0 && !this.activeMessageId) {
                const next = this.takePacedTurn(messagesToDisplay);
                if (next)
                    yield this.displayInAppMessage(next);
            }
            // Remove displayed messages from waiting list
            for (const messageId of waitingMessageIds) {
                if (this.displayedMessages.has(messageId) || this.shownMessages.has(messageId)) {
                    waitingMessageIds.delete(messageId);
                }
            }
            // Clean up empty event entries
            if (waitingMessageIds.size === 0) {
                this.eventTriggeredMessages.delete(eventName);
            }
        });
    }
    /**
     * Remove message from DOM
     */
    removeMessage(messageId) {
        // Check stored container first
        const storedContainer = this.messageContainers.get(messageId);
        if (storedContainer) {
            // For popup/modal/fullscreen, container might be inside an overlay
            const overlay = storedContainer.closest('.tappd-message-overlay');
            if (overlay) {
                // Animate out before removing
                overlay.style.transition = 'opacity 0.2s ease-out';
                overlay.style.opacity = '0';
                setTimeout(() => {
                    overlay.remove();
                }, 200);
            }
            else {
                // For banners/notifications, just remove the container
                const htmlContainer = storedContainer;
                htmlContainer.style.transition = 'transform 0.2s ease-out, opacity 0.2s ease-out';
                if (htmlContainer.classList.contains('tappd-message-top')) {
                    htmlContainer.style.transform = 'translateY(-100%)';
                }
                else if (htmlContainer.classList.contains('tappd-message-bottom')) {
                    htmlContainer.style.transform = 'translateY(100%)';
                }
                else {
                    htmlContainer.style.opacity = '0';
                }
                setTimeout(() => {
                    storedContainer.remove();
                }, 200);
            }
            return;
        }
        // Fallback: Try to find the message container by ID
        const container = document.getElementById(`tappd-message-${messageId}`);
        if (container) {
            // For popup/modal, container might be inside an overlay
            const overlay = container.closest('.tappd-message-overlay');
            if (overlay) {
                // Animate out before removing
                overlay.style.transition = 'opacity 0.2s ease-out';
                overlay.style.opacity = '0';
                setTimeout(() => {
                    overlay.remove();
                }, 200);
            }
            else {
                // For banners, just remove the container
                const htmlContainer = container;
                htmlContainer.style.transition = 'transform 0.2s ease-out, opacity 0.2s ease-out';
                if (container.classList.contains('tappd-message-top')) {
                    htmlContainer.style.transform = 'translateY(-100%)';
                }
                else if (container.classList.contains('tappd-message-bottom')) {
                    htmlContainer.style.transform = 'translateY(100%)';
                }
                else {
                    htmlContainer.style.opacity = '0';
                }
                setTimeout(() => {
                    container.remove();
                }, 200);
            }
        }
    }
    /**
     * Inject CSS styles for message rendering
     */
    injectStyles() {
        // Check if styles already injected
        if (document.getElementById('tappd-message-styles')) {
            return;
        }
        const style = document.createElement('style');
        style.id = 'tappd-message-styles';
        style.textContent = getStyles();
        document.head.appendChild(style);
    }
    isPushOptedOut() {
        try {
            return localStorage.getItem(TappdSDK.PUSH_OPTED_OUT_KEY) === '1';
        }
        catch (_a) {
            return false;
        }
    }
    setPushOptedOut(optedOut) {
        try {
            if (optedOut)
                localStorage.setItem(TappdSDK.PUSH_OPTED_OUT_KEY, '1');
            else
                localStorage.removeItem(TappdSDK.PUSH_OPTED_OUT_KEY);
        }
        catch (_a) {
            // localStorage not available
        }
    }
    getStoredPushEndpoint() {
        try {
            return localStorage.getItem(TappdSDK.PUSH_ENDPOINT_KEY);
        }
        catch (_a) {
            return null;
        }
    }
    setStoredPushEndpoint(endpoint) {
        try {
            if (endpoint)
                localStorage.setItem(TappdSDK.PUSH_ENDPOINT_KEY, endpoint);
            else
                localStorage.removeItem(TappdSDK.PUSH_ENDPOINT_KEY);
        }
        catch (_a) {
            // localStorage not available
        }
    }
    /** Tell Tappd a subscription is gone so the profile stops showing it as active. */
    reportPushEndpointRemoved(endpoint) {
        return __awaiter(this, void 0, void 0, function* () {
            try {
                yield this.post('/web-push/unsubscribe', { subscription: { endpoint } });
                this.log('[Tappd SDK] Reported removed push subscription');
            }
            catch (error) {
                this.log('Error reporting removed push subscription:', error);
            }
        });
    }
    isPushSupported() {
        return (typeof window !== 'undefined' &&
            typeof navigator !== 'undefined' &&
            'serviceWorker' in navigator &&
            'PushManager' in window &&
            'Notification' in window &&
            window.isSecureContext !== false);
    }
    /**
     * Fetch the app's web push settings (cached for the page's lifetime).
     */
    getWebPushConfig() {
        return __awaiter(this, void 0, void 0, function* () {
            if (!this.webPushConfigPromise) {
                this.webPushConfigPromise = fetch(`${this.apiUrl}/web-push/config`, {
                    method: 'GET',
                    headers: { 'X-App-Id': this.appId },
                })
                    .then((response) => __awaiter(this, void 0, void 0, function* () {
                    if (!response.ok)
                        return { enabled: false };
                    const body = yield response.json();
                    return ((body === null || body === void 0 ? void 0 : body.data) || { enabled: false });
                }))
                    .catch((error) => {
                    this.log('Error loading web push config:', error);
                    this.webPushConfigPromise = null; // retry on next call
                    return { enabled: false };
                });
            }
            return this.webPushConfigPromise;
        });
    }
    /**
     * Get VAPID public key from server
     * @returns {Promise<string>} VAPID public key
     */
    getVapidPublicKey() {
        return __awaiter(this, void 0, void 0, function* () {
            var _a;
            const config = yield this.getWebPushConfig();
            if (config.enabled && config.publicKey) {
                return config.publicKey;
            }
            const response = yield fetch(`${this.apiUrl}/web-push/vapid-public-key`, {
                method: 'GET',
                headers: { 'X-App-Id': this.appId },
            });
            if (!response.ok) {
                throw new Error(`Failed to get VAPID public key: ${response.statusText}`);
            }
            const data = yield response.json();
            return ((_a = data.data) === null || _a === void 0 ? void 0 : _a.publicKey) || data.publicKey;
        });
    }
    /**
     * Service worker URL with app ID and API URL in the query string, which the worker
     * reads to report notification clicks.
     */
    getServiceWorkerUrl() {
        const base = this.serviceWorkerPath;
        const sep = base.indexOf('?') === -1 ? '?' : '&';
        return `${base}${sep}appId=${encodeURIComponent(this.appId)}&apiUrl=${encodeURIComponent(this.apiUrl)}`;
    }
    /** Scope defaults to the worker's directory (e.g. /apps/tappd/ on Shopify). */
    getServiceWorkerScope() {
        if (this.serviceWorkerScope)
            return this.serviceWorkerScope;
        const path = this.serviceWorkerPath.split('?')[0];
        return path.substring(0, path.lastIndexOf('/') + 1) || '/';
    }
    /**
     * Find this SDK's existing service worker registration without registering one.
     * Never waits on navigator.serviceWorker.ready, which never settles on pages
     * outside the worker's scope.
     */
    getExistingServiceWorkerRegistration() {
        return __awaiter(this, void 0, void 0, function* () {
            if (this.serviceWorkerRegistration)
                return this.serviceWorkerRegistration;
            try {
                const scopeUrl = new URL(this.getServiceWorkerScope(), window.location.href).href;
                const registrations = yield navigator.serviceWorker.getRegistrations();
                const match = registrations.find((r) => r.scope === scopeUrl) || null;
                if (match)
                    this.serviceWorkerRegistration = match;
                return match;
            }
            catch (_a) {
                return null;
            }
        });
    }
    /** Register (or reuse) the service worker and wait until it is active. */
    ensureServiceWorkerRegistration() {
        return __awaiter(this, void 0, void 0, function* () {
            const registration = yield navigator.serviceWorker.register(this.getServiceWorkerUrl(), {
                scope: this.getServiceWorkerScope(),
            });
            this.serviceWorkerRegistration = registration;
            if (registration.active)
                return registration;
            const worker = registration.installing || registration.waiting;
            if (!worker)
                return registration;
            yield new Promise((resolve, reject) => {
                const timer = window.setTimeout(() => reject(new Error('Service worker did not activate')), 15000);
                worker.addEventListener('statechange', () => {
                    if (worker.state === 'activated') {
                        window.clearTimeout(timer);
                        resolve();
                    }
                    else if (worker.state === 'redundant') {
                        window.clearTimeout(timer);
                        reject(new Error('Service worker failed to install'));
                    }
                });
            });
            return registration;
        });
    }
    /**
     * True when the subscription was created with a different VAPID public key than the
     * app has now (keys regenerated). Pushes to it would be rejected by the push service.
     */
    subscriptionKeyMismatch(subscription, publicKey) {
        var _a;
        try {
            const current = (_a = subscription.options) === null || _a === void 0 ? void 0 : _a.applicationServerKey;
            if (!current || !publicKey)
                return false;
            const a = new Uint8Array(current);
            const b = this.urlBase64ToUint8Array(publicKey);
            if (a.length !== b.length)
                return true;
            for (let i = 0; i < a.length; i++)
                if (a[i] !== b[i])
                    return true;
            return false;
        }
        catch (_b) {
            return false;
        }
    }
    /** Who the subscription belongs to: identified customer if known, else anonymousId. */
    getPushIdentity() {
        const identity = { anonymousId: this.anonymousId };
        const externalId = this.getExternalId();
        if (externalId)
            identity.external_id = externalId;
        return identity;
    }
    sendSubscriptionToServer(subscription) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a, _b;
            const json = subscription.toJSON();
            yield this.post('/web-push/subscribe', Object.assign(Object.assign({}, this.getPushIdentity()), { subscription: {
                    endpoint: subscription.endpoint,
                    keys: {
                        p256dh: ((_a = json.keys) === null || _a === void 0 ? void 0 : _a.p256dh) || this.arrayBufferToBase64(subscription.getKey('p256dh')),
                        auth: ((_b = json.keys) === null || _b === void 0 ? void 0 : _b.auth) || this.arrayBufferToBase64(subscription.getKey('auth')),
                    },
                }, osName: this.detectBrowserName(), metadata: { userAgent: navigator.userAgent } }));
            // The browser replaced the subscription (e.g. site data cleared): retire the old one.
            const previous = this.getStoredPushEndpoint();
            this.setStoredPushEndpoint(subscription.endpoint);
            if (previous && previous !== subscription.endpoint) {
                yield this.reportPushEndpointRemoved(previous);
            }
        });
    }
    detectBrowserName() {
        const ua = navigator.userAgent;
        if (/Edg\//.test(ua))
            return 'Edge';
        if (/OPR\//.test(ua))
            return 'Opera';
        if (/Firefox\//.test(ua))
            return 'Firefox';
        if (/Chrome\//.test(ua))
            return 'Chrome';
        if (/Safari\//.test(ua))
            return 'Safari';
        return 'Web';
    }
    /**
     * Check if user is subscribed to push notifications
     * @returns {Promise<boolean>} True if subscribed
     */
    isSubscribed() {
        return __awaiter(this, void 0, void 0, function* () {
            var _a;
            if (!this.running)
                return false;
            try {
                if (!this.isPushSupported()) {
                    this.log('Push notifications are not supported in this browser');
                    return false;
                }
                const registration = yield this.getExistingServiceWorkerRegistration();
                if (!registration)
                    return false;
                const subscription = yield registration.pushManager.getSubscription();
                if (!subscription)
                    return false;
                const response = yield fetch(`${this.apiUrl}/web-push/subscription-status?endpoint=${encodeURIComponent(subscription.endpoint)}`, { method: 'GET', headers: { 'X-App-Id': this.appId } });
                if (!response.ok)
                    return false;
                const data = yield response.json();
                return ((_a = data.data) === null || _a === void 0 ? void 0 : _a.subscribed) === true;
            }
            catch (error) {
                this.log('Error checking subscription status:', error);
                return false;
            }
        });
    }
    /**
     * Subscribe to push notifications. Asks for browser permission if not granted yet,
     * so call it from a user action (click) — Safari and Firefox require one.
     * @param {PushSubscriptionOptions} options - Optional subscription options
     * @returns {Promise<PushSubscription>} Push subscription object
     */
    subscribeToPush(options) {
        return __awaiter(this, void 0, void 0, function* () {
            if (!this.running) {
                throw new Error('Tracking consent has not been given (call setConsent(true) first)');
            }
            try {
                if (!this.isPushSupported()) {
                    throw new Error('Push notifications are not supported in this browser');
                }
                const permission = Notification.permission === 'granted' ? 'granted' : yield Notification.requestPermission();
                if (permission !== 'granted') {
                    throw new Error('Notification permission denied');
                }
                const registration = yield this.ensureServiceWorkerRegistration();
                const vapidPublicKey = yield this.getVapidPublicKey();
                let subscription = yield registration.pushManager.getSubscription();
                if (subscription && this.subscriptionKeyMismatch(subscription, vapidPublicKey)) {
                    // The app's keys changed: the browser won't subscribe with a new key while the
                    // old subscription exists, and the old one can no longer receive pushes.
                    const oldEndpoint = subscription.endpoint;
                    yield subscription.unsubscribe().catch(() => false);
                    yield this.reportPushEndpointRemoved(oldEndpoint);
                    subscription = null;
                }
                if (!subscription) {
                    const applicationServerKey = this.urlBase64ToUint8Array(vapidPublicKey);
                    subscription = yield registration.pushManager.subscribe(Object.assign({ userVisibleOnly: true, applicationServerKey: applicationServerKey.buffer }, options));
                }
                this.pushSubscription = subscription;
                yield this.sendSubscriptionToServer(subscription);
                this.setPushOptedOut(false);
                this.log('[Tappd SDK] Successfully subscribed to push notifications');
                return subscription;
            }
            catch (error) {
                this.log('Error subscribing to push:', error);
                throw error;
            }
        });
    }
    /**
     * Re-send an existing subscription so it is linked to the current identity
     * (called after identify() and once per page load when permission is granted).
     */
    syncPushSubscription() {
        return __awaiter(this, void 0, void 0, function* () {
            try {
                if (!this.isPushSupported() || Notification.permission !== 'granted')
                    return;
                if (this.isPushOptedOut())
                    return; // they unsubscribed; only a prompt click re-subscribes
                const config = yield this.getWebPushConfig();
                if (!config.enabled)
                    return;
                const registration = yield this.getExistingServiceWorkerRegistration();
                const subscription = registration ? yield registration.pushManager.getSubscription() : null;
                if (subscription && this.subscriptionKeyMismatch(subscription, config.publicKey)) {
                    // Keys were regenerated in the dashboard: replace the subscription silently.
                    yield this.subscribeToPush();
                    return;
                }
                if (subscription) {
                    this.pushSubscription = subscription;
                    // Once per tab session per identity: avoids a write on every page view.
                    const syncKey = `${subscription.endpoint}|${this.getExternalId() || this.anonymousId}`;
                    let alreadySynced = false;
                    try {
                        alreadySynced = sessionStorage.getItem('_tappd_push_synced') === syncKey;
                    }
                    catch (_a) {
                        // sessionStorage not available
                    }
                    if (alreadySynced)
                        return;
                    yield this.sendSubscriptionToServer(subscription);
                    try {
                        sessionStorage.setItem('_tappd_push_synced', syncKey);
                    }
                    catch (_b) {
                        // sessionStorage not available
                    }
                }
                else {
                    // Permission granted earlier but the subscription is gone (cleared site data,
                    // new worker path): subscribe again silently — no prompt is shown.
                    yield this.subscribeToPush();
                }
            }
            catch (error) {
                this.log('Error syncing push subscription:', error);
            }
        });
    }
    /**
     * Unsubscribe from push notifications
     * @returns {Promise<void>}
     */
    unsubscribeFromPush() {
        return __awaiter(this, void 0, void 0, function* () {
            try {
                const registration = yield this.getExistingServiceWorkerRegistration();
                const subscription = registration ? yield registration.pushManager.getSubscription() : null;
                if (subscription) {
                    const json = subscription.toJSON();
                    yield subscription.unsubscribe();
                    try {
                        yield this.post('/web-push/unsubscribe', {
                            subscription: { endpoint: subscription.endpoint, keys: json.keys },
                        });
                    }
                    catch (error) {
                        this.log('Error notifying server of unsubscribe:', error);
                    }
                    this.pushSubscription = null;
                    this.setStoredPushEndpoint(null);
                    this.setPushOptedOut(true);
                    this.log('[Tappd SDK] Successfully unsubscribed from push notifications');
                }
            }
            catch (error) {
                this.log('Error unsubscribing from push:', error);
                throw error;
            }
        });
    }
    /**
     * On page load: keep an existing subscription linked, or schedule the opt-in prompt
     * when the dashboard has auto-prompt turned on.
     */
    initializeWebPush() {
        return __awaiter(this, void 0, void 0, function* () {
            if (!this.isPushSupported())
                return;
            const config = yield this.getWebPushConfig();
            if (!config.enabled) {
                this.log('[Tappd SDK] Web push is not enabled for this app');
                return;
            }
            // Notifications were turned off (or reset) in browser settings since this visitor
            // subscribed: the subscription no longer works, so remove it from their profile.
            const storedEndpoint = this.getStoredPushEndpoint();
            if (storedEndpoint && Notification.permission !== 'granted') {
                this.setStoredPushEndpoint(null);
                try {
                    sessionStorage.removeItem('_tappd_push_synced');
                }
                catch (_a) {
                    // sessionStorage not available
                }
                yield this.reportPushEndpointRemoved(storedEndpoint);
            }
            const permission = Notification.permission;
            if (permission === 'granted' && !this.isPushOptedOut()) {
                yield this.syncPushSubscription();
                return;
            }
            // Ask again when: never asked ('default'), unsubscribed with permission still
            // granted (opted out), or blocked in browser settings ('denied': the browser won't
            // show its dialog again, so the popup explains how to re-enable instead).
            if (!this.autoPromptPush)
                return;
            const prompt = config.prompt;
            // 'custom': the site shows the prompt from its own button via showPermissionPrompt().
            if (!prompt || !prompt.enabled || !prompt.autoPrompt || prompt.type === 'custom') {
                this.log('[Tappd SDK] Web push auto-prompt is off; call showPermissionPrompt() to ask');
                return;
            }
            if (this.isPushPromptSnoozed())
                return;
            if (permission === 'denied') {
                const delayMs = Math.max(0, Number(prompt.delaySeconds) || 0) * 1000;
                window.setTimeout(() => {
                    if (Notification.permission === 'denied')
                        this.showBlockedPrompt(config);
                }, delayMs);
                return;
            }
            // Register the worker before asking: if it can't be served on this site, push can't
            // work, so don't ask for a permission we couldn't use. Registering needs no permission,
            // and doing it now keeps the click → permission dialog path fast (Safari needs that).
            try {
                yield this.ensureServiceWorkerRegistration();
            }
            catch (error) {
                console.warn(`[Tappd SDK] Web push prompt skipped: service worker ${this.serviceWorkerPath} could not be registered.`, error);
                return;
            }
            const delayMs = Math.max(0, Number(prompt.delaySeconds) || 0) * 1000;
            window.setTimeout(() => {
                if (Notification.permission === 'denied')
                    return;
                if (Notification.permission === 'granted' && !this.isPushOptedOut())
                    return;
                this.showPermissionPrompt(prompt.type).catch(() => { });
            }, delayMs);
        });
    }
    isPushPromptSnoozed() {
        try {
            const at = Number(localStorage.getItem(TappdSDK.PUSH_PROMPT_DISMISSED_KEY) || 0);
            return at > 0 && Date.now() - at < TappdSDK.PUSH_PROMPT_SNOOZE_MS;
        }
        catch (_a) {
            return false;
        }
    }
    snoozePushPrompt() {
        try {
            localStorage.setItem(TappdSDK.PUSH_PROMPT_DISMISSED_KEY, String(Date.now()));
        }
        catch (_a) {
            // localStorage not available
        }
    }
    /**
     * Show permission prompt (slidedown, bell, or native). Uses the copy and position
     * configured in the dashboard.
     * @param {string} type - Prompt type: 'slidedown', 'bell', or 'native'
     */
    showPermissionPrompt() {
        return __awaiter(this, arguments, void 0, function* (type = 'slidedown') {
            if (!this.running) {
                this.log('[Tappd SDK] Push prompt skipped — no tracking consent');
                return;
            }
            try {
                if (!this.isPushSupported()) {
                    this.log('Push notifications are not supported in this browser');
                    return;
                }
                if (Notification.permission === 'denied') {
                    // The browser won't ask again; explain how to turn notifications back on.
                    this.showBlockedPrompt(yield this.getWebPushConfig());
                    return;
                }
                if (yield this.isSubscribed()) {
                    this.log('[Tappd SDK] User is already subscribed to push notifications');
                    return;
                }
                const config = yield this.getWebPushConfig();
                if (type === 'native') {
                    yield this.subscribeToPush();
                    return;
                }
                if (type === 'bell') {
                    this.showBellPrompt(config);
                }
                else {
                    this.showSlidedownPrompt(config);
                }
            }
            catch (error) {
                this.log('Error showing permission prompt:', error);
                throw error;
            }
        });
    }
    /**
     * Hide permission prompt
     */
    hidePermissionPrompt() {
        if (this.promptElement) {
            this.promptElement.remove();
            this.promptElement = null;
        }
    }
    /**
     * Show slidedown prompt
     */
    showSlidedownPrompt(config) {
        var _a;
        this.hidePermissionPrompt();
        const copy = ((_a = config.prompt) === null || _a === void 0 ? void 0 : _a.slidedown) || {};
        const siteName = config.siteName;
        const prompt = document.createElement('div');
        prompt.id = 'tappd-slidedown-prompt';
        prompt.setAttribute('role', 'dialog');
        prompt.setAttribute('aria-live', 'polite');
        prompt.style.cssText = `
      position: fixed;
      top: 16px;
      left: 50%;
      transform: translateX(-50%);
      width: calc(100% - 32px);
      max-width: 440px;
      box-sizing: border-box;
      background: #fff;
      border: 1px solid #e5e7eb;
      border-radius: 12px;
      padding: 16px;
      box-shadow: 0 10px 30px rgba(0, 0, 0, 0.15);
      z-index: 2147483000;
      display: flex;
      align-items: flex-start;
      gap: 12px;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    `;
        if (config.icon) {
            const icon = document.createElement('img');
            icon.src = config.icon;
            icon.alt = '';
            icon.style.cssText = 'width: 40px; height: 40px; border-radius: 8px; object-fit: cover; flex-shrink: 0;';
            prompt.appendChild(icon);
        }
        const body = document.createElement('div');
        body.style.cssText = 'flex: 1; min-width: 0;';
        const message = document.createElement('div');
        message.textContent =
            copy.actionMessage ||
                (siteName
                    ? `${siteName} would like to send you notifications about offers and updates.`
                    : "We'd like to send you notifications about offers and updates.");
        message.style.cssText = 'font-size: 14px; line-height: 1.4; color: #111827;';
        body.appendChild(message);
        const buttonContainer = document.createElement('div');
        buttonContainer.style.cssText = 'display: flex; justify-content: flex-end; gap: 8px; margin-top: 12px;';
        const cancelButton = document.createElement('button');
        cancelButton.type = 'button';
        cancelButton.textContent = copy.cancelButton || 'Not now';
        cancelButton.style.cssText = `
      padding: 8px 14px;
      background: transparent;
      color: #374151;
      border: none;
      border-radius: 6px;
      cursor: pointer;
      font-size: 14px;
    `;
        cancelButton.onclick = () => {
            this.snoozePushPrompt();
            this.hidePermissionPrompt();
        };
        const allowButton = document.createElement('button');
        allowButton.type = 'button';
        allowButton.textContent = copy.acceptButton || 'Allow';
        allowButton.style.cssText = `
      padding: 8px 16px;
      background: #111827;
      color: #fff;
      border: none;
      border-radius: 6px;
      cursor: pointer;
      font-size: 14px;
      font-weight: 600;
    `;
        allowButton.onclick = () => __awaiter(this, void 0, void 0, function* () {
            this.hidePermissionPrompt();
            try {
                yield this.subscribeToPush();
            }
            catch (error) {
                if (Notification.permission === 'default')
                    this.snoozePushPrompt();
                this.log('Error subscribing:', error);
            }
        });
        buttonContainer.appendChild(cancelButton);
        buttonContainer.appendChild(allowButton);
        body.appendChild(buttonContainer);
        prompt.appendChild(body);
        document.body.appendChild(prompt);
        this.promptElement = prompt;
    }
    /**
     * Popup for visitors who blocked notifications: the browser won't show its permission
     * dialog again, so explain how to allow them from the site settings.
     */
    showBlockedPrompt(config) {
        this.hidePermissionPrompt();
        const siteName = config.siteName;
        const prompt = document.createElement('div');
        prompt.id = 'tappd-blocked-prompt';
        prompt.setAttribute('role', 'dialog');
        prompt.setAttribute('aria-live', 'polite');
        prompt.style.cssText = `
      position: fixed;
      top: 16px;
      left: 50%;
      transform: translateX(-50%);
      width: calc(100% - 32px);
      max-width: 440px;
      box-sizing: border-box;
      background: #fff;
      border: 1px solid #e5e7eb;
      border-radius: 12px;
      padding: 16px;
      box-shadow: 0 10px 30px rgba(0, 0, 0, 0.15);
      z-index: 2147483000;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    `;
        const title = document.createElement('div');
        title.textContent = siteName ? `Notifications from ${siteName} are blocked` : 'Notifications are blocked';
        title.style.cssText = 'font-size: 14px; font-weight: 600; color: #111827;';
        const message = document.createElement('div');
        message.textContent =
            'To get offers and updates, click the icon at the left of the address bar, open the site settings and set Notifications to Allow. Then reload this page.';
        message.style.cssText = 'margin-top: 6px; font-size: 13px; line-height: 1.45; color: #374151;';
        const buttonContainer = document.createElement('div');
        buttonContainer.style.cssText = 'display: flex; justify-content: flex-end; margin-top: 12px;';
        const okButton = document.createElement('button');
        okButton.type = 'button';
        okButton.textContent = 'Got it';
        okButton.style.cssText = `
      padding: 8px 16px;
      background: #111827;
      color: #fff;
      border: none;
      border-radius: 6px;
      cursor: pointer;
      font-size: 14px;
      font-weight: 600;
    `;
        okButton.onclick = () => {
            this.snoozePushPrompt();
            this.hidePermissionPrompt();
        };
        buttonContainer.appendChild(okButton);
        prompt.appendChild(title);
        prompt.appendChild(message);
        prompt.appendChild(buttonContainer);
        document.body.appendChild(prompt);
        this.promptElement = prompt;
    }
    /**
     * Show bell prompt (persistent widget)
     */
    showBellPrompt(config) {
        var _a, _b;
        this.hidePermissionPrompt();
        const bellConfig = ((_a = config.prompt) === null || _a === void 0 ? void 0 : _a.bell) || {};
        const side = bellConfig.position === 'bottom-left' ? 'left' : 'right';
        const color = ((_b = bellConfig.colors) === null || _b === void 0 ? void 0 : _b.bell) || '#111827';
        const bell = document.createElement('button');
        bell.type = 'button';
        bell.id = 'tappd-bell-prompt';
        bell.title = bellConfig.text || 'Subscribe to notifications';
        bell.setAttribute('aria-label', bell.title);
        bell.style.cssText = `
      position: fixed;
      bottom: 20px;
      ${side}: 20px;
      width: 56px;
      height: 56px;
      padding: 0;
      background: ${color};
      color: #fff;
      border: none;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.2);
      z-index: 2147483000;
      transition: transform 0.2s;
    `;
        bell.innerHTML =
            '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>';
        bell.onmouseenter = () => {
            bell.style.transform = 'scale(1.08)';
        };
        bell.onmouseleave = () => {
            bell.style.transform = 'scale(1)';
        };
        bell.onclick = () => __awaiter(this, void 0, void 0, function* () {
            this.hidePermissionPrompt();
            try {
                yield this.subscribeToPush();
            }
            catch (error) {
                this.log('Error subscribing:', error);
            }
        });
        document.body.appendChild(bell);
        this.promptElement = bell;
    }
    /**
     * Open the workspace preference center for the identified customer.
     * Requests a signed URL from the SDK API and opens it in a new tab / same window.
     */
    openPreferenceCenter() {
        return __awaiter(this, arguments, void 0, function* (options = {}) {
            var _a;
            const externalId = this.getExternalId();
            if (!externalId) {
                throw new Error('Customer must be identified before opening preference center');
            }
            const res = yield this.post('/preference-center/open', {
                external_id: externalId,
                preferenceCenterId: options.preferenceCenterId || undefined,
            });
            const url = (_a = res === null || res === void 0 ? void 0 : res.data) === null || _a === void 0 ? void 0 : _a.url;
            if (!url) {
                throw new Error((res === null || res === void 0 ? void 0 : res.error) || 'Failed to open preference center');
            }
            const target = options.target || '_blank';
            if (typeof window !== 'undefined') {
                window.open(url, target, 'noopener,noreferrer');
            }
            return url;
        });
    }
    /**
     * Convert URL-safe base64 to Uint8Array
     */
    urlBase64ToUint8Array(base64String) {
        const padding = '='.repeat((4 - base64String.length % 4) % 4);
        const base64 = (base64String + padding)
            .replace(/\-/g, '+')
            .replace(/_/g, '/');
        const rawData = window.atob(base64);
        const outputArray = new Uint8Array(rawData.length);
        for (let i = 0; i < rawData.length; ++i) {
            outputArray[i] = rawData.charCodeAt(i);
        }
        return outputArray;
    }
    /**
     * Convert ArrayBuffer to base64
     */
    arrayBufferToBase64(buffer) {
        const bytes = new Uint8Array(buffer);
        let binary = '';
        for (let i = 0; i < bytes.byteLength; i++) {
            binary += String.fromCharCode(bytes[i]);
        }
        return window.btoa(binary);
    }
    /**
     * Get banners for a selector and auto-render them
     * @param selector - CSS selector or data attribute selector
     * @param options - Optional configuration
     * @returns Promise<Banner[]> - Array of banner data (for custom rendering)
     */
    getBanners(selector_1) {
        return __awaiter(this, arguments, void 0, function* (selector, options = {}) {
            const autoRender = options.autoRender !== false; // Default to true
            if (!this.running)
                return [];
            try {
                // Fetch banners from API, then apply the page rules / visitor type / browser history
                // hints the api-sdk sends (banners without hints pass, as before)
                const banners = this.filterInlineBanners(yield this.fetchBannersFromAPI(selector));
                if (autoRender) {
                    // Auto-render banners
                    for (const bannerData of banners) {
                        yield this.renderBanner(bannerData, selector);
                    }
                }
                return banners;
            }
            catch (error) {
                this.log('[Tappd SDK] Get banners error:', error);
                throw error;
            }
        });
    }
    /** Client-side checks for inline banners: page rules, new / returning, oncePerVisitor / stopAfterClick. */
    filterInlineBanners(list) {
        if (typeof window === 'undefined' || !Array.isArray(list))
            return list;
        const needsCheck = (raw) => {
            var _a, _b, _c, _d, _e;
            const h = hintsOf(raw);
            return Boolean(((_b = (_a = h.targeting) === null || _a === void 0 ? void 0 : _a.urlRules) === null || _b === void 0 ? void 0 : _b.length) || (((_c = h.targeting) === null || _c === void 0 ? void 0 : _c.visitors) && h.targeting.visitors !== 'all')
                || ((_d = h.frequency) === null || _d === void 0 ? void 0 : _d.oncePerVisitor) || ((_e = h.frequency) === null || _e === void 0 ? void 0 : _e.stopAfterClick));
        };
        if (!list.some(needsCheck))
            return list;
        const state = this.getPopupState();
        const visit = state.currentVisit();
        const history = state.history();
        return list.filter((raw) => {
            var _a;
            return !needsCheck(raw) || isInlineEligible(String(((_a = raw === null || raw === void 0 ? void 0 : raw.banner) === null || _a === void 0 ? void 0 : _a._id) || ''), hintsOf(raw), {
                url: window.location.href,
                isNewVisitor: visit.isNew,
                history,
            });
        });
    }
    /** Remembers an inline banner view / click for oncePerVisitor and stopAfterClick. */
    rememberInlineBanner(raw, what) {
        var _a;
        const f = hintsOf(raw).frequency;
        const id = ((_a = raw === null || raw === void 0 ? void 0 : raw.banner) === null || _a === void 0 ? void 0 : _a._id) ? String(raw.banner._id) : '';
        if (!id || typeof window === 'undefined' || !((f === null || f === void 0 ? void 0 : f.oncePerVisitor) || (f === null || f === void 0 ? void 0 : f.stopAfterClick)))
            return;
        this.getPopupState().updateHistory(id, (h) => (what === 'view' ? withView(h, Date.now()) : Object.assign(Object.assign({}, (h || {})), { clickedAt: Date.now() })));
    }
    /**
     * Fetch banners from API
     */
    fetchBannersFromAPI(selector) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a;
            const userId = this.currentUserId || this.anonymousId;
            const externalId = this.getExternalId();
            const params = { selector };
            if (userId)
                params.userId = userId;
            if (externalId)
                params.externalId = externalId;
            const queryString = new URLSearchParams(params).toString();
            const url = `${this.apiUrl}/banners?${queryString}`;
            const response = yield fetch(url, {
                method: 'GET',
                headers: {
                    'Content-Type': 'application/json',
                    'X-App-Id': this.appId,
                },
            });
            if (!response.ok) {
                throw new Error(`Failed to fetch banners: ${response.statusText}`);
            }
            const result = yield response.json();
            return ((_a = result.data) === null || _a === void 0 ? void 0 : _a.banners) || [];
        });
    }
    /**
     * Render a banner in the DOM
     */
    renderBanner(bannerData, selector) {
        return __awaiter(this, void 0, void 0, function* () {
            const { banner, variant } = bannerData;
            // Find target element
            let targetElement = null;
            // Try CSS selector first
            if (selector.startsWith('#') || selector.startsWith('.') || selector.includes(' ')) {
                targetElement = document.querySelector(selector);
            }
            else {
                // Try data attribute
                const dataAttrMatch = selector.match(/^data-([\w-]+)(?:="([^"]+)")?$/);
                if (dataAttrMatch) {
                    const attrName = dataAttrMatch[1];
                    const attrValue = dataAttrMatch[2];
                    if (attrValue) {
                        targetElement = document.querySelector(`[data-${attrName}="${attrValue}"]`);
                    }
                    else {
                        targetElement = document.querySelector(`[data-${attrName}]`);
                    }
                }
                else {
                    // Fallback to querySelector
                    targetElement = document.querySelector(selector);
                }
            }
            if (!targetElement) {
                this.log(`[Tappd SDK] Banner placement element not found: ${selector}`);
                return;
            }
            // Check if banner already rendered
            const existingBanner = this.renderedBanners.get(banner._id);
            if (existingBanner) {
                this.log(`[Tappd SDK] Banner already rendered: ${banner._id}`);
                return;
            }
            // Create banner element (shared with floating popups)
            const config = variant.config || {};
            const built = this.buildBannerContent(banner, variant, {
                onCta: (cta) => __awaiter(this, void 0, void 0, function* () {
                    this.rememberInlineBanner(bannerData, 'click');
                    const stored = this.renderedBanners.get(banner._id);
                    if (stored) {
                        yield this.trackBannerClick(banner._id, stored.displayId);
                    }
                    if (cta.action === 'link' && cta.link) {
                        window.location.href = cta.link;
                    }
                    else if (cta.action === 'close') {
                        yield this.dismissBannerElement(banner._id);
                    }
                }),
                onClose: config.dismissible && config.closeButton !== false
                    ? () => { this.dismissBannerElement(banner._id); }
                    : null,
                closeLabel: 'Dismiss',
            });
            const bannerEl = built.element;
            bannerEl.id = `tappd-banner-${banner._id}`;
            const applyResponsive = built.applyResponsive;
            // Add animation
            const reduceMotion = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            const animation = reduceMotion ? 'none' : (config.animation || 'fade');
            if (animation === 'fade') {
                bannerEl.style.opacity = '0';
                bannerEl.style.transition = 'opacity 0.3s ease-out';
                setTimeout(() => {
                    bannerEl.style.opacity = '1';
                }, 10);
            }
            else if (animation === 'slide') {
                bannerEl.style.transform = 'translateY(-100%)';
                bannerEl.style.transition = 'transform 0.3s ease-out';
                setTimeout(() => {
                    bannerEl.style.transform = 'translateY(0)';
                }, 10);
            }
            // Append to container
            targetElement.appendChild(bannerEl);
            if (applyResponsive) {
                const run = applyResponsive;
                run();
                if (typeof ResizeObserver !== 'undefined') {
                    const ro = new ResizeObserver(() => {
                        if (!bannerEl.isConnected)
                            return ro.disconnect();
                        run();
                    });
                    ro.observe(bannerEl);
                }
            }
            // Track display and store displayId
            this.rememberInlineBanner(bannerData, 'view');
            const displayId = yield this.trackBannerDisplay(banner._id, variant._id, selector);
            this.renderedBanners.set(banner._id, { displayId, element: bannerEl });
            // Auto-hide if configured
            if (config.autoHide && config.autoHideDelay) {
                setTimeout(() => {
                    this.dismissBannerElement(banner._id);
                }, config.autoHideDelay);
            }
        });
    }
    /**
     * Builds a banner's content (text, image, CTA and optional close button) from its variant.
     * Shared by inline banners and floating popups so both look the same.
     */
    buildBannerContent(banner, variant, opts) {
        // The eight designed styles share one renderer with the editor preview (bannerStyles.ts).
        const style = bannerStyleOf(variant && variant.design);
        if (style) {
            const styled = renderStyledBanner(style, variant, {
                idPrefix: String(banner && banner._id ? banner._id : 'banner'),
                onCta: opts.onCta,
                onClose: opts.onClose,
                closeLabel: opts.closeLabel,
                siteFonts: this.siteFonts(),
                getCart: () => this.getCartTotal(),
            });
            return { element: styled.element, titleEl: styled.titleEl, applyResponsive: styled.applyResponsive };
        }
        // Older layouts (bar, stacked, split, image behind text)
        ensureBannerStyles();
        const bannerEl = document.createElement('div');
        bannerEl.className = 'tappd-banner';
        // Store themes style every h3, p, button, img and empty div on the page (Dawn colours headings
        // and hides empty divs, which removed the background image). Reset the banner and each of its
        // parts first, so it shows only its own styles and matches the editor preview.
        bannerEl.style.setProperty('all', 'initial');
        const make = (tag) => {
            const el = document.createElement(tag);
            el.style.setProperty('all', 'unset');
            el.style.display = tag === 'button' ? 'inline-block' : 'block';
            el.style.boxSizing = 'border-box';
            // Browsers clip image content to the image box by default; `all: unset` drops that.
            if (tag === 'img')
                el.style.overflow = 'hidden';
            return el;
        };
        const design = variant.design || {};
        const content = variant.content || {};
        const fontSize = design.fontSize || '16px';
        const padding = design.padding || '16px';
        // Layouts: horizontal (bar, the default), vertical (stacked), split (image fills one side),
        // background (image behind the text). Anything else falls back to the bar.
        const layout = ['vertical', 'split', 'background'].includes(design.layout) ? design.layout : 'horizontal';
        const align = design.textAlign === 'center' ? 'center' : design.textAlign === 'left' ? 'left' : (layout === 'vertical' || layout === 'background' ? 'center' : 'left');
        const imageRight = design.imagePosition === 'right';
        const hasImage = !!content.imageUrl;
        bannerEl.style.backgroundColor = design.backgroundColor || '#ffffff';
        bannerEl.style.color = design.textColor || '#000000';
        bannerEl.style.setProperty('--tappd-banner-text', design.textColor || '#000000');
        bannerEl.style.margin = design.margin || '0';
        bannerEl.style.borderRadius = design.borderRadius || '4px';
        bannerEl.style.fontFamily = design.fontFamily || 'Arial, sans-serif';
        bannerEl.style.fontSize = fontSize;
        bannerEl.style.width = '100%';
        bannerEl.style.boxSizing = 'border-box';
        bannerEl.style.position = 'relative';
        bannerEl.style.overflow = layout === 'horizontal' ? '' : 'hidden';
        // Text block
        let titleEl = null;
        const textContainer = make('div');
        if (content.title) {
            const title = make('h3');
            title.id = `tappd-banner-title-${banner._id}`;
            title.textContent = content.title;
            titleEl = title;
            title.style.margin = '0 0 8px 0';
            title.style.fontSize = layout === 'horizontal' ? fontSize : `calc(${fontSize} * 1.25)`;
            title.style.fontWeight = 'bold';
            textContainer.appendChild(title);
        }
        if (content.message) {
            const message = make('p');
            message.textContent = content.message;
            message.style.margin = '0';
            textContainer.appendChild(message);
        }
        // CTA button
        let ctaButton = null;
        if (content.cta && content.cta.text) {
            ctaButton = make('button');
            ctaButton.type = 'button';
            ctaButton.className = 'tappd-banner-cta';
            ctaButton.textContent = content.cta.text;
            ctaButton.style.backgroundColor = design.ctaBackgroundColor || '#007bff';
            ctaButton.style.color = design.ctaTextColor || '#ffffff';
            ctaButton.style.border = 'none';
            ctaButton.style.padding = '8px 16px';
            ctaButton.style.borderRadius = '4px';
            ctaButton.style.cursor = 'pointer';
            ctaButton.style.fontSize = fontSize;
            ctaButton.style.textAlign = 'center';
            ctaButton.addEventListener('click', () => {
                opts.onCta(content.cta);
            });
        }
        const makeImage = () => {
            const img = make('img');
            img.src = content.imageUrl;
            img.alt = content.title || '';
            img.style.display = 'block';
            return img;
        };
        // Re-applied when the spot changes size, so split banners stack on narrow screens.
        let applyResponsive = null;
        if (layout === 'horizontal') {
            bannerEl.style.padding = padding;
            bannerEl.style.display = 'flex';
            bannerEl.style.alignItems = 'center';
            bannerEl.style.justifyContent = 'space-between';
            const contentContainer = make('div');
            contentContainer.style.display = 'flex';
            contentContainer.style.alignItems = 'center';
            contentContainer.style.flex = '1';
            contentContainer.style.gap = '16px';
            if (hasImage) {
                const img = makeImage();
                img.style.maxHeight = '60px';
                img.style.maxWidth = '100px';
                img.style.objectFit = 'contain';
                contentContainer.appendChild(img);
            }
            textContainer.style.flex = '1';
            contentContainer.appendChild(textContainer);
            if (ctaButton) {
                ctaButton.style.marginLeft = '16px';
                contentContainer.appendChild(ctaButton);
            }
            bannerEl.appendChild(contentContainer);
            // On narrow spots (phones) let the button drop to its own line instead of squeezing the text.
            const cta = ctaButton;
            applyResponsive = () => {
                const narrow = bannerEl.clientWidth > 0 && bannerEl.clientWidth < 480;
                contentContainer.style.flexWrap = narrow ? 'wrap' : '';
                textContainer.style.flex = narrow ? '1 1 160px' : '1';
                if (cta)
                    cta.style.marginLeft = narrow ? '0' : '16px';
            };
        }
        else if (layout === 'vertical') {
            bannerEl.style.padding = padding;
            bannerEl.style.display = 'flex';
            bannerEl.style.flexDirection = 'column';
            bannerEl.style.alignItems = align === 'center' ? 'center' : 'flex-start';
            bannerEl.style.textAlign = align;
            bannerEl.style.gap = '12px';
            if (hasImage) {
                const img = makeImage();
                img.style.maxWidth = '100%';
                img.style.maxHeight = '160px';
                img.style.objectFit = 'contain';
                bannerEl.appendChild(img);
            }
            bannerEl.appendChild(textContainer);
            if (ctaButton)
                bannerEl.appendChild(ctaButton);
        }
        else if (layout === 'split') {
            bannerEl.style.display = 'flex';
            bannerEl.style.alignItems = 'stretch';
            const body = make('div');
            body.style.flex = '1';
            body.style.padding = padding;
            body.style.display = 'flex';
            body.style.flexDirection = 'column';
            body.style.justifyContent = 'center';
            body.style.alignItems = align === 'center' ? 'center' : 'flex-start';
            body.style.textAlign = align;
            body.style.gap = '12px';
            body.appendChild(textContainer);
            if (ctaButton)
                body.appendChild(ctaButton);
            // The image fills its side and is cropped to fit; the text decides the height (at least 160px).
            let media = null;
            if (hasImage) {
                media = make('div');
                media.style.position = 'relative';
                media.style.minHeight = '160px';
                media.style.flexShrink = '0';
                media.style.overflow = 'hidden';
                const img = makeImage();
                img.style.position = 'absolute';
                img.style.inset = '0';
                img.style.width = '100%';
                img.style.height = '100%';
                img.style.objectFit = 'cover';
                media.appendChild(img);
                bannerEl.appendChild(media);
            }
            bannerEl.appendChild(body);
            applyResponsive = () => {
                const narrow = bannerEl.clientWidth > 0 && bannerEl.clientWidth < 560;
                bannerEl.style.flexDirection = narrow ? 'column' : (imageRight ? 'row-reverse' : 'row');
                if (media) {
                    media.style.width = narrow ? '100%' : '40%';
                    media.style.height = narrow ? '160px' : '';
                }
            };
        }
        else {
            // background: the image covers the banner, tinted with the background color so text stays readable
            bannerEl.style.padding = `calc(${padding} * 2) ${padding}`;
            bannerEl.style.minHeight = '160px';
            bannerEl.style.display = 'flex';
            bannerEl.style.flexDirection = 'column';
            bannerEl.style.justifyContent = 'center';
            bannerEl.style.alignItems = align === 'center' ? 'center' : 'flex-start';
            bannerEl.style.textAlign = align;
            bannerEl.style.gap = '12px';
            if (hasImage) {
                const bg = make('div');
                bg.style.position = 'absolute';
                bg.style.inset = '0';
                bg.style.backgroundImage = `url("${String(content.imageUrl).replace(/"/g, '%22')}")`;
                bg.style.backgroundSize = 'cover';
                bg.style.backgroundPosition = 'center';
                const tint = make('div');
                tint.style.position = 'absolute';
                tint.style.inset = '0';
                tint.style.backgroundColor = design.backgroundColor || '#000000';
                const opacity = Number(design.overlayOpacity);
                tint.style.opacity = String(Number.isFinite(opacity) ? Math.min(90, Math.max(0, opacity)) / 100 : 0.5);
                bannerEl.appendChild(bg);
                bannerEl.appendChild(tint);
            }
            textContainer.style.position = 'relative';
            bannerEl.appendChild(textContainer);
            if (ctaButton) {
                ctaButton.style.position = 'relative';
                bannerEl.appendChild(ctaButton);
            }
        }
        // Add close button if dismissible
        if (opts.onClose) {
            const onClose = opts.onClose;
            const closeButton = make('button');
            closeButton.className = 'tappd-banner-close';
            closeButton.textContent = '×';
            closeButton.style.display = 'inline-flex';
            closeButton.style.alignItems = 'center';
            closeButton.style.justifyContent = 'center';
            closeButton.style.minWidth = '32px';
            closeButton.style.minHeight = '32px';
            closeButton.style.flexShrink = '0';
            closeButton.style.fontSize = '24px';
            closeButton.style.cursor = 'pointer';
            closeButton.style.padding = '0';
            closeButton.style.color = design.textColor || '#000000';
            if (layout === 'horizontal') {
                closeButton.style.marginLeft = '8px';
                closeButton.style.lineHeight = '1';
            }
            else {
                closeButton.style.position = 'absolute';
                closeButton.style.top = '4px';
                closeButton.style.right = '4px';
                closeButton.style.lineHeight = '1';
                closeButton.style.zIndex = '1';
            }
            closeButton.type = 'button';
            closeButton.setAttribute('aria-label', opts.closeLabel || 'Dismiss');
            closeButton.addEventListener('click', () => {
                onClose();
            });
            bannerEl.appendChild(closeButton);
        }
        return { element: bannerEl, titleEl, applyResponsive };
    }
    /** The site's body and heading fonts, for banners set to use the site's fonts. */
    siteFonts() {
        if (typeof document === 'undefined' || !document.body)
            return null;
        try {
            const body = getComputedStyle(document.body).fontFamily;
            let heading = '';
            const candidates = document.querySelectorAll('h1, h2, .h1, .h2');
            for (let i = 0; i < candidates.length && i < 20; i++) {
                const el = candidates[i];
                if (el.closest('.tappd-banner'))
                    continue;
                heading = getComputedStyle(el).fontFamily;
                break;
            }
            return { body, heading: heading || body };
        }
        catch (_a) {
            return null;
        }
    }
    /**
     * Tell banners the visitor's cart total (free shipping progress), for stores where Tappd can't
     * read the cart itself. Shopify and WooCommerce carts are read automatically.
     */
    setCartTotal(total, currency) {
        const n = Number(total);
        this.cartOverride = isFinite(n) && n >= 0 ? { total: n, currency: String(currency || 'USD').toUpperCase() } : null;
    }
    /** The visitor's cart: set with setCartTotal(), or read from Shopify or WooCommerce. */
    getCartTotal() {
        return __awaiter(this, void 0, void 0, function* () {
            if (this.cartOverride)
                return this.cartOverride;
            if (typeof window === 'undefined')
                return null;
            const w = window;
            try {
                if (w.Shopify && w.Shopify.shop) {
                    const rootPath = (w.Shopify.routes && w.Shopify.routes.root) || '/';
                    const res = yield fetch(rootPath + 'cart.js', { credentials: 'same-origin', headers: { Accept: 'application/json' } });
                    if (!res.ok)
                        return null;
                    const cart = yield res.json();
                    const currency = cart.currency || (w.Shopify.currency && w.Shopify.currency.active) || 'USD';
                    return { total: Number(cart.total_price || 0) / 100, currency };
                }
                const woo = w.wc || w.wcSettings || w.woocommerce_params || /\bwoocommerce/.test(document.body ? document.body.className : '');
                if (woo) {
                    for (const url of ['/wp-json/wc/store/v1/cart', '/?rest_route=/wc/store/v1/cart']) {
                        const res = yield fetch(url, { credentials: 'same-origin', headers: { Accept: 'application/json' } });
                        if (!res.ok)
                            continue;
                        const cart = yield res.json();
                        const t = cart && cart.totals;
                        if (!t)
                            return null;
                        const minor = t.currency_minor_unit === undefined ? 2 : Number(t.currency_minor_unit);
                        return { total: Number(t.total_items || 0) / Math.pow(10, minor), currency: t.currency_code || 'USD' };
                    }
                }
            }
            catch (_a) {
                return null;
            }
            return null;
        });
    }
    /**
     * Dismiss banner element
     */
    dismissBannerElement(bannerId) {
        return __awaiter(this, void 0, void 0, function* () {
            const stored = this.renderedBanners.get(bannerId);
            if (stored) {
                yield this.trackBannerDismiss(bannerId, stored.displayId);
                stored.element.remove();
                this.renderedBanners.delete(bannerId);
            }
        });
    }
    /**
     * Track banner display
     */
    trackBannerDisplay(bannerId, variantId, selector) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a;
            try {
                const userId = this.currentUserId || this.anonymousId;
                const externalId = this.getExternalId();
                const response = yield fetch(`${this.apiUrl}/banners/${bannerId}/display`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-App-Id': this.appId,
                    },
                    body: JSON.stringify({
                        variantId,
                        selector,
                        userId,
                        externalId,
                    }),
                });
                if (!response.ok) {
                    throw new Error(`Failed to track display: ${response.statusText}`);
                }
                const result = yield response.json();
                return ((_a = result.data) === null || _a === void 0 ? void 0 : _a.displayId) || '';
            }
            catch (error) {
                this.log('[Tappd SDK] Track banner display error:', error);
                return '';
            }
        });
    }
    /**
     * Track banner click
     */
    trackBannerClick(bannerId, displayId) {
        return __awaiter(this, void 0, void 0, function* () {
            try {
                const response = yield fetch(`${this.apiUrl}/banners/${bannerId}/click`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-App-Id': this.appId,
                    },
                    body: JSON.stringify({ displayId }),
                });
                if (!response.ok) {
                    throw new Error(`Failed to track click: ${response.statusText}`);
                }
            }
            catch (error) {
                this.log('[Tappd SDK] Track banner click error:', error);
            }
        });
    }
    /**
     * Landing pages: identify the visitor, record landing_page.viewed, and bump page analytics.
     */
    initLandingPage(options) {
        return __awaiter(this, void 0, void 0, function* () {
            const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams();
            const utm = {};
            ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'].forEach((key) => {
                const value = params.get(key);
                if (value)
                    utm[key] = value;
            });
            const externalId = this.getExternalId() || `lpv_${this.anonymousId || options.visitorId || 'visitor'}`;
            yield this.identify(Object.assign({ external_id: externalId, lastLandingPageId: options.landingPageId, lastLandingPageSlug: options.slug }, utm));
            yield this.track('landing_page.viewed', Object.assign({ landingPageId: options.landingPageId, slug: options.slug, referrer: typeof document !== 'undefined' ? document.referrer : '' }, utm));
            const visitorId = options.visitorId || externalId;
            yield fetch(`${this.apiUrl}/public/landing-pages/${encodeURIComponent(options.workspaceSlug)}/${encodeURIComponent(options.slug)}/view`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    analyticsOnly: true,
                    visitorId,
                    externalId,
                    referrer: typeof document !== 'undefined' ? document.referrer : '',
                    utm,
                }),
            });
        });
    }
    /**
     * Track banner dismiss
     */
    trackBannerDismiss(bannerId, displayId) {
        return __awaiter(this, void 0, void 0, function* () {
            try {
                const response = yield fetch(`${this.apiUrl}/banners/${bannerId}/dismiss`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-App-Id': this.appId,
                    },
                    body: JSON.stringify({ displayId }),
                });
                if (!response.ok) {
                    throw new Error(`Failed to track dismiss: ${response.statusText}`);
                }
            }
            catch (error) {
                this.log('[Tappd SDK] Track banner dismiss error:', error);
            }
        });
    }
}
TappdSDK.CONSENT_KEY = '_tappd_consent';
TappdSDK.PACING_KEY = '_tappd_iam_pacing';
TappdSDK.MAX_PENDING_CALLS = 50;
/**
 * Web Push Methods
 *
 * Flow: initializeWebPush() fetches /web-push/config on load. If push is on and the
 * dashboard's auto-prompt is enabled, the configured prompt (slidedown, bell or native)
 * is shown after the configured delay to visitors who have not decided yet. Accepting
 * asks the browser for permission, registers the service worker, subscribes, and sends
 * the subscription to /web-push/subscribe with the visitor's identity (or anonymousId).
 */
TappdSDK.PUSH_PROMPT_DISMISSED_KEY = '_tappd_push_prompt_dismissed_at';
TappdSDK.PUSH_PROMPT_SNOOZE_MS = 7 * 24 * 60 * 60 * 1000;
// Endpoint last registered with Tappd from this browser. Browsers don't tell the site
// when notifications are turned off in settings, so the next visit uses this to report it.
TappdSDK.PUSH_ENDPOINT_KEY = '_tappd_push_endpoint';
// Set when the visitor unsubscribes while permission stays granted, so the SDK asks
// again instead of silently re-subscribing them on the next page load.
TappdSDK.PUSH_OPTED_OUT_KEY = '_tappd_push_opted_out';
export default TappdSDK;
//# sourceMappingURL=index.js.map