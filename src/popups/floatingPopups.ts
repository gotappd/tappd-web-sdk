/**
 * Floating popups: banners shown as a centre modal (optional dim), a bottom-right corner card or
 * a top bar, instead of in a spot on the page. Fetched with GET /banners?mode=floating once per
 * page view; the api-sdk applies schedule, segments and caps for known customers, and this class
 * applies page rules, new / returning visitors and this browser's history, then arms triggers.
 * One floating popup at a time; centre and corner popups also share the in-app message slot.
 *
 * ?tappd_preview=<token> shows one banner straight away (any status, no rules, no history,
 * nothing tracked) with a "Preview" label.
 */
import { isMobileViewport } from '../forms/rules';
import { storageGet, storageSet } from '../forms/storage';
import { TriggerEngine } from '../forms/triggers';
import { hintsOf, type PopupBrowserState } from './browserState';
import {
  emptyResultIsFresh,
  floatingPosition,
  isPopupEligible,
  normalizeTriggers,
  placementSelectors,
  withView,
  type FloatingPosition,
  type PopupHints,
} from './rules';

const EMPTY_CACHE_KEY = '_tappd_popups_empty';
const EMPTY_CACHE_TTL_MS = 5 * 60 * 1000;
const SLOT_RETRY_MS = 3000;
const SLOT_RETRY_LIMIT = 10;
const STYLE_ID = 'tappd-popup-styles';
const ANIM_MS = 200;

export interface BuiltBanner {
  element: HTMLElement;
  titleEl: HTMLElement | null;
  applyResponsive: (() => void) | null;
}

export interface FloatingPopupHost {
  appId: string;
  apiUrl: string;
  /** Visit marker and per-banner history (shared with inline banners). */
  state: PopupBrowserState;
  getUserId(): string;
  getExternalId(): string | null;
  isSlotFree(): boolean;
  claimSlot(id: string): void;
  releaseSlot(id: string): void;
  buildContent(banner: any, variant: any, opts: { onCta: (cta: any) => void; onClose: () => void; closeLabel: string }): BuiltBanner;
  trackDisplay(bannerId: string, variantId: string, selector: string): Promise<string>;
  trackClick(bannerId: string, displayId: string): Promise<void>;
  trackDismiss(bannerId: string, displayId: string): Promise<void>;
  log(...args: any[]): void;
}

interface PopupItem {
  id: string;
  banner: any;
  variant: any;
  hints: PopupHints;
}

interface OpenPopup {
  item: PopupItem;
  position: FloatingPosition | 'inline';
  preview: boolean;
  /** Element removed on close (overlay, card or bar). */
  root: HTMLElement;
  dialog: HTMLElement;
  slotId: string | null;
  displayId: Promise<string>;
  returnFocus: HTMLElement | null;
  cleanups: Array<() => void>;
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function reducedMotion(): boolean {
  try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
}

function toItems(list: any): PopupItem[] {
  return (Array.isArray(list) ? list : [])
    .filter((raw) => raw?.banner?._id && raw?.variant)
    .map((raw) => ({ id: String(raw.banner._id), banner: raw.banner, variant: raw.variant, hints: hintsOf(raw) }));
}

function styles(): string {
  return `
.tappd-popup-overlay{position:fixed;top:0;right:0;bottom:0;left:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:16px;box-sizing:border-box;background:transparent}
.tappd-popup-overlay.tappd-popup-dim{background:rgba(0,0,0,.5)}
.tappd-popup-dialog{position:relative;box-sizing:border-box;outline:none}
.tappd-popup-dialog>.tappd-banner{height:auto}
.tappd-popup-center{width:100%;max-width:520px;max-height:calc(100vh - 32px);overflow:auto;box-shadow:0 20px 50px rgba(0,0,0,.25)}
.tappd-popup-corner{position:fixed;right:16px;bottom:16px;z-index:2147483000;width:360px;max-width:calc(100vw - 32px);max-height:calc(100vh - 32px);overflow:auto;box-shadow:0 10px 30px rgba(0,0,0,.2)}
@media (max-width:480px){.tappd-popup-corner{left:0;right:0;bottom:0;width:100%;max-width:none;border-radius:0!important}.tappd-popup-corner>.tappd-banner{border-radius:0!important}}
.tappd-popup-topbar{position:relative;z-index:2147483000;width:100%}
.tappd-popup-label{position:absolute;top:0;left:0;z-index:2;padding:2px 8px;border-bottom-right-radius:6px;background:#111;color:#fff;font:600 11px/1.4 system-ui,-apple-system,sans-serif;letter-spacing:.02em;pointer-events:none}
.tappd-popup-anim{transition:opacity ${ANIM_MS}ms ease-out,transform ${ANIM_MS}ms ease-out}
.tappd-popup-hidden{opacity:0}
.tappd-popup-center.tappd-popup-hidden,.tappd-popup-corner.tappd-popup-hidden{transform:translateY(12px)}
.tappd-popup-dialog button:focus-visible,.tappd-popup-dialog a:focus-visible{outline:2px solid currentColor;outline-offset:2px}
@media (prefers-reduced-motion: reduce){.tappd-popup-anim{transition:none!important}.tappd-popup-hidden{transform:none!important}}
`;
}

export class FloatingPopups {
  private items: PopupItem[] = [];
  private engines = new Map<string, TriggerEngine>();
  private open: OpenPopup | null = null;
  private shownThisPage = new Set<string>();
  private started = false;
  private previewing = false;
  private lastHref = '';
  private fetchSeq = 0;

