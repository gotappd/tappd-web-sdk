/**
 * Signup forms: on-site popups for anonymous or known visitors (configured in the dashboard
 * under Signup forms). Fetches live forms once, re-checks targeting on every page view,
 * and shows at most one form at a time, sharing the in-app message slot.
 *
 * What happens inside a shown form (pages, submit steps, prize games) lives in FormSession,
 * which inline embeds (InlineForms) use too.
 */
import { renderMessage } from '../renderers/messageRenderer';
import {
  isEligible,
  isMobileViewport,
  type PublicSignupForm,
} from './rules';
import { TriggerEngine } from './triggers';
import { storageGet, storageSet } from './storage';
import { chooseFormVariant, readFormHistory, updateFormHistory } from './history';
import { FormSession, sendFormEvents, type FormEndReason, type FormSessionHost } from './formSession';

const PAGE_COUNT_KEY = '_tappd_form_pages';
const SLOT_RETRY_MS = 3000;
const SLOT_RETRY_LIMIT = 10;

export interface SignupFormHost extends FormSessionHost {
  containerId?: string;
  getExternalId(): string | null;
  getEmail(): string | undefined;
  /** One message or form on screen at a time. */
  isSlotFree(): boolean;
  claimSlot(id: string): void;
  releaseSlot(id: string): void;
  ensureStyles(): void;
}

function removeRendered(el: HTMLElement | null, immediate = false): void {
  if (!el) return;
  const overlay = (el.closest('.tappd-message-overlay') as HTMLElement) || el;
  if (immediate) {
    overlay.remove();
    return;
  }
  overlay.style.transition = 'opacity 0.2s ease-out';
  overlay.style.opacity = '0';
  setTimeout(() => overlay.remove(), 200);
}

export class SignupForms {
  private forms: PublicSignupForm[] = [];
  private engines = new Map<string, TriggerEngine>();
  private open: FormSession | null = null;
  private teaserEl: HTMLElement | null = null;
  private teaserHiddenThisSession = false;
  private shownThisPage = new Set<string>();
  private started = false;
  private loaded = false;

  constructor(private host: SignupFormHost) {}

  async start(): Promise<void> {
    if (this.started || typeof window === 'undefined') return;
    this.started = true;
    try {
      const res = await fetch(`${this.host.apiUrl}/forms/active`, {
        method: 'GET',
        headers: { 'Content-Type': 'application/json', 'X-App-Id': this.host.appId },
      });
      if (!res.ok) return;
      const body = await res.json();
      this.forms = Array.isArray(body?.data?.forms) ? body.data.forms : [];
    } catch (err) {
      this.host.log('[Tappd SDK] Signup forms fetch failed', err);
      return;
    }
    this.loaded = true;
    if (!this.forms.length) return;
    this.host.ensureStyles();
    this.onPageView();
  }

  /** Call on every page view (including SPA route changes). */
  onPageView(): void {
    // Page views before the forms load are covered by start(), which counts the current page.
    if (!this.loaded) return;
    const count = Number(storageGet(window.sessionStorage, PAGE_COUNT_KEY) || 0) + 1;
    storageSet(window.sessionStorage, PAGE_COUNT_KEY, String(count));
    if (!this.forms.length) return;
    this.shownThisPage.clear();
    this.evaluate(count);
  }

  /** Call on every tracked event so event triggers can fire. */
  onEvent(name: string): void {
    this.engines.forEach((engine) => engine.notifyEvent(name));
  }

  /** True while a form is on screen (the SDK routes close/next/previous links here). */
  isOpen(): boolean {
    return Boolean(this.open);
  }

  closeFromButton(): void {
    this.close('button');
  }

  /** Next-page links only move past pages without a form step, so nobody skips the email step. */
  nextFromButton(): void {
    this.open?.next();
  }

  previousFromButton(): void {
    this.open?.previous();
  }

  destroy(): void {
    this.engines.forEach((e) => e.destroy());
    this.engines.clear();
    this.removeTeaser();
  }

  private eligibleForms(): PublicSignupForm[] {
    const ctx = {
      url: window.location.href,
      mobile: isMobileViewport(window.innerWidth, navigator.userAgent),
      visitor: { known: Boolean(this.host.getExternalId()), subscribed: Boolean(this.host.getEmail()) },
      history: readFormHistory(),
      now: Date.now(),
    };
    return this.forms.filter((f) => isEligible(f, ctx));
  }

  private evaluate(pageCount: number): void {
    this.engines.forEach((e) => e.destroy());
    this.engines.clear();
    const eligible = this.eligibleForms();
    const mobile = isMobileViewport(window.innerWidth, navigator.userAgent);

    for (const form of eligible) {
      const rules = form.triggers?.rules || [];
      if (!rules.length) continue;
      const engine = new TriggerEngine(rules, form.triggers?.match === 'all' ? 'all' : 'any', { pageCount, mobile }, () => {
        this.engines.delete(form.id);
        this.tryShow(form, 0);
      });
      this.engines.set(form.id, engine);
      engine.start();
    }

    const teaserForm = eligible.find((f) => f.teaser?.enabled && f.teaser?.showBeforeOpen);
    if (teaserForm && !this.open) this.showTeaser(teaserForm);
  }

  private tryShow(form: PublicSignupForm, attempt: number): void {
    if (this.open || this.shownThisPage.has(form.id)) return;
    if (!this.host.isSlotFree()) {
      if (attempt < SLOT_RETRY_LIMIT) setTimeout(() => this.tryShow(form, attempt + 1), SLOT_RETRY_MS);
      return;
    }
    this.show(form);
  }

  private show(form: PublicSignupForm): void {
    this.removeTeaser();
    const slotId = `form_${form.id}`;
    this.host.claimSlot(slotId);
    this.shownThisPage.add(form.id);
    const variant = chooseFormVariant(form, this.host.getAnonymousId());
    const session = new FormSession(this.host, {
      form,
      config: variant?.config || form.config,
      variantId: variant?.id,
      slotId,
      draw: (message, options, previous) => {
        removeRendered(previous, true);
        return renderMessage(message, { ...options, containerId: this.host.containerId });
      },
      onEnd: (reason) => {
        if (this.open === session) this.close(reason);
      },
      onSubmitted: () => updateFormHistory(form.id, { submittedAt: Date.now() }),
    });
    this.open = session;
    session.render();
    updateFormHistory(form.id, { views: (readFormHistory()[form.id]?.views || 0) + 1 });
    sendFormEvents(this.host, form.id, [{ type: 'view' }], variant?.id);
  }

  private close(reason: FormEndReason): void {
    const o = this.open;
    if (!o) return;
    o.end();
    removeRendered(o.element);
    this.open = null;
    this.host.releaseSlot(o.slotId);
    if (!o.submitted) {
      updateFormHistory(o.form.id, { closedAt: Date.now() });
      sendFormEvents(this.host, o.form.id, [{ type: 'close' }], o.variantId);
      if (o.form.teaser?.enabled && o.form.teaser.showAfterClose !== false && reason !== 'completed') {
        this.showTeaser(o.form);
      }
    }
  }

  private showTeaser(form: PublicSignupForm): void {
    if (this.teaserHiddenThisSession || this.teaserEl) return;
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

  private removeTeaser(): void {
    this.teaserEl?.remove();
    this.teaserEl = null;
  }
}
