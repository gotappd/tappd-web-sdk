/**
 * Tappd Web SDK
 * Customer Data Platform SDK for web applications
 */
import { type AttributionTouchRecord } from './attributionStore';
import { TappdInbox } from './inbox/inbox';
export interface TappdConfig {
    appId: string;
    apiUrl?: string;
    autoTrack?: boolean;
    sessionTimeout?: number;
    enableAutoCapture?: boolean;
    debug?: boolean;
    enableInAppMessages?: boolean;
    autoDisplayMessages?: boolean;
    messagePollingInterval?: number;
    /** Minimum seconds between poll ticks (default: 15). Lower values discover test/new IAM faster. */
    minMessagePollingIntervalSeconds?: number;
    inactivityThreshold?: number;
    messageContainerId?: string;
    /** Skip duplicate IAM API calls within this window in ms when not forceRefresh (default: 2000). Set 0 to always fetch. */
    messageFetchDedupeMs?: number;
    /** Show signup forms (popups) set up in the dashboard (default: true). */
    enableSignupForms?: boolean;
    /**
     * Draw published signup forms inside <div data-tappd-form="FORM_ID"></div> placeholders,
     * on load and whenever one is added to the page (default: true). forms.mount() works
     * either way.
     */
    autoMountForms?: boolean;
    /**
     * Show banners set up as floating popups (centre, corner or top bar) on their own, without a
     * getBanners() call (default: true). Inline banners still need getBanners(selector).
     */
    enableFloatingPopups?: boolean;
    /**
     * Same-origin URL of the push service worker (default '/sw.js'). On Shopify the
     * Tappd embed passes '/apps/tappd/sw.js' (served through the app proxy).
     */
    serviceWorkerPath?: string;
    /** Service worker scope (default: the worker's directory). */
    serviceWorkerScope?: string;
    /**
     * Show the push opt-in prompt automatically when auto-prompt is on in the dashboard
     * (default: true). Set false to only prompt via showPermissionPrompt().
     */
    autoPromptPush?: boolean;
    /**
     * Wait for the visitor's consent before tracking (default: false). When true the SDK
     * stores nothing, makes no network calls and shows nothing until setConsent(true).
     * identify()/track() calls made while waiting are held in memory and sent once consent
     * is given (dropped if it is refused). Use this for GDPR / ePrivacy opt-in regions.
     * Without it, setConsent(false) still works as an opt-out.
     */
    requireConsent?: boolean;
}
/** Inline signup forms (tappd.forms). */
export interface TappdForms {
    /**
     * Draw a published signup form inside an element (or a CSS selector), in the page flow.
     * The id defaults to the element's data-tappd-form attribute. Resolves true once the form
     * is on the page; false if it isn't available, or while consent is pending (it is then
     * mounted once consent is given).
     */
    mount(target: Element | string, formId?: string): Promise<boolean>;
    /** Remove an inline form and put back the element's own content. */
    unmount(target: Element | string): void;
    /** Mount every data-tappd-form placeholder under an element (default: the whole page). */
    scan(root?: ParentNode): void;
}
/** Tracking consent: 'pending' until setConsent() is called (or a choice was stored earlier). */
export type ConsentState = 'granted' | 'denied' | 'pending';
/** Web push settings returned by GET /web-push/config */
export interface WebPushConfig {
    enabled: boolean;
    publicKey?: string;
    siteName?: string | null;
    icon?: string | null;
    prompt?: {
        enabled: boolean;
        autoPrompt: boolean;
        type: 'slidedown' | 'bell' | 'native' | 'custom';
        delaySeconds: number;
        slidedown?: {
            actionMessage?: string | null;
            acceptButton?: string | null;
            cancelButton?: string | null;
        };
        bell?: {
            position?: 'bottom-right' | 'bottom-left';
            text?: string | null;
            colors?: {
                bell?: string;
                pulse?: string;
            };
        };
    };
}
export interface CustomerAttributes {
    external_id: string;
    name?: string;
    email?: string;
    phone?: string;
    /** IANA timezone e.g. Australia/Melbourne; defaults to browser timezone when omitted */
    timezone?: string;
    /** BCP-47 style normalized to e.g. en_AU when auto-filled from the browser */
    locale?: string;
    country?: string;
    city?: string;
    /** Most recently used device label (alias: deviceName) */
    last_device_name?: string;
    deviceName?: string;
    /** Merged into reserved system attributes (whitelist); prefer top-level fields when possible */
    systemAttributes?: Record<string, string>;
    /** When true, marks the profile as internal/test (server-side); pair with dashboard settings for analytics/journey exclusion */
    tappd_internal?: boolean;
    is_internal?: boolean;
    [key: string]: any;
}
export interface EventProperties {
    [key: string]: any;
}
export declare class TappdSDK {
    private cartOverride;
    private appId;
    private apiUrl;
    private autoTrack;
    private sessionTimeout;
    private enableAutoCapture;
    private debug;
    private enableInAppMessages;
    private autoDisplayMessages;
    private messagePollingInterval;
    private minMessagePollingIntervalSeconds;
    private messageFetchDedupeMs;
    private messageContainerId?;
    private currentUserId;
    private anonymousId;
    private session;
    private pageTracker;
    private displayedMessages;
    private shownMessages;
    /** One-at-a-time IAM queue lock — id of the message currently on screen. */
    private activeMessageId;
    private messagePageIndices;
    private messageContainers;
    /** Game result / reveal state per message id; pages re-render from config, this survives them. */
    private iamGameSessions;
    private messagePollingTimer;
    private activityTimer;
    private lastActivityTime;
    private isUserActive;
    private inactivityThreshold;
    private messageCache;
    private cacheKey;
    private lastFetchTime;
    private eventListeners;
    private recentEvents;
    private eventTriggeredMessages;
    private pushSubscription;
    private serviceWorkerRegistration;
    private promptElement;
    private serviceWorkerPath;
    private serviceWorkerScope?;
    private autoPromptPush;
    private webPushConfigPromise;
    private renderedBanners;
    private signupForms;
    private enableSignupForms;
    private inlineForms;
    /** Inline signup forms: <div data-tappd-form="FORM_ID"> placeholders and forms.mount(). */
    readonly forms: TappdForms;
    private floatingPopups;
    private popupState;
    private enableFloatingPopups;
    private requireConsent;
    private consentState;
    /** True while the SDK may track (consent allows it and start() has run). */
    private running;
    /** Listeners/timers are installed once; a later re-grant only resumes. */
    private listenersInstalled;
    /** identify/track calls made while consent is pending; replayed on grant. */
    private pendingCalls;
    private static readonly CONSENT_KEY;
    private static readonly PACING_KEY;
    /** Content card inbox (src/inbox), created on first use of `inbox`. */
    private inboxClient;
    private static readonly MAX_PENDING_CALLS;
    constructor(config: TappdConfig);
    /**
     * Begin tracking: create IDs, start the session and install listeners. Runs at
     * construction when consent allows it, otherwise on setConsent(true).
     */
    private start;
    private readStoredConsent;
    /** A stored refusal always wins; otherwise opt-in mode needs an explicit grant. */
    private consentAllowsTracking;
    /**
     * While the SDK isn't running: hold the call for replay if consent is still pending,
     * drop it if consent was refused. Returns true when the caller should stop.
     */
    private deferUntilConsent;
    /**
     * Record the visitor's tracking consent (persisted in localStorage).
     * - true: start tracking now and send identify/track calls held while waiting.
     * - false: stop tracking, drop held calls and delete Tappd identifiers and caches
     *   from this browser. An existing push subscription is left alone; call
     *   unsubscribeFromPush() as well if the visitor withdrew consent for push.
     */
    setConsent(granted: boolean): void;
    /** Current consent choice ('pending' when none was made). */
    getConsent(): ConsentState;
    /** True when the SDK is allowed to track this visitor right now. */
    hasConsent(): boolean;
    private stopTracking;
    /** Remove every Tappd key except the consent choice and push bookkeeping. */
    private clearStoredData;
    /**
     * Get or create anonymous ID (stored in localStorage)
     */
    private getOrCreateAnonymousId;
    /**
     * Start a new session (client-side) and persist to server/ClickHouse.
     * Does not require identify — anonymousId is enough for Session Analytics totals.
     */
    private startNewSession;
    private persistSessionStart;
    private persistSessionHeartbeat;
    /**
     * Check if session has expired and start a new one if needed
     */
    private checkAndRefreshSession;
    /**
     * Update session activity
     */
    private updateSessionActivity;
    /** In-app pacing state. Read from storage every time: other tabs share the session. */
    private readPacing;
    private writePacing;
    /** Activity for in-app pacing: keeps its session going across page loads, or starts a new one. */
    private touchPacingSession;
    /** The API sends the workspace's setting with the messages. Older APIs don't: keep what we have. */
    private applyPacingMode;
    /**
     * Setup auto tracking
     */
    private setupAutoTracking;
    /**
     * Handle visibility changes (page hidden/shown)
     */
    private handleVisibilityChange;
    /**
     * Handle page unload (send final data)
     */
    private handleUnload;
    /**
     * Track page view on navigation (SPA support)
     */
    private trackPageViewOnNavigation;
    /**
     * Setup auto capture (clicks, form submits, etc.)
     */
    private setupAutoCapture;
    /**
     * Extract UTM parameters from URL
     */
    private extractUTMParams;
    /**
     * Get comprehensive device information
     */
    private getDeviceInfo;
    private getBrowserName;
    private getBrowserVersion;
    private getOSName;
    private getOSVersion;
    private getDeviceType;
    /** Normalize navigator.language style tags to e.g. en_AU */
    private normalizeLocaleTag;
    private inferLocaleTag;
    private getDefaultLastDeviceName;
    private buildSystemAttributesPayload;
    /**
     * Identify a user
     * Requires external_id in attributes - SDK will generate internal userId automatically
     */
    identify(attributes: CustomerAttributes): Promise<void>;
    /**
     * Update user attributes
     */
    setUserAttributes(attributes: Partial<CustomerAttributes>): Promise<void>;
    /**
     * Set custom attributes only (doesn't require external_id)
     */
    setCustomAttributes(attributes: Record<string, any>): Promise<void>;
    /**
     * Get stored external ID
     */
    private getExternalId;
    /**
     * Store external ID
     */
    private setExternalId;
    /**
     * Track an event with automatic session management
     */
    track(eventName: string, properties?: EventProperties): Promise<void>;
    /**
     * Track push notification interaction (opened/clicked)
     * Convenience wrapper around track() for push events
     */
    trackPushInteraction(type: 'opened' | 'clicked', properties?: EventProperties): Promise<void>;
    /**
     * Record a content-card click for attribution.
     */
    recordCardClick(params: {
        messageId: string;
        deliveryLogId?: string;
        journeyId?: string;
        enrollmentId?: string;
        stepId?: string;
        isTest?: boolean;
    }): AttributionTouchRecord;
    private setupAttributionSync;
    private flushAttribution;
    /**
     * Track page view
     */
    trackPageView(url?: string, properties?: EventProperties): Promise<void>;
    /**
     * Get session ID
     */
    getSessionId(): string | null;
    /**
     * Get anonymous ID
     */
    getAnonymousId(): string;
    /**
     * Reset SDK (clear user data)
     */
    reset(): void;
    /**
     * Content card inbox: tappd.inbox.list(), .unreadCount(), .markRead(id), .markClicked(id),
     * .dismiss(id), .onChange(cb), and .showUI() for a ready-made bell and panel.
     * See src/inbox/inbox.ts.
     */
    get inbox(): TappdInbox;
    /**
     * Get current timezone
     */
    private getCurrentTimezone;
    /**
     * Get stored timezone from localStorage
     */
    private getStoredTimezone;
    /**
     * Store timezone in localStorage
     */
    private setStoredTimezone;
    /**
     * Check if timezone has changed and return current timezone if changed
     */
    private checkTimezoneChange;
    /**
     * Extract custom attributes (exclude standard fields)
     */
    private extractCustomAttributes;
    /**
     * Make POST request
     */
    private post;
    /**
     * Log debug messages
     */
    private log;
    /**
     * Initialize in-app messages - sync on launch and smart polling
     */
    private initializeInAppMessages;
    /**
     * Setup smart polling - only polls when user is active
     */
    private setupSmartPolling;
    /**
     * Start message polling (only when user is active)
     * Polling is a fallback mechanism - primary sync happens on app launch
     */
    private startMessagePolling;
    /**
     * Stop message polling
     */
    private stopMessagePolling;
    /**
     * Setup activity detection
     * Tracks user activity and stops/starts polling accordingly
     */
    private setupActivityDetection;
    /**
     * Load cached messages from localStorage
     */
    /**
     * Load messages from localStorage cache
     * Messages are stored locally and evaluated for triggers immediately
     * Filters out expired messages based on each message's expiresAt
     */
    private loadMessageCache;
    /**
     * Save shown messages to localStorage
     */
    private saveShownMessages;
    /**
     * Save messages to localStorage cache
     */
    private saveMessageCache;
    /**
     * Get pending in-app messages (with caching)
     * Filters out expired messages based on each message's expiresAt
     */
    getInAppMessages(forceRefresh?: boolean): Promise<any[]>;
    /**
     * Display a single in-app message
     */
    displayInAppMessage(message: any, options?: {
        forceDisplay?: boolean;
    }): Promise<void>;
    /**
     * Pick the highest-priority eligible message for the one-at-a-time queue.
     * Does not display — caller must call displayInAppMessage.
     */
    private pickNextEligibleMessage;
    /**
     * The message whose turn it is: highest priority first, within what the workspace's in-app
     * pacing setting allows this session (see iamPacing.ts).
     */
    private takePacedTurn;
    /**
     * Trigger a specific in-app message by ID (e.g. from push payload).
     * Uses the existing getInAppMessages + displayInAppMessage pipeline so
     * triggers, expiration, and tracking behavior stay consistent.
     */
    triggerInAppMessageById(messageId: string, forceRefresh?: boolean, options?: {
        forceDisplay?: boolean;
    }): Promise<void>;
    /**
     * Display all pending messages
     */
    displayPendingMessages(forceRefresh?: boolean): Promise<void>;
    /**
     * Force-fetch pending IAM from the API and display any new ones. Call after identify or when you need fresh messages (e.g. after dashboard test send).
     */
    syncInAppMessages(): Promise<void>;
    /**
     * Dismiss an in-app message
     */
    dismissMessage(messageId: string): Promise<void>;
    /**
     * Close IAM (alias for dismissMessage with tracking)
     */
    closeIAM(messageId?: string): Promise<void>;
    /**
     * Navigate to specific page in a message
     */
    navigateToPage(messageId: string, pageIndex: number): Promise<void>;
    /**
     * Navigate to next page
     */
    nextPage(messageId?: string): Promise<void>;
    /**
     * Navigate to previous page
     */
    previousPage(messageId?: string): Promise<void>;
    /**
     * Track message event
     */
    trackMessageEvent(messageId: string, eventType: string, metadata: Record<string, any>): Promise<void>;
    /**
     * Game state for a message with `config.game` (wheel / scratch / giftbox), created on first
     * render and reused for every page render after that.
     */
    private getIamGameSession;
    /**
     * Server draws the prize for a game message. One play per message; retries return the
     * same prize. Resolves with the response `data`.
     */
    private playInAppMessageGame;
    /**
     * Promote an in-app message open/click to the server delivery log.
     */
    private markMessageInteraction;
    /**
     * Mark message as delivered
     */
    private markMessageDelivered;
    /**
     * Mark message as dismissed
     */
    private markMessageDismissed;
    /**
     * Handle bridge action (Braze-like functionality)
     */
    private handleBridgeAction;
    /**
     * Capture form data from in-app messages
     */
    private captureFormData;
    /**
     * Signup forms share the one-at-a-time slot with in-app messages and start after the page
     * has settled so they never compete with the site's own loading.
     */
    private initializeSignupForms;
    /** Visit marker and banner history in this browser (shared by inline and floating banners). */
    private getPopupState;
    /** Floating popups (centre / corner / top bar banners), created on first use. */
    private getFloatingPopups;
    /** Like signup forms, floating popups start once the page has settled. */
    private initializeFloatingPopups;
    /**
     * Get email (if user is identified)
     */
    private getEmail;
    /**
     * Get phone (if user is identified)
     */
    private getPhone;
    /**
     * Evaluate trigger conditions
     */
    private evaluateTrigger;
    /**
     * Check if message has expired
     */
    private checkMessageExpiration;
    /**
     * Check if an event has occurred recently
     */
    private hasEventOccurred;
    /**
     * Clean old events from recent events map (older than 1 hour)
     */
    private cleanOldEvents;
    /**
     * Register a message to wait for a specific event
     */
    private registerEventTrigger;
    /**
     * Check if any pending messages are waiting for a tracked event
     */
    private checkEventTriggers;
    /**
     * Remove message from DOM
     */
    private removeMessage;
    /**
     * Inject CSS styles for message rendering
     */
    private injectStyles;
    /**
     * Web Push Methods
     *
     * Flow: initializeWebPush() fetches /web-push/config on load. If push is on and the
     * dashboard's auto-prompt is enabled, the configured prompt (slidedown, bell or native)
     * is shown after the configured delay to visitors who have not decided yet. Accepting
     * asks the browser for permission, registers the service worker, subscribes, and sends
     * the subscription to /web-push/subscribe with the visitor's identity (or anonymousId).
     */
    private static readonly PUSH_PROMPT_DISMISSED_KEY;
    private static readonly PUSH_PROMPT_SNOOZE_MS;
    private static readonly PUSH_ENDPOINT_KEY;
    private static readonly PUSH_OPTED_OUT_KEY;
    private isPushOptedOut;
    private setPushOptedOut;
    private getStoredPushEndpoint;
    private setStoredPushEndpoint;
    /** Tell Tappd a subscription is gone so the profile stops showing it as active. */
    private reportPushEndpointRemoved;
    private isPushSupported;
    /**
     * Fetch the app's web push settings (cached for the page's lifetime).
     */
    getWebPushConfig(): Promise<WebPushConfig>;
    /**
     * Get VAPID public key from server
     * @returns {Promise<string>} VAPID public key
     */
    getVapidPublicKey(): Promise<string>;
    /**
     * Service worker URL with app ID and API URL in the query string, which the worker
     * reads to report notification clicks.
     */
    private getServiceWorkerUrl;
    /** Scope defaults to the worker's directory (e.g. /apps/tappd/ on Shopify). */
    private getServiceWorkerScope;
    /**
     * Find this SDK's existing service worker registration without registering one.
     * Never waits on navigator.serviceWorker.ready, which never settles on pages
     * outside the worker's scope.
     */
    private getExistingServiceWorkerRegistration;
    /** Register (or reuse) the service worker and wait until it is active. */
    private ensureServiceWorkerRegistration;
    /**
     * True when the subscription was created with a different VAPID public key than the
     * app has now (keys regenerated). Pushes to it would be rejected by the push service.
     */
    private subscriptionKeyMismatch;
    /** Who the subscription belongs to: identified customer if known, else anonymousId. */
    private getPushIdentity;
    private sendSubscriptionToServer;
    private detectBrowserName;
    /**
     * Check if user is subscribed to push notifications
     * @returns {Promise<boolean>} True if subscribed
     */
    isSubscribed(): Promise<boolean>;
    /**
     * Subscribe to push notifications. Asks for browser permission if not granted yet,
     * so call it from a user action (click) — Safari and Firefox require one.
     * @param {PushSubscriptionOptions} options - Optional subscription options
     * @returns {Promise<PushSubscription>} Push subscription object
     */
    subscribeToPush(options?: PushSubscriptionOptions): Promise<PushSubscription>;
    /**
     * Re-send an existing subscription so it is linked to the current identity
     * (called after identify() and once per page load when permission is granted).
     */
    private syncPushSubscription;
    /**
     * Unsubscribe from push notifications
     * @returns {Promise<void>}
     */
    unsubscribeFromPush(): Promise<void>;
    /**
     * On page load: keep an existing subscription linked, or schedule the opt-in prompt
     * when the dashboard has auto-prompt turned on.
     */
    private initializeWebPush;
    private isPushPromptSnoozed;
    private snoozePushPrompt;
    /**
     * Show permission prompt (slidedown, bell, or native). Uses the copy and position
     * configured in the dashboard.
     * @param {string} type - Prompt type: 'slidedown', 'bell', or 'native'
     */
    showPermissionPrompt(type?: 'slidedown' | 'bell' | 'native'): Promise<void>;
    /**
     * Hide permission prompt
     */
    hidePermissionPrompt(): void;
    /**
     * Show slidedown prompt
     */
    private showSlidedownPrompt;
    /**
     * Popup for visitors who blocked notifications: the browser won't show its permission
     * dialog again, so explain how to allow them from the site settings.
     */
    private showBlockedPrompt;
    /**
     * Show bell prompt (persistent widget)
     */
    private showBellPrompt;
    /**
     * Open the workspace preference center for the identified customer.
     * Requests a signed URL from the SDK API and opens it in a new tab / same window.
     */
    openPreferenceCenter(options?: {
        preferenceCenterId?: string;
        target?: '_blank' | '_self';
    }): Promise<string>;
    /**
     * Convert URL-safe base64 to Uint8Array
     */
    private urlBase64ToUint8Array;
    /**
     * Convert ArrayBuffer to base64
     */
    private arrayBufferToBase64;
    /**
     * Banner API
     */
    banners: {
        /**
         * Manually track banner display
         * @param bannerId - Banner ID
         * @param variantId - Variant ID
         * @param selector - Placement selector
         * @returns Promise<string> - Display ID for use with click/dismiss
         */
        display: (bannerId: string, variantId: string, selector: string) => Promise<string>;
        /**
         * Manually track banner click
         */
        click: (bannerId: string, displayId: string) => Promise<void>;
        /**
         * Manually track banner dismiss
         */
        dismiss: (bannerId: string, displayId: string) => Promise<void>;
    };
    /**
     * Get banners for a selector and auto-render them
     * @param selector - CSS selector or data attribute selector
     * @param options - Optional configuration
     * @returns Promise<Banner[]> - Array of banner data (for custom rendering)
     */
    getBanners(selector: string, options?: {
        autoRender?: boolean;
    }): Promise<any[]>;
    /** Client-side checks for inline banners: page rules, new / returning, oncePerVisitor / stopAfterClick. */
    private filterInlineBanners;
    /** Remembers an inline banner view / click for oncePerVisitor and stopAfterClick. */
    private rememberInlineBanner;
    /**
     * Fetch banners from API
     */
    private fetchBannersFromAPI;
    /**
     * Render a banner in the DOM
     */
    private renderBanner;
    /**
     * Builds a banner's content (text, image, CTA and optional close button) from its variant.
     * Shared by inline banners and floating popups so both look the same.
     */
    private buildBannerContent;
    /** The site's body and heading fonts, for banners set to use the site's fonts. */
    private siteFonts;
    /**
     * Tell banners the visitor's cart total (free shipping progress), for stores where Tappd can't
     * read the cart itself. Shopify and WooCommerce carts are read automatically.
     */
    setCartTotal(total: number, currency?: string): void;
    /** The visitor's cart: set with setCartTotal(), or read from Shopify or WooCommerce. */
    private getCartTotal;
    /**
     * Dismiss banner element
     */
    private dismissBannerElement;
    /**
     * Track banner display
     */
    private trackBannerDisplay;
    /**
     * Track banner click
     */
    private trackBannerClick;
    /**
     * Landing pages: identify the visitor, record landing_page.viewed, and bump page analytics.
     */
    initLandingPage(options: {
        landingPageId: string;
        slug: string;
        workspaceSlug: string;
        visitorId?: string;
    }): Promise<void>;
    /**
     * Track banner dismiss
     */
    private trackBannerDismiss;
}
export default TappdSDK;
//# sourceMappingURL=index.d.ts.map