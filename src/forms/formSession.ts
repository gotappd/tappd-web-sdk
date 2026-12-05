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
import {
  collectFormFields,
  fillPlaceholders,
  pageStep,
  readSubmission,
  type PublicSignupForm,
} from './rules';
import { fillWheelSlices, spinWheel } from './wheel';
import { IamGameSession, findGameBlock } from '../iamGames';

/** Scratch / gift box: pause on the revealed prize before the next page. */
const GAME_REVEAL_PAUSE_MS = 1200;
const GAME_LOCKED_HINT = 'Enter your email to play';

export interface FormSessionHost {
  appId: string;
  apiUrl: string;
  getAnonymousId(): string;
  identify(externalId: string, email: string): Promise<void>;
  rememberEmail(email: string): void;
  log(...args: any[]): void;
}

export type FormEndReason = 'dismissed' | 'button' | 'completed';

export interface FormSessionOptions {
  form: PublicSignupForm;
  /** The design being shown: the form's own, or the A/B test variant picked for this visitor. */
  config: any;
  variantId?: string;
  /** Id of the rendered message (popups: `form_<id>`, which the SDK's close/next links use). */
  slotId: string;
  /** Draw the current page, replacing `previous`, and return the new element. */
  draw(message: any, options: any, previous: HTMLElement | null): HTMLElement;
  /** The visitor closed the form, or moved past its last page. */
  onEnd(reason: FormEndReason): void;
  /** The email step succeeded. */
  onSubmitted?(): void;
}

/** Blocks of a page, including those nested in rows. */
function pageBlocksDeep(blocks: any[] | undefined): any[] {
  const out: any[] = [];
  const walk = (list: any[] | undefined) => {
    for (const b of Array.isArray(list) ? list : []) {
      if (!b) continue;
      out.push(b);
      const cells = b?.config?.row?.cells;
      if (Array.isArray(cells)) for (const cell of cells) walk(cell);
    }
  };
  walk(blocks);
  return out;
}

/**
 * Scratch reveal text may use {{ wheel_prize }} / {{ discount_code }}. Those are filled per
 * render, before the prize is known, so turn them into game tokens the session fills on reveal.
 */
function scratchPlaceholdersToGameTokens(config: any): any {
  const walk = (v: any): any => {
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === 'object') {
      const out: any = {};
      for (const k of Object.keys(v)) out[k] = walk(v[k]);
      if (out.type === 'scratch' && typeof out.config?.scratch?.revealText === 'string') {
        const text = out.config.scratch.revealText
          .replace(/\{\{\s*wheel_prize\s*\}\}/g, '[[game.prize]]')
          .replace(/\{\{\s*discount_code\s*\}\}/g, '[[game.code]]');
        out.config = { ...out.config, scratch: { ...out.config.scratch, revealText: text } };
      }
      return out;
    }
    return v;
  };
  return walk(config);
}

/** Counts a view or close for the form's report. */
export function sendFormEvents(
  host: Pick<FormSessionHost, 'apiUrl' | 'appId'>,
  formId: string,
  events: { type: 'view' | 'close' }[],
  variantId?: string
): void {
  fetch(`${host.apiUrl}/forms/${encodeURIComponent(formId)}/events`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-App-Id': host.appId },
    body: JSON.stringify({ events, variantId }),
    keepalive: true,
  }).catch(() => undefined);
}

export class FormSession {
  readonly form: PublicSignupForm;
  readonly config: any;
  readonly variantId?: string;
  readonly slotId: string;
  element: HTMLElement | null = null;
  pageIndex = 0;
  values: { discount_code?: string | null; wheel_prize?: string | null } = {};
  stepToken?: string;
  submitted = false;
  busy = false;
  /** Set by the owner once the form is closed; late callbacks (fetch, timers) then do nothing. */
  ended = false;
  /** Scratch / gift box state (not used for the wheel, which keeps its own spin path). */
  game?: IamGameSession;

  constructor(private host: FormSessionHost, private opts: FormSessionOptions) {
    this.form = opts.form;
    this.config = opts.config;
    this.variantId = opts.variantId;
    this.slotId = opts.slotId;
    this.game = this.createGame();
  }

