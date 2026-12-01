/**
 * In-app message game blocks: wheel, scratch and giftbox. Each render reads the shared
 * IamGameSession, so a result survives page navigation and is shown revealed straight away.
 */
import type { Block, ScratchBlockConfig } from '../types/inAppMessage';
import { IamGameSession } from '../iamGames';
/** Signup-form wheel wired to the message's game: slices are `config.game.prizes[].label`. */
export declare function renderIamWheelBlock(block: Block, session: IamGameSession): HTMLElement;
/** Mixes `hex` towards white (t > 0) or black (t < 0). Non-hex input comes back unchanged. */
export declare function shade(hex: string, t: number): string;
/** Card corner rule / mask for a shape (contract: IAM_GAMES_PLAN "Game styling v2"). */
export declare function scratchShapeStyle(cfg: ScratchBlockConfig, height: number): {
    radius: string;
    mask?: string;
};
/** Paints the cover fill + pattern over the whole canvas (before image and text). */
export declare function paintScratchCover(ctx: CanvasRenderingContext2D, w: number, h: number, cfg: ScratchBlockConfig, dpr?: number): void;
export declare function renderScratchBlock(block: Block, session: IamGameSession): HTMLElement;
export declare function renderGiftBoxBlock(block: Block, session: IamGameSession): HTMLElement;
//# sourceMappingURL=gameBlocks.d.ts.map