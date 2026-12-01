/**
 * In-app message games (wheel, scratch, giftbox): shared helpers and per-message state.
 * Contract: docs/IAM_GAMES_PLAN.md. The server draws the prize (POST /in-app-messages/:id/play);
 * the device only animates to it.
 *
 * Pages re-render from config on every navigation, so the result lives in an IamGameSession
 * the SDK keeps per message id, and every render reads from it.
 */
import type {
  Block,
  GameBlockType,
  IamGameConfig,
  IamGamePlayResponse,
  IamGameResult,
  InAppMessageConfig,
} from './types/inAppMessage';

export const GAME_BLOCK_TYPES: GameBlockType[] = ['wheel', 'scratch', 'giftbox'];
export const DEFAULT_AUTO_ADVANCE_MS = 1500;

const TOKEN_RE = /\[\[\s*game\.(prize|code|message)\s*\]\]/g;

export function isGameBlockType(type: unknown): type is GameBlockType {
  return type === 'wheel' || type === 'scratch' || type === 'giftbox';
}

export function escapeHtml(value: string): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function hasGameTokens(text: unknown): boolean {
  if (typeof text !== 'string' || text.indexOf('[[') === -1) return false;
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
export function replaceGameTokens(
  text: string,
  result: IamGameResult | null | undefined,
  escape?: (value: string) => string
): string {
  if (typeof text !== 'string' || text.indexOf('[[') === -1) return text;
  return text.replace(TOKEN_RE, (_m, key: string) => {
    let value = '';
    if (result) {
      if (key === 'prize') value = result.label || '';
      else if (key === 'code') value = result.code || '';
      else value = result.message || '';
    }
    return escape ? escape(value) : value;
  });
}

function blockHasTokens(block: Block): boolean {
  const c: any = block?.config || {};
  if (block.type === 'text') return hasGameTokens(c.text?.content);
  if (block.type === 'button') return hasGameTokens(c.button?.text);
  if (block.type === 'html') return hasGameTokens(c.html?.content);
  return false;
}

/** True when a text, button or html block contains game tokens (rows are not looked into). */
export function blockHasGameTokens(block: Block): boolean {
  return !!block && blockHasTokens(block);
}

/**
 * Copy of `block` with game tokens filled in text, button and html content. Text and button
 * values are inserted raw because their renderers escape (or use textContent); html values
 * are escaped here. Returns the block itself when it has no tokens.
 */
export function applyGameTokensToBlock(block: Block, result: IamGameResult | null | undefined): Block {
  if (!blockHasGameTokens(block)) return block;
  const c: any = block.config;
  const config: any = { ...c };
  if (block.type === 'text') config.text = { ...c.text, content: replaceGameTokens(c.text.content, result) };
  if (block.type === 'button') config.button = { ...c.button, text: replaceGameTokens(c.button.text, result) };
  if (block.type === 'html') config.html = { ...c.html, content: replaceGameTokens(c.html.content, result, escapeHtml) };
  return { ...block, config };
}

export interface GameBlockLocation {
  blockId: string;
  type: GameBlockType;
  pageIndex: number;
}

/** First game block of the message, looking through pages (or top-level blocks) and rows. */
export function findGameBlock(config: InAppMessageConfig | null | undefined): GameBlockLocation | null {
  if (!config) return null;
  const search = (blocks: any[] | undefined): Block | null => {
    const sorted = Array.isArray(blocks) ? [...blocks].sort((a, b) => (a?.order ?? 0) - (b?.order ?? 0)) : [];
    for (const b of sorted) {
      if (!b) continue;
      if (isGameBlockType(b.type)) return b;
      if (b.type === 'row' && Array.isArray(b.config?.row?.cells)) {
        for (const cell of b.config.row.cells) {
          const hit = search(cell);
          if (hit) return hit;
        }
      }
    }
    return null;
  };
  const pages = Array.isArray(config.pages) && config.pages.length ? config.pages : null;
  if (pages) {
    for (let i = 0; i < pages.length; i++) {
      // Same fallback as the renderer: an empty page shows the top-level blocks.
      const blocks = pages[i]?.blocks?.length ? pages[i].blocks : config.blocks;
      const hit = search(blocks);
      if (hit) return { blockId: String(hit.id), type: hit.type as GameBlockType, pageIndex: i };
    }
    return null;
  }
  const hit = search(config.blocks);
  return hit ? { blockId: String(hit.id), type: hit.type as GameBlockType, pageIndex: 0 } : null;
}

/**
 * Page to move to after the reveal: revealPageIndex when valid, else the next page if there
 * is one. Null means stay (also when the target is the current page).
 */
export function resolveRevealPageIndex(
  game: Pick<IamGameConfig, 'revealPageIndex'> | null | undefined,
  currentPageIndex: number,
  pageCount: number
): number | null {
  if (pageCount <= 1) return null;
  const wanted = game?.revealPageIndex;
  let target: number | null = null;
  if (typeof wanted === 'number' && Number.isInteger(wanted) && wanted >= 0 && wanted < pageCount) target = wanted;
  else if (currentPageIndex + 1 < pageCount) target = currentPageIndex + 1;
  return target === null || target === currentPageIndex ? null : target;
}

/**
 * Share (0..1) of sampled pixels whose alpha is below `alphaCutoff`, from canvas RGBA data.
 * Looks at every `step`-th pixel so a full card costs a few thousand reads.
 */
export function scratchedShare(data: ArrayLike<number>, step = 16, alphaCutoff = 128): number {
  const pixels = Math.floor(data.length / 4);
  if (!pixels) return 0;
  const s = Math.max(1, Math.floor(step));
  let seen = 0;
  let clear = 0;
  for (let p = 0; p < pixels; p += s) {
    seen++;
    if (data[p * 4 + 3] < alphaCutoff) clear++;
  }
  return seen ? clear / seen : 0;
}

/** Clamps the scratch threshold to 0.2..0.9 (default 0.5). */
export function scratchThreshold(value: unknown): number {
  const n = Number(value);
  if (!isFinite(n) || value === null || value === undefined || value === '') return 0.5;
  return Math.max(0.2, Math.min(0.9, n));
}

/** Normalises a /play response (or `config.game.result`). Throws when it isn't usable. */
export function parseGameResult(raw: any, prizeCount?: number): IamGamePlayResponse {
  const idx = Number(raw?.prizeIndex);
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

export function prefersReducedMotion(): boolean {
  try {
    return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
  } catch {
    return false;
  }
}

/** navigator.clipboard with a textarea + execCommand fallback. */
export async function copyToClipboard(text: string): Promise<boolean> {
  if (!text) return false;
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard && window.isSecureContext !== false) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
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
  } catch {
    return false;
  }
}