  constructor(private host: FloatingPopupHost) {}

  /** Begin (or resume after consent): evaluate the current page. */
  start(): void {
    if (this.started || typeof window === 'undefined') return;
    this.started = true;
    this.lastHref = '';
    this.onPageView();
  }

  /** Stop watching and remove anything on screen without tracking (consent withdrawn). */
  stop(): void {
    this.started = false;
    this.destroyEngines();
    if (this.open && !this.open.preview) this.close('silent');
  }

  /** Call on every page view (including SPA route changes). Same URL twice is ignored. */
  onPageView(): void {
    if (!this.started || this.previewing || typeof window === 'undefined') return;
    const href = window.location.href;
    if (href === this.lastHref) return;
    this.lastHref = href;
    this.destroyEngines();
    this.shownThisPage.clear();
    this.host.state.currentVisit();
    const seq = ++this.fetchSeq;
    this.fetchFloating()
      .then((items) => {
        if (seq !== this.fetchSeq || !this.started || this.previewing) return;
        this.items = items;
        this.evaluate();
      })
      .catch((err) => this.host.log('[Tappd SDK] Floating popups fetch failed', err));
  }

  /** ?tappd_preview=<token>: show that banner straight away, ignoring rules and history. */
  async preview(token: string): Promise<void> {
    if (typeof window === 'undefined') return;
    this.previewing = true;
    this.destroyEngines();
    try {
      const res = await fetch(`${this.host.apiUrl}/banners?${new URLSearchParams({ preview: token }).toString()}`, {
        method: 'GET',
        headers: { 'Content-Type': 'application/json', 'X-App-Id': this.host.appId },
      });
      if (!res.ok) {
        this.host.log('[Tappd SDK] Popup preview failed:', res.status);
        return;
      }
      const body = await res.json();
      const item = toItems(body?.data?.banners)[0];
      if (!item) {
        this.host.log('[Tappd SDK] Popup preview: no banner returned (expired link?)');
        return;
      }
      if (this.open) this.close('silent');
      this.show(item, true);
    } catch (err) {
      this.host.log('[Tappd SDK] Popup preview failed', err);
    }
  }

  isOpen(): boolean {
    return Boolean(this.open);
  }

  // ---- data -------------------------------------------------------------

