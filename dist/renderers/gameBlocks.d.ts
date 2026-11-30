/**
 * In-app message game blocks: wheel, scratch and giftbox. Each render reads the shared
 * IamGameSession, so a result survives page navigation and is shown revealed straight away.
 */
import type { Block } from '../types/inAppMessage';
import { IamGameSession } from '../iamGames';
/** Signup-form wheel wired to the message's game: slices are `config.game.prizes[].label`. */
export declare function renderIamWheelBlock(block: Block, session: IamGameSession): HTMLElement;
export declare function renderScratchBlock(block: Block, session: IamGameSession): HTMLElement;
export declare function renderGiftBoxBlock(block: Block, session: IamGameSession): HTMLElement;
//# sourceMappingURL=gameBlocks.d.ts.map