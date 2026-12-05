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
import type { PublicSignupForm } from './rules';
import { FormSession, sendFormEvents, type FormEndReason, type FormSessionHost } from './formSession';
import { chooseFormVariant, updateFormHistory } from './history';
import {
  FORM_ATTR,
  FORM_STATE_ATTR,
  inlineEndAction,
  inlineShellStyle,
  inlineThanksText,
  markInlineView,
  parseFormId,
  rewriteInlineActions,
  tappdLinkAction,
} from './inlineRules';
import { storageGet, storageSet } from './storage';

const INLINE_VIEWS_KEY = '_tappd_inline_views';
const SYNC_DELAY_MS = 50;

export interface InlineFormsHost extends FormSessionHost {
  ensureStyles(): void;
}

interface Mounted {
  el: HTMLElement;
  formId: string;
  session: FormSession | null;
  /** The placeholder's own content, put back on unmount. */
  original: Node[];
  /** Bumped on every (re)mount so a slow fetch for an old mount is ignored. */
  token: number;
}

function blocksOf(config: any, pageIndex: number): any[] {
  const pages = Array.isArray(config?.pages) ? config.pages : [];
  if (pages.length) {
    const page = pages[pageIndex] || pages[0];
    if (page?.blocks?.length) return page.blocks;
  }
  return Array.isArray(config?.blocks) ? config.blocks : [];
}

function applyContentStyles(el: HTMLElement, config: any): void {
  const c = config?.contentSettings;
  if (!c) return;
  if (c.defaultFontFamily) el.style.fontFamily = c.defaultFontFamily;
  if (c.defaultFontSize) el.style.fontSize = c.defaultFontSize;
  if (c.defaultTextColor) el.style.color = c.defaultTextColor;
  if (c.contentAlignment) el.style.textAlign = c.contentAlignment;
  if (c.defaultLineHeight) el.style.lineHeight = c.defaultLineHeight;
}

/** Draw one page of a form in the page flow. Pinned rows sit at the top / bottom. */
function renderInlineForm(message: any, options: any): HTMLElement {
  const config = message.config || {};
  options.game?.beginRender();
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
    onButtonClick: (link: string, text: string, action?: any) => options.onButtonClick?.(message._id, link, text, action),
    onFormSubmit: (data: Record<string, any>, submitAction?: any) => options.onFormSubmit?.(message._id, data, submitAction),
    game: options.game,
  };
  const pin = (b: any) => (b?.type === 'row' ? b?.config?.row?.pin : undefined);
  const top = blocks.filter((b) => pin(b) === 'top');
  const bottom = blocks.filter((b) => pin(b) === 'bottom');
  const normal = blocks.filter((b) => pin(b) !== 'top' && pin(b) !== 'bottom');
  [top, normal, bottom].forEach((list) => renderBlocks(list, callbacks).forEach((el) => content.appendChild(el)));

  root.appendChild(content);
  return root;
}

function emptyInto(el: HTMLElement, child?: Node): void {
  while (el.firstChild) el.removeChild(el.firstChild);
  if (child) el.appendChild(child);
}

export class InlineForms {
  private mounted = new Map<HTMLElement, Mounted>();
  /** mount() calls made before start() (consent pending, page still loading). */
  private queued: Array<{ el: HTMLElement; formId: string }> = [];
  private forms = new Map<string, Promise<PublicSignupForm | null>>();
  private observer: MutationObserver | null = null;
  private syncTimer: ReturnType<typeof setTimeout> | null = null;
  private running = false;
  private seq = 0;

  constructor(private host: InlineFormsHost, private opts: { autoMount: boolean }) {}

  /** Begin mounting (called once the SDK may track). Safe to call again. */
  start(): void {
    if (this.running || typeof document === 'undefined') return;
    this.running = true;
    const go = () => {
      if (!this.running) return;
      const queued = this.queued;
      this.queued = [];
      queued.forEach((q) => { this.mount(q.el, q.formId).catch(() => undefined); });
      if (this.opts.autoMount) {
        this.sync();
        this.observe();
      }
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go, { once: true });
    else go();
  }

  /** Stop and take every inline form off the page (consent withdrawn). */
  stop(): void {
    this.running = false;
    this.observer?.disconnect();
    this.observer = null;
    if (this.syncTimer) clearTimeout(this.syncTimer);
    this.syncTimer = null;
    Array.from(this.mounted.keys()).forEach((el) => this.unmount(el));
    this.forms.clear();
  }

  /**
   * Mount a form into an element (or a CSS selector). The id defaults to the element's
   * data-tappd-form attribute. Resolves true once the form is on the page.
   */
  async mount(target: Element | string, formId?: string): Promise<boolean> {
    const el = (typeof target === 'string' ? document.querySelector(target) : target) as HTMLElement | null;
    if (!el || typeof el.appendChild !== 'function') {
      this.host.log('[Tappd SDK] forms.mount: element not found', target);
      return false;
    }
    const id = parseFormId(formId ?? el.getAttribute(FORM_ATTR));
    if (!id) {
      this.host.log('[Tappd SDK] forms.mount: not a form id', formId ?? el.getAttribute(FORM_ATTR));
      return false;
    }
    if (!this.running) {
      this.queued = this.queued.filter((q) => q.el !== el).concat([{ el, formId: id }]);
      this.host.log('[Tappd SDK] Inline form waits for consent or page load', id);
      return false;
    }
    const current = this.mounted.get(el);
    if (current && current.formId === id && !current.session?.ended) return Boolean(current.session);
    if (current) this.unmount(el);

    const entry: Mounted = { el, formId: id, session: null, original: Array.from(el.childNodes), token: ++this.seq };
    this.mounted.set(el, entry);
    el.setAttribute(FORM_STATE_ATTR, 'loading');

    const form = await this.load(id);
    if (this.mounted.get(el) !== entry) return false;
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
  }