  private async fetchFloating(): Promise<PopupItem[]> {
    const externalId = this.host.getExternalId();
    const cacheKey = `${this.host.appId}:${externalId || ''}`;
    try {
      const cached = JSON.parse(storageGet(window.sessionStorage, EMPTY_CACHE_KEY) || 'null');
      if (cached && cached.key === cacheKey && emptyResultIsFresh(Number(cached.at), Date.now(), EMPTY_CACHE_TTL_MS)) return [];
    } catch { /* ignore */ }

    const params: Record<string, string> = { mode: 'floating' };
    const userId = this.host.getUserId();
    if (userId) params.userId = userId;
    if (externalId) params.externalId = externalId;
    const res = await fetch(`${this.host.apiUrl}/banners?${new URLSearchParams(params).toString()}`, {
      method: 'GET',
      headers: { 'Content-Type': 'application/json', 'X-App-Id': this.host.appId },
    });
    if (!res.ok) {
      // Back off like an empty answer, so a failing or older api-sdk isn't asked on every page view.
      storageSet(window.sessionStorage, EMPTY_CACHE_KEY, JSON.stringify({ key: cacheKey, at: Date.now() }));
      throw new Error(`Failed to fetch floating banners: ${res.status}`);
    }
    const body = await res.json();
    // Older api-sdk versions ignore mode=floating; keep only floating banners either way.
    const items = toItems(body?.data?.banners).filter((i) => floatingPosition(i.hints.display));
    if (!items.length) storageSet(window.sessionStorage, EMPTY_CACHE_KEY, JSON.stringify({ key: cacheKey, at: Date.now() }));
    return items;
  }

  private eligible(item: PopupItem): boolean {
    const visit = this.host.state.currentVisit();
    return isPopupEligible(item.id, item.hints, {
      url: window.location.href,
      isNewVisitor: visit.isNew,
      history: this.host.state.history(),
      now: Date.now(),
      visitStartAt: visit.visitStartAt,
      known: Boolean(this.host.getExternalId()),
    });
  }

  // ---- triggers ---------------------------------------------------------

  private evaluate(): void {
    this.destroyEngines();
    const mobile = isMobileViewport(window.innerWidth, navigator.userAgent);
    for (const item of this.items) {
      if (!this.eligible(item)) continue;
      const { match, rules } = normalizeTriggers(item.hints.triggers);
      const engine = new TriggerEngine(rules, match, { pageCount: 1, mobile }, () => {
        this.engines.delete(item.id);
        this.tryShow(item, 0);
      });
      this.engines.set(item.id, engine);
      engine.start();
    }
  }

  private destroyEngines(): void {
    this.engines.forEach((e) => e.destroy());
    this.engines.clear();
  }

  private tryShow(item: PopupItem, attempt: number): void {
    if (!this.started || this.previewing) return;
    // One floating popup at a time; another one that fires meanwhile waits for the next page.
    if (this.open || this.shownThisPage.has(item.id)) return;
    // History may have changed since the trigger was armed (another tab, a close).
    if (!this.eligible(item)) return;
    const position = floatingPosition(item.hints.display);
    if (position !== 'top_bar' && !this.host.isSlotFree()) {
      if (attempt < SLOT_RETRY_LIMIT) setTimeout(() => this.tryShow(item, attempt + 1), SLOT_RETRY_MS);
      return;
    }
    this.show(item, false);
  }

  // ---- rendering --------------------------------------------------------

  private ensureStyles(): void {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = styles();
    document.head.appendChild(style);
  }

  /** Inline banners (preview only): their spot on the page, when it exists. */
  private inlineSpot(item: PopupItem): HTMLElement | null {
    for (const sel of placementSelectors(item.banner?.placement)) {
      try {
        const el = document.querySelector(sel) as HTMLElement | null;
        if (el) return el;
      } catch { /* invalid selector */ }
    }
    return null;
  }