  end(): void {
    this.ended = true;
  }

  /** Next-page links only move past pages without a form step, so nobody skips the email step. */
  next(): void {
    if (this.ended) return;
    const step = pageStep(this.pages()[this.pageIndex]);
    if (step === 'email' || (step === 'phone' && !this.submitted)) return;
    this.advance();
  }

  previous(): void {
    if (this.ended || this.pageIndex === 0 || this.submitted) return;
    this.pageIndex -= 1;
    this.render();
  }

  pages(): any[] {
    return Array.isArray(this.config?.pages) ? this.config.pages : [];
  }

  /** The element whose controls belong to the form (the overlay for popups). */
  private scope(): HTMLElement | null {
    const root = this.element;
    if (!root) return null;
    return (root.closest('.tappd-message-overlay') as HTMLElement) || root;
  }

  /**
   * Scratch card or gift boxes: prizes are the form's wheel labels and the draw comes from the
   * email submit (no /play), so the game stays locked until handleSubmit unlocks it.
   */
  private createGame(): IamGameSession | undefined {
    const labels = (this.form.wheel || []).map((s) => String(s?.label ?? ''));
    if (!labels.length) return undefined;
    const config = this.config || {};
    const location = findGameBlock(config);
    if (!location || location.type === 'wheel') return undefined;
    const pages = Array.isArray(config.pages) ? config.pages : [];
    const page = pages[location.pageIndex];
    const pageBlocks = page?.blocks?.length ? page.blocks : config.blocks;
    // Skip the hint when the page's own copy already talks about the email.
    const mentionsEmail = pageBlocksDeep(pageBlocks).some((b) => {
      const text = b?.type === 'text' ? b.config?.text?.content : b?.type === 'html' ? b.config?.html?.content : '';
      return typeof text === 'string' && /e-?mail/i.test(text);
    });
    return new IamGameSession(
      { pages: config.pages, blocks: config.blocks, game: { prizes: labels.map((label) => ({ label })) } },
      {
        requestPlay: () => Promise.reject(new Error('Signup form games are played through the email submit')),
        locked: true,
        lockedHint: mentionsEmail ? '' : GAME_LOCKED_HINT,
        onRevealed: () => {
          setTimeout(() => {
            if (!this.ended && this.pageIndex === location.pageIndex) this.advance();
          }, GAME_REVEAL_PAUSE_MS);
        },
      }
    );
  }

  render(): void {
    if (this.ended) return;
    const pseudoMessage: any = {
      _id: this.slotId,
      // Steps advance only through a successful submit, so hide the generic Previous/Next buttons.
      config: {
        ...fillWheelSlices(
          fillPlaceholders(this.game ? scratchPlaceholdersToGameTokens(this.config) : this.config, this.values),
          (this.form.wheel || []).map((s) => s.label)
        ),
        showNavigationButtons: false,
      },
    };
    this.element = this.opts.draw(pseudoMessage, {
      currentPageIndex: this.pageIndex,
      game: this.game,
      onDismiss: () => this.opts.onEnd('dismissed'),
      onNavigatePage: (_id: string, pageIndex: number) => {
        this.pageIndex = pageIndex;
        this.render();
      },
      onButtonClick: (_id: string, link: string, _text: string, action?: any) => {
        if (action?.type === 'close') return this.opts.onEnd('button');
        // Inline embeds turn tappd.nextPage() / previousPage() links into these actions.
        if (action?.type === 'tappd_next') return this.next();
        if (action?.type === 'tappd_previous') return this.previous();
        const href = action?.link || link;
        // tappd.closeIAM() / nextPage() / previousPage() links are routed here by the SDK.
        if (!href || href === '#' || href.includes('tappd.')) return;
        if (action?.type === 'link' || !action) window.location.href = href;
      },
      onFormSubmit: (_id: string, data: Record<string, any>) => {
        this.handleSubmit(data);
      },
    }, this.element);
  }