/** What a rendered game block exposes to the session (one per render of its page). */
export interface IamGameHandle {
  blockId: string;
  /** Starts the game from a `play_game` button. */
  play(): void;
  /** Signup forms: the game becomes playable (the prize is already known). */
  unlock?(): void;
}

export interface IamGameSessionDeps {
  /** POST /play; resolves with the data object. */
  requestPlay: () => Promise<any>;
  /** Called once per session when a result comes back from /play. */
  onPlayed?: (result: IamGameResult, alreadyPlayed: boolean) => void;
  /** Current page while the message is on screen, or null once it is gone. */
  getPageIndex?: () => number | null;
  pageCount?: () => number;
  navigate?: (pageIndex: number) => void;
  /**
   * Signup forms: the game renders but can't be played until unlock() hands it the prize
   * from the form submit. Default false.
   */
  locked?: boolean;
  /** Optional line shown under a locked game, e.g. "Enter your email to play". */
  lockedHint?: string;
  /** Called after a live reveal (not when a result is shown revealed on render). */
  onRevealed?: () => void;
}

interface TokenBlockEntry {
  el: HTMLElement;
  render: () => HTMLElement;
}

/**
 * Per-message game state. Survives page navigation (the SDK keeps one per message id);
 * renderers read `result` / `revealed` on every render.
 */
export class IamGameSession {
  readonly game: IamGameConfig;
  readonly location: GameBlockLocation | null;
  result: IamGameResult | null;
  /** True once the customer has seen the prize (tokens are filled from then on). */
  revealed: boolean;
  /** Giftbox: which box was opened, so it stays open after navigation. */
  chosenBox: number | null = null;
  private pending: Promise<IamGameResult> | null = null;
  private handle: IamGameHandle | null = null;
  private tokenBlocks: TokenBlockEntry[] = [];
  private advanceTimer: ReturnType<typeof setTimeout> | null = null;
  private played = false;
  /** Signup forms: inert until unlock(). */
  locked: boolean;
  readonly lockedHint: string;

  constructor(config: InAppMessageConfig, private deps: IamGameSessionDeps) {
    this.game = config.game || { prizes: [] };
    this.location = findGameBlock(config);
    let initial: IamGameResult | null = null;
    if (this.game.result) {
      try {
        const r = parseGameResult(this.game.result);
        initial = { prizeIndex: r.prizeIndex, label: r.label, code: r.code, message: r.message };
      } catch {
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
  unlock(result: IamGameResult): void {
    this.result = result;
    this.played = true;
    this.locked = false;
    try {
      this.handle?.unlock?.();
    } catch {
      // the next render shows it revealed anyway
    }
  }

  get prizeLabels(): string[] {
    return (Array.isArray(this.game.prizes) ? this.game.prizes : []).map((p) => String(p?.label ?? ''));
  }

  /**
   * Whether the drawn prize counts as a win (confetti): the prize's `win` flag, or, when
   * unset, whether the result carries a code.
   */
  isWin(result: IamGameResult | null = this.result): boolean {
    if (!result) return false;
    const prize = Array.isArray(this.game.prizes) ? this.game.prizes[result.prizeIndex] : undefined;
    if (prize && typeof prize.win === 'boolean') return prize.win;
    return !!result.code;
  }

  /** Only the first game block of the message is wired. */
  isGameBlock(blockId: string): boolean {
    return !!this.location && this.location.blockId === String(blockId);
  }

  get busy(): boolean {
    return !!this.pending;
  }

  /** Result to fill tokens with: null until the prize has been revealed. */
  get tokenResult(): IamGameResult | null {
    return this.revealed ? this.result : null;
  }

  /**
   * Called before each render of the message. A result that exists by now is shown as
   * revealed (e.g. the customer navigated away mid-animation).
   */
  beginRender(): void {
    this.tokenBlocks = [];
    this.handle = null;
    if (this.result) this.revealed = true;
  }

  setHandle(handle: IamGameHandle): void {
    if (!this.handle) this.handle = handle;
  }

  registerTokenBlock(el: HTMLElement, render: () => HTMLElement): void {
    this.tokenBlocks.push({ el, render });
  }

  /** Asks the server for the prize once; double taps share the same request. */
  ensureResult(): Promise<IamGameResult> {
    if (this.result) return Promise.resolve(this.result);
    if (this.locked) return Promise.reject(new Error('Game is locked'));
    if (this.pending) return this.pending;
    this.pending = Promise.resolve()
      .then(() => this.deps.requestPlay())
      .then((data) => {
        const r = parseGameResult(data, this.prizeLabels.length);
        this.result = { prizeIndex: r.prizeIndex, label: r.label, code: r.code, message: r.message };
        this.pending = null;
        if (!this.played) {
          this.played = true;
          try {
            this.deps.onPlayed?.(this.result, !!r.alreadyPlayed);
          } catch {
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
  completeReveal(): void {
    if (this.revealed) return;
    this.revealed = true;
    const entries = this.tokenBlocks;
    this.tokenBlocks = [];
    for (const entry of entries) {
      if (!entry.el.isConnected) continue;
      try {
        const next = entry.render();
        entry.el.replaceWith(next);
      } catch {
        // leave the old element
      }
    }
    this.scheduleAdvance();
    try {
      this.deps.onRevealed?.();
    } catch {
      // ignore
    }
  }

  private scheduleAdvance(): void {
    const page = this.deps.getPageIndex?.();
    const count = this.deps.pageCount?.() ?? 0;
    if (page === null || page === undefined) return;
    const target = resolveRevealPageIndex(this.game, page, count);
    if (target === null) return;
    const delay = Math.max(0, Number(this.game.autoAdvanceMs ?? DEFAULT_AUTO_ADVANCE_MS) || 0);
    this.cancelAdvance();
    this.advanceTimer = setTimeout(() => {
      this.advanceTimer = null;
      // Only if the customer is still looking at the game page.
      if (this.deps.getPageIndex?.() === page) this.deps.navigate?.(target);
    }, delay);
  }

  cancelAdvance(): void {
    if (this.advanceTimer) clearTimeout(this.advanceTimer);
    this.advanceTimer = null;
  }

  /** `play_game` button: starts the game block on the current page, if any. */
  play(): void {
    if (this.locked || (this.result && this.revealed)) return;
    this.handle?.play();
  }

  /** `copy_code` button. False when there is no code yet. */
  copyCode(): Promise<boolean> {
    const code = this.revealed ? this.result?.code : null;
    return code ? copyToClipboard(code) : Promise.resolve(false);
  }
}