  private show(item: PopupItem, preview: boolean): void {
    this.ensureStyles();
    const floating = floatingPosition(item.hints.display);
    const spot = !floating && preview ? this.inlineSpot(item) : null;
    // Preview of an inline banner whose spot isn't on this page: show it in the centre instead.
    const position: FloatingPosition | 'inline' = floating || (spot ? 'inline' : 'center');
    const dim = position === 'center' && Boolean(item.hints.display?.dimBackground);

    const built = this.host.buildContent(item.banner, item.variant, {
      onCta: (cta: any) => this.handleCta(cta),
      onClose: () => this.close('dismiss'),
      closeLabel: 'Close',
    });
    const content = built.element;
    const radius = position === 'top_bar' ? '0' : (content.style.borderRadius || '8px');
    content.style.margin = '0';
    content.style.borderRadius = radius;

    const dialog = document.createElement('div');
    dialog.className = 'tappd-popup-dialog';
    dialog.style.borderRadius = radius;
    dialog.setAttribute('tabindex', '-1');
    if (position !== 'inline') {
      dialog.setAttribute('role', 'dialog');
      dialog.setAttribute('aria-modal', position === 'center' ? 'true' : 'false');
    } else {
      dialog.setAttribute('role', 'region');
    }
    const label = String(item.banner?.name || '').trim();
    if (built.titleEl?.id) dialog.setAttribute('aria-labelledby', built.titleEl.id);
    else dialog.setAttribute('aria-label', label || 'Announcement');
    dialog.dataset.tappdBannerId = item.id;
    if (preview) {
      const badge = document.createElement('div');
      badge.className = 'tappd-popup-label';
      badge.textContent = 'Preview';
      badge.setAttribute('aria-hidden', 'true');
      dialog.appendChild(badge);
    }
    dialog.appendChild(content);

    let root: HTMLElement = dialog;
    if (position === 'center') {
      dialog.classList.add('tappd-popup-center');
      const overlay = document.createElement('div');
      overlay.className = 'tappd-popup-overlay' + (dim ? ' tappd-popup-dim' : '');
      overlay.appendChild(dialog);
      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) this.close('dismiss');
      });
      root = overlay;
      document.body.appendChild(overlay);
    } else if (position === 'corner') {
      dialog.classList.add('tappd-popup-corner');
      document.body.appendChild(dialog);
    } else if (position === 'top_bar') {
      // Pushes the page down (in normal flow at the top of <body>) rather than covering it.
      dialog.classList.add('tappd-popup-topbar');
      document.body.insertBefore(dialog, document.body.firstChild);
    } else {
      spot!.appendChild(dialog);
    }
    root.id = `tappd-popup-${item.id}`;

    if (!reducedMotion()) {
      root.classList.add('tappd-popup-anim', 'tappd-popup-hidden');
      if (root !== dialog) dialog.classList.add('tappd-popup-anim', 'tappd-popup-hidden');
      // Next frame so the transition runs.
      window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
        root.classList.remove('tappd-popup-hidden');
        dialog.classList.remove('tappd-popup-hidden');
      }));
    }

    if (built.applyResponsive) {
      const run = built.applyResponsive;
      run();
      if (typeof ResizeObserver !== 'undefined') {
        const ro = new ResizeObserver(() => {
          if (!content.isConnected) return ro.disconnect();
          run();
        });
        ro.observe(content);
      }
    }

    const slotId = !preview && position !== 'top_bar' ? `banner_${item.id}` : null;
    if (slotId) this.host.claimSlot(slotId);
    this.shownThisPage.add(item.id);

    const active = document.activeElement as HTMLElement | null;
    const open: OpenPopup = {
      item,
      position,
      preview,
      root,
      dialog,
      slotId,
      returnFocus: active && active !== document.body ? active : null,
      // Preview: nothing is tracked or remembered.
      displayId: preview ? Promise.resolve('') : this.host.trackDisplay(item.id, String(item.variant?._id || ''), `floating:${position}`),
      cleanups: [],
    };
    this.open = open;
    if (!preview) this.host.state.updateHistory(item.id, (h) => withView(h, Date.now()));

    this.installKeyboard(open);
    try { dialog.focus({ preventScroll: true }); } catch { dialog.focus(); }

    const config = item.variant?.config || {};
    if (config.autoHide && config.autoHideDelay && !preview) {
      const t = setTimeout(() => {
        if (this.open === open) this.close('auto');
      }, Number(config.autoHideDelay));
      open.cleanups.push(() => clearTimeout(t));
    }
  }

  /** Esc closes; the centre modal also keeps Tab inside itself. */
  private installKeyboard(open: OpenPopup): void {
    const modal = open.position === 'center';
    const onKey = (e: KeyboardEvent) => {
      if (this.open !== open) return;
      const inside = open.dialog.contains(document.activeElement);
      if (e.key === 'Escape' || e.key === 'Esc') {
        // Non-modal popups only take Esc when focus is in them (or nowhere in particular).
        if (!modal && !inside && document.activeElement && document.activeElement !== document.body) return;
        e.preventDefault();
        e.stopPropagation();
        this.close('dismiss');
        return;
      }
      if (e.key !== 'Tab' || !modal) return;
      const focusables = Array.from(open.dialog.querySelectorAll(FOCUSABLE)) as HTMLElement[];
      if (!focusables.length) {
        e.preventDefault();
        open.dialog.focus();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const current = document.activeElement;
      if (e.shiftKey && (current === first || current === open.dialog || !inside)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (current === last || !inside)) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey, true);
    open.cleanups.push(() => document.removeEventListener('keydown', onKey, true));
    if (modal) {
      // Focus that escapes the modal (e.g. a click on the page, assistive tech) is brought back.
      const onFocusIn = (e: FocusEvent) => {
        if (this.open === open && e.target instanceof Node && !open.dialog.contains(e.target)) {
          try { open.dialog.focus({ preventScroll: true }); } catch { open.dialog.focus(); }
        }
      };
      document.addEventListener('focusin', onFocusIn);
      open.cleanups.push(() => document.removeEventListener('focusin', onFocusIn));
    }
  }

  private async handleCta(cta: any): Promise<void> {
    const open = this.open;
    if (!open) return;
    if (!open.preview) {
      this.host.state.updateHistory(open.item.id, (h) => ({ ...(h || {}), clickedAt: Date.now() }));
      const displayId = await open.displayId;
      await this.host.trackClick(open.item.id, displayId);
    }
    if (cta?.action === 'link' && cta.link) {
      window.location.href = cta.link;
    } else if (cta?.action === 'close') {
      this.close('dismiss');
    }
  }

  /**
   * dismiss: closed by the visitor (close button, Esc, backdrop, a close CTA): tracked and
   * remembered for this visit. auto: auto-hide delay (tracked like inline banners). silent:
   * nothing tracked (consent withdrawn, preview replaced).
   */
  private close(reason: 'dismiss' | 'auto' | 'silent'): void {
    const open = this.open;
    if (!open) return;
    this.open = null;
    open.cleanups.forEach((fn) => {
      try { fn(); } catch { /* ignore */ }
    });
    if (open.slotId) this.host.releaseSlot(open.slotId);

    const hadFocus = open.dialog.contains(document.activeElement);
    const remove = () => open.root.remove();
    if (reason === 'silent' || reducedMotion()) {
      remove();
    } else {
      open.root.classList.add('tappd-popup-anim', 'tappd-popup-hidden');
      if (open.root !== open.dialog) open.dialog.classList.add('tappd-popup-anim', 'tappd-popup-hidden');
      setTimeout(remove, ANIM_MS);
    }

    // Focus goes back where it was (always for the modal; for the others only if it was inside).
    if ((open.position === 'center' || hadFocus) && open.returnFocus && open.returnFocus.isConnected) {
      try { open.returnFocus.focus({ preventScroll: true }); } catch { /* ignore */ }
    } else if (hadFocus) {
      try { (document.activeElement as HTMLElement | null)?.blur(); } catch { /* ignore */ }
    }

    if (open.preview || reason === 'silent') return;
    if (reason === 'dismiss') this.host.state.updateHistory(open.item.id, (h) => ({ ...(h || {}), dismissedAt: Date.now() }));
    open.displayId.then((displayId) => this.host.trackDismiss(open.item.id, displayId)).catch(() => undefined);
  }
}