  async handleSubmit(data: Record<string, any>): Promise<void> {
    if (this.ended || this.busy) return;
    const page = this.pages()[this.pageIndex];
    const step = pageStep(page);
    if (!step) return this.advance();
    if (step === 'phone' && !this.stepToken) return this.advance();

    const fields = collectFormFields(page);
    const parsed: any = readSubmission(step, data, fields);
    this.busy = true;
    this.setError(null);
    try {
      const res = await fetch(`${this.host.apiUrl}/forms/${encodeURIComponent(this.form.id)}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-App-Id': this.host.appId },
        body: JSON.stringify({
          step,
          ...parsed,
          stepToken: this.stepToken,
          variantId: this.variantId,
          anonymousId: this.host.getAnonymousId(),
          pageUrl: window.location.href,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok || body?.success === false) {
        this.setError(body?.message || 'Something went wrong. Please try again.');
        return;
      }
      const result = body?.data || {};
      if (step === 'email') {
        this.submitted = true;
        this.stepToken = result.stepToken;
        this.values = {
          discount_code: result.code || (result.pending ? this.form.pendingNotice || 'Check your inbox to confirm your email.' : null),
          wheel_prize: result.wheelIndex != null ? this.form.wheel?.[result.wheelIndex]?.label || null : null,
        };
        this.opts.onSubmitted?.();
        this.host.rememberEmail(parsed.email);
        if (result.externalId) this.host.identify(result.externalId, parsed.email).catch(() => undefined);
        if (result.code) this.applyShopifyDiscount(result.code);
        if (result.wheelIndex != null && this.game) {
          const prizeIndex = Number(result.wheelIndex);
          this.game.unlock({
            prizeIndex,
            label: this.form.wheel?.[prizeIndex]?.label || '',
            code: result.code || null,
            message: null,
          });
          // Game on this page: the customer scratches / picks a box, and onRevealed advances.
          // Otherwise fall through and show it revealed on the page it sits on.
          if (this.game.location?.pageIndex === this.pageIndex) {
            this.setSubmitting(true);
            return;
          }
        } else if (result.wheelIndex != null) {
          // Let the wheel land on the server's prize before showing the result page.
          this.setSubmitting(true);
          await spinWheel(this.scope(), Number(result.wheelIndex), Math.random, { win: !!result.code });
          if (this.ended) return;
        }
      }
      this.advance();
    } catch (err) {
      this.host.log('[Tappd SDK] Signup form submit failed', err);
      this.setError('Could not connect. Check your connection and try again.');
    } finally {
      if (!this.ended) this.busy = false;
    }
  }

  /** Next page, or end when the form has no more pages. */
  advance(): void {
    if (this.ended) return;
    if (this.pageIndex + 1 < this.pages().length) {
      this.pageIndex += 1;
      this.render();
    } else {
      this.opts.onEnd('completed');
    }
  }

  /** Greys out the form's controls while the wheel spins. */
  setSubmitting(on: boolean): void {
    const scope = this.scope();
    if (!scope) return;
    scope.querySelectorAll('form button, form input').forEach((el) => {
      (el as HTMLButtonElement | HTMLInputElement).disabled = on;
    });
  }

  setError(message: string | null): void {
    const scope = this.scope();
    if (!scope) return;
    scope.querySelectorAll('.tappd-form-error').forEach((el) => el.remove());
    if (!message) return;
    const form = scope.querySelector('.tappd-block-form');
    const note = document.createElement('div');
    note.className = 'tappd-form-error';
    note.setAttribute('role', 'alert');
    note.textContent = message;
    note.style.cssText = 'margin-top:8px;font-size:13px;line-height:1.4;color:#b42318;';
    (form || scope).appendChild(note);
  }

  /** On Shopify storefronts, visiting /discount/CODE stores the code for checkout. */
  private applyShopifyDiscount(code: string): void {
    if (!(window as any).Shopify?.shop) return;
    fetch(`/discount/${encodeURIComponent(code)}`, { credentials: 'same-origin', redirect: 'manual' }).catch(() => undefined);
  }
}