  /** Take the form out of an element and put back what the element held before. */
  unmount(target: Element | string): void {
    const el = (typeof target === 'string' ? document.querySelector(target) : target) as HTMLElement | null;
    if (!el) return;
    this.queued = this.queued.filter((q) => q.el !== el);
    const entry = this.mounted.get(el);
    if (!entry) return;
    this.mounted.delete(el);
    entry.session?.end();
    emptyInto(el);
    entry.original.forEach((n) => el.appendChild(n));
    el.removeAttribute(FORM_STATE_ATTR);
  }

  /** Mount every data-tappd-form placeholder under `root` (default: the whole page). */
  scan(root?: ParentNode): void {
    if (!this.running) return;
    const scope: ParentNode = root || document;
    const nodes: HTMLElement[] = [];
    if ((scope as Element).getAttribute?.(FORM_ATTR) != null) nodes.push(scope as HTMLElement);
    scope.querySelectorAll?.(`[${FORM_ATTR}]`).forEach((n) => nodes.push(n as HTMLElement));
    for (const el of nodes) {
      const state = el.getAttribute(FORM_STATE_ATTR);
      const entry = this.mounted.get(el);
      const id = parseFormId(el.getAttribute(FORM_ATTR));
      // A placeholder whose id changed is mounted again; closed / unavailable ones stay put.
      if (entry ? entry.formId !== id : !state) this.mount(el).catch(() => undefined);
    }
  }

  /** Mount new placeholders and forget forms whose element left the page. */
  private sync(): void {
    this.syncTimer = null;
    if (!this.running) return;
    this.mounted.forEach((entry, el) => {
      if (!el.isConnected) {
        entry.session?.end();
        this.mounted.delete(el);
      }
    });
    this.scan();
  }

  private observe(): void {
    if (this.observer || typeof MutationObserver === 'undefined' || !document.body) return;
    this.observer = new MutationObserver((records) => {
      // Ignore the forms' own redraws.
      const relevant = records.some((r) => {
        const t = r.target as Element;
        if (r.type === 'attributes') return true;
        if (this.mounted.has(t as HTMLElement)) return false;
        return !(t && t.closest && t.closest('.tappd-message-inline'));
      });
      if (relevant && !this.syncTimer) this.syncTimer = setTimeout(() => this.sync(), SYNC_DELAY_MS);
    });
    this.observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: [FORM_ATTR] });
  }

  /** One fetch per form per page; a failure can be retried by the next mount. */
  private load(formId: string): Promise<PublicSignupForm | null> {
    let p = this.forms.get(formId);
    if (!p) {
      p = fetch(`${this.host.apiUrl}/forms/${encodeURIComponent(formId)}/embed`, {
        method: 'GET',
        headers: { 'Content-Type': 'application/json', 'X-App-Id': this.host.appId },
      })
        .then(async (res) => {
          if (!res.ok) {
            if (res.status !== 404) this.forms.delete(formId);
            return null;
          }
          const body = await res.json().catch(() => null);
          const form = body?.data?.form;
          return form && form.id ? (form as PublicSignupForm) : null;
        })
        .catch((err) => {
          this.forms.delete(formId);
          this.host.log('[Tappd SDK] Inline form fetch failed', err);
          return null;
        });
      this.forms.set(formId, p);
    }
    return p;
  }

  private show(entry: Mounted, form: PublicSignupForm): void {
    const el = entry.el;
    const variant = chooseFormVariant(form, this.host.getAnonymousId());
    const config = rewriteInlineActions(variant?.config || form.config);
    const session: FormSession = new FormSession(this.host, {
      form,
      config,
      variantId: variant?.id,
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
    if (seen.first) sendFormEvents(this.host, form.id, [{ type: 'view' }], variant?.id);
  }

  /**
   * tappd.closeIAM() / nextPage() / previousPage() links in HTML blocks call the SDK's global
   * handlers, which act on the popup on screen. Catch them first (capture phase) and apply
   * them to this form.
   */
  private routeTappdLinks(root: HTMLElement, entry: Mounted, session: FormSession): void {
    root.addEventListener('click', (e) => {
      const target = e.target as Element | null;
      const link = target && target.closest ? target.closest('a[href]') : null;
      if (!link || !root.contains(link)) return;
      const action = tappdLinkAction(link.getAttribute('href'));
      if (!action) return;
      e.preventDefault();
      e.stopPropagation();
      if (action === 'next') session.next();
      else if (action === 'previous') session.previous();
      else this.end(entry, session, 'button');
    }, true);
  }

  private end(entry: Mounted, session: FormSession, reason: FormEndReason): void {
    if (this.mounted.get(entry.el) !== entry || entry.session !== session || session.ended) return;
    const what = inlineEndAction(reason, session.submitted);
    if (what === 'keep') return;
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
