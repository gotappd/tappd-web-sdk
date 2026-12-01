/**
 * In-app message games (wheel, scratch, giftbox): shared helpers and per-message state.
 * Contract: docs/IAM_GAMES_PLAN.md. The server draws the prize (POST /in-app-messages/:id/play);
 * the device only animates to it.
 *
 * Pages re-render from config on every navigation, so the result lives in an IamGameSession
 * the SDK keeps per message id, and every render reads from it.
 */
import type { Block, GameBlockType, IamGameConfig, IamGamePlayResponse, IamGameResult, InAppMessageConfig } from './types/inAppMessage';
export declare const GAME_BLOCK_TYPES: GameBlockType[];
export declare const DEFAULT_AUTO_ADVANCE_MS = 1500;
export declare function isGameBlockType(type: unknown): type is GameBlockType;
export declare function escapeHtml(value: string): string;
export declare function hasGameTokens(text: unknown): boolean;
/**
 * Fills [[game.prize]], [[game.code]] and [[game.message]]. Without a result every token
 * becomes an empty string; a null code or message does too. `escape` runs on each inserted
 * value (pass escapeHtml for HTML contexts); the surrounding text is left alone.
 */
export declare function replaceGameTokens(text: string, result: IamGameResult | null | undefined, escape?: (value: string) => string): string;
/** True when a text, button or html block contains game tokens (rows are not looked into). */
export declare function blockHasGameTokens(block: Block): boolean;
/**
 * Copy of `block` with game tokens filled in text, button and html content. Text and button
 * values are inserted raw because their renderers escape (or use textContent); html values
 * are escaped here. Returns the block itself when it has no tokens.
 */
export declare function applyGameTokensToBlock(block: Block, result: IamGameResult | null | undefined): Block;
export interface GameBlockLocation {
    blockId: string;
    type: GameBlockType;
    pageIndex: number;
}
/** First game block of the message, looking through pages (or top-level blocks) and rows. */
export declare function findGameBlock(config: InAppMessageConfig | null | undefined): GameBlockLocation | null;
/**
 * Page to move to after the reveal: revealPageIndex when valid, else the next page if there
 * is one. Null means stay (also when the target is the current page).
 */
export declare function resolveRevealPageIndex(game: Pick<IamGameConfig, 'revealPageIndex'> | null | undefined, currentPageIndex: number, pageCount: number): number | null;
/**
 * Share (0..1) of sampled pixels whose alpha is below `alphaCutoff`, from canvas RGBA data.
 * Looks at every `step`-th pixel so a full card costs a few thousand reads.
 */
export declare function scratchedShare(data: ArrayLike<number>, step?: number, alphaCutoff?: number): number;
/** Clamps the scratch threshold to 0.2..0.9 (default 0.5). */
export declare function scratchThreshold(value: unknown): number;
/** Normalises a /play response (or `config.game.result`). Throws when it isn't usable. */
export declare function parseGameResult(raw: any, prizeCount?: number): IamGamePlayResponse;
export declare function prefersReducedMotion(): boolean;
/** navigator.clipboard with a textarea + execCommand fallback. */
export declare function copyToClipboard(text: string): Promise<boolean>;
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
/**
 * Per-message game state. Survives page navigation (the SDK keeps one per message id);
 * renderers read `result` / `revealed` on every render.
 */
export declare class IamGameSession {
    private deps;
    readonly game: IamGameConfig;
    readonly location: GameBlockLocation | null;
    result: IamGameResult | null;
    /** True once the customer has seen the prize (tokens are filled from then on). */
    revealed: boolean;
    /** Giftbox: which box was opened, so it stays open after navigation. */
    chosenBox: number | null;
    private pending;
    private handle;
    private tokenBlocks;
    private advanceTimer;
    private played;
    /** Signup forms: inert until unlock(). */
    locked: boolean;
    readonly lockedHint: string;
    constructor(config: InAppMessageConfig, deps: IamGameSessionDeps);
    /**
     * Signup forms: the prize arrived with the form submit. The game on the current page
     * becomes playable and reveals this result; pages rendered later show it revealed.
     */
    unlock(result: IamGameResult): void;
    get prizeLabels(): string[];
    /**
     * Whether the drawn prize counts as a win (confetti): the prize's `win` flag, or, when
     * unset, whether the result carries a code.
     */
    isWin(result?: IamGameResult | null): boolean;
    /** Only the first game block of the message is wired. */
    isGameBlock(blockId: string): boolean;
    get busy(): boolean;
    /** Result to fill tokens with: null until the prize has been revealed. */
    get tokenResult(): IamGameResult | null;
    /**
     * Called before each render of the message. A result that exists by now is shown as
     * revealed (e.g. the customer navigated away mid-animation).
     */
    beginRender(): void;
    setHandle(handle: IamGameHandle): void;
    registerTokenBlock(el: HTMLElement, render: () => HTMLElement): void;
    /** Asks the server for the prize once; double taps share the same request. */
    ensureResult(): Promise<IamGameResult>;
    /** The prize is now visible: fill tokens on the page and schedule the reveal page. */
    completeReveal(): void;
    private scheduleAdvance;
    cancelAdvance(): void;
    /** `play_game` button: starts the game block on the current page, if any. */
    play(): void;
    /** `copy_code` button. False when there is no code yet. */
    copyCode(): Promise<boolean>;
}
//# sourceMappingURL=iamGames.d.ts.map