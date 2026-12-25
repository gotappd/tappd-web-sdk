import type { IamPageNavigation } from '../pageNav';
/**
 * In-app message types — aligned with dashboard `apps/front/composables/types/inAppMessage.ts` and `cardBlocks.ts`.
 */
import type { CountdownSettings } from '../iamCountdown';
import type { ImageShape } from '../iamImageShape';
export type InAppMessageType = 'banner' | 'popup' | 'modal' | 'full_screen' | 'fullscreen' | 'notification';
export type BannerPosition = 'top' | 'bottom' | 'center';
export type AnimationType = 'slide' | 'fade' | 'none';
export type NotificationAnimationDirection = 'up' | 'down' | 'left' | 'right';
export type Alignment = 'left' | 'center' | 'right' | 'full' | 'justify';
export type BlockType = 'image' | 'text' | 'button' | 'html' | 'row' | 'form' | 'input' | 'spacer' | 'countdown' | 'wheel' | 'scratch' | 'giftbox';
/** Block types that are games (one per message; see docs/IAM_GAMES_PLAN.md). */
export type GameBlockType = 'wheel' | 'scratch' | 'giftbox';
export interface SpacingConfig {
    padding?: number;
    paddingTop?: number;
    paddingRight?: number;
    paddingBottom?: number;
    paddingLeft?: number;
    margin?: number;
    marginTop?: number;
    marginRight?: number;
    marginBottom?: number;
    marginLeft?: number;
}
export interface ImageBlockConfig extends SpacingConfig {
    url: string;
    alt?: string;
    /** Opens in the browser on tap. Doesn't count as a click on the message. */
    link?: string;
    width?: string;
    height?: string;
    alignment?: Alignment;
    /** Corner style; unset keeps square corners. */
    shape?: ImageShape;
    borderWidth?: number;
    borderColor?: string;
}
export interface TextBlockConfig extends SpacingConfig {
    content: string;
    alignment?: Alignment;
    fontSize?: string;
    fontWeight?: 'normal' | 'bold';
    color?: string;
}
export type ButtonActionType = 'none' | 'close' | 'track_event' | 'update_profile' | 'link'
/** Starts the game block on the current page. */
 | 'play_game'
/** Copies [[game.code]] to the clipboard; the label reads "Copied" for 2s. */
 | 'copy_code';
export interface ButtonAction {
    type: ButtonActionType;
    eventName?: string;
    eventProperties?: Record<string, any>;
    profileAttributes?: Record<string, string>;
    link?: string;
}
export interface ButtonBlockConfig extends SpacingConfig {
    text: string;
    link?: string;
    textColor?: string;
    backgroundColor?: string;
    /** CSS width (e.g. 'auto', '200px', '100%'). Ignored when alignment === 'full'. */
    width?: string;
    linkBehavior?: 'deeplink' | 'in_app' | 'browser';
    alignment?: Alignment;
    action?: ButtonAction;
}
export interface HtmlBlockConfig extends SpacingConfig {
    content: string;
}
export interface SpacerBlockConfig extends SpacingConfig {
    height?: number;
    backgroundColor?: string;
    showDivider?: boolean;
}
export interface CountdownBlockConfig extends SpacingConfig, CountdownSettings {
    variant?: 'boxes' | 'plain';
    size?: 'sm' | 'md' | 'lg';
    alignment?: 'left' | 'center' | 'right';
    showLabels?: boolean;
    digitColor?: string;
    labelColor?: string;
    boxColor?: string;
    /** What shows at zero: a message (default), the timer at zero, or nothing. */
    expiredBehavior?: 'text' | 'zero' | 'hide';
    expiredText?: string;
}
export interface ScratchBlockConfig {
    /** px, default 300, 160..480 */
    width?: number;
    /** px, default 160, 100..320 */
    height?: number;
    /** default '#9CA3AF' */
    coverColor?: string;
    /** Drawn over coverColor. Needs CORS headers, otherwise it is skipped. */
    coverImage?: string;
    /** default 'Scratch here' */
    coverText?: string;
    /** default '#FFFFFF' */
    coverTextColor?: string;
    /** default '#FFFFFF' */
    revealBackground?: string;
    /** default '#111827' */
    revealTextColor?: string;
    /** default '[[game.prize]]'; game tokens are filled in */
    revealText?: string;
    /** Share scratched before the cover clears, 0.2..0.9, default 0.5 */
    threshold?: number;
    /** default 12 */
    borderRadius?: number;
    alignment?: 'left' | 'center' | 'right';
    padding?: number;
    /** default 'rounded' (uses borderRadius) */
    shape?: 'rectangle' | 'rounded' | 'pill' | 'ticket' | 'circle';
    /** Stretch to the message width, keeping the width:height ratio. */
    fullWidth?: boolean;
    /** default 'solid' */
    coverStyle?: 'solid' | 'gradient' | 'foil';
    coverColor2?: string;
    coverPattern?: 'none' | 'dots' | 'stripes' | 'sparkle';
    /** Emoji or short text above the cover text */
    coverIcon?: string;
    coverSubtext?: string;
    /** px 12..40; default auto */
    coverTextSize?: number;
    /** px 0..8 */
    borderWidth?: number;
    borderColor?: string;
    borderStyle?: 'solid' | 'dashed';
    /** Background image of the prize side */
    revealImage?: string;
    /** px 12..48; default auto */
    revealTextSize?: number;
    /** Line under the prize; game tokens are filled in */
    revealSubtext?: string;
    /** Code chip under the prize, tap to copy */
    showCode?: boolean;
    brushSize?: 'small' | 'medium' | 'large';
    /** Idle animation until the first scratch */
    hint?: 'none' | 'shine' | 'swipe';
    /** Burst of confetti on a winning reveal. Default false (v1). */
    confetti?: boolean;
    /** 1..6 hex colors; default theme palette */
    confettiColors?: string[];
    shadow?: 'none' | 'soft' | 'lifted';
}
export interface GiftBoxBlockConfig {
    /** 2..6, default 3 */
    count?: number;
    /** px per box, default 84, 56..140 */
    size?: number;
    /** default '#DC2626' */
    boxColor?: string;
    /** default '#FBBF24' */
    ribbonColor?: string;
    /** default: inherits the text colour */
    revealTextColor?: string;
    alignment?: 'left' | 'center' | 'right';
    padding?: number;
    /** 2..6 colors cycled per box; overrides boxColor */
    boxColors?: string[];
    boxMark?: 'none' | 'question' | 'number';
    markColor?: string;
    idleAnimation?: 'none' | 'wiggle' | 'float' | 'pulse';
    /** px 4..40, default 12 */
    gap?: number;
    revealStyle?: 'text' | 'badge';
    /** Badge fill (revealStyle 'badge') */
    revealBackground?: string;
    showCode?: boolean;
    /** Fade the boxes that weren't picked. Default true. */
    dimOthers?: boolean;
    /** Burst of confetti on a winning reveal. Default false (v1). */
    confetti?: boolean;
    /** 1..6 hex colors; default theme palette */
    confettiColors?: string[];
    shadow?: 'none' | 'soft' | 'lifted';
}
/** What the server drew. Present on `config.game.result` once the message has been played. */
export interface IamGameResult {
    prizeIndex: number;
    label: string;
    code: string | null;
    message: string | null;
}
/** Prize as delivered to the device (odds and discount ids are stripped server-side). */
export interface IamGamePrize {
    label: string;
    message?: string;
    /** Counts as a win (confetti). Unset: a win when the result has a code. */
    win?: boolean;
}
/** Delivered shape of `config.game`. */
export interface IamGameConfig {
    prizes: IamGamePrize[];
    /** Page to show after the reveal; default: next page if any. */
    revealPageIndex?: number;
    /** Delay before moving to revealPageIndex, default 1500. */
    autoAdvanceMs?: number;
    result?: IamGameResult | null;
}
/** POST /in-app-messages/:messageId/play → data */
export interface IamGamePlayResponse extends IamGameResult {
    alreadyPlayed?: boolean;
}
export interface RowBlockConfig {
    columns: number;
    cells: Block[][];
    /** Stack the columns vertically on screens up to 600px wide. */
    stackOnMobile?: boolean;
    pin?: 'none' | 'top' | 'bottom';
    backgroundColor?: string;
    borderWidth?: number;
    borderStyle?: 'none' | 'solid' | 'dashed' | 'dotted';
    borderColor?: string;
    borderRadius?: number;
    padding?: number;
    paddingTop?: number;
    paddingRight?: number;
    paddingBottom?: number;
    paddingLeft?: number;
    margin?: number;
    marginTop?: number;
    marginRight?: number;
    marginBottom?: number;
    marginLeft?: number;
    gap?: number;
}
export type InputType = 'text' | 'email' | 'tel' | 'number' | 'date' | 'textarea' | 'select' | 'radio' | 'checkbox' | 'checkbox_group' | 'multiselect';
export interface InputField extends SpacingConfig {
    id: string;
    label: string;
    name: string;
    type: InputType;
    placeholder?: string;
    required?: boolean;
    defaultValue?: string;
    options?: string[];
    pii?: boolean;
    validation?: {
        min?: number;
        max?: number;
        pattern?: string;
    };
}
export interface FormBlockConfig extends SpacingConfig {
    fields: InputField[];
    /** Colour for field labels (e.g. white on a dark background). */
    labelColor?: string;
    submitButtonText?: string;
    submitButtonTextColor?: string;
    submitButtonBackgroundColor?: string;
    submitButtonAlignment?: Exclude<Alignment, 'justify'>;
    submitButtonWidth?: string;
    submitAction?: {
        type: 'track_event' | 'update_profile' | 'both';
        eventName?: string;
        eventProperties?: Record<string, string>;
        profileAttributes?: Record<string, string>;
        mappedEventPropertiesOnly?: boolean;
        mappedProfileOnly?: boolean;
    };
    alignment?: Alignment;
    privacyNoticeHtml?: string;
    consentFieldId?: string;
}
export interface BlockConfig {
    image?: ImageBlockConfig;
    text?: TextBlockConfig;
    button?: ButtonBlockConfig;
    html?: HtmlBlockConfig;
    row?: RowBlockConfig;
    form?: FormBlockConfig;
    input?: InputField;
    spacer?: SpacerBlockConfig;
    countdown?: CountdownBlockConfig;
    /** Spin-to-win wheel (signup forms only); see forms/wheel.ts. */
    wheel?: import('../forms/wheel').WheelBlockConfig;
    /** Scratch & reveal (in-app messages only). */
    scratch?: ScratchBlockConfig;
    /** Pick a gift (in-app messages only). */
    giftbox?: GiftBoxBlockConfig;
}
export interface Block {
    id: string;
    type: BlockType;
    order: number;
    config: BlockConfig;
}
export interface InAppMessagePage {
    id: string;
    name: string;
    blocks: Block[];
    settings?: {
        backgroundColor?: string;
        backgroundOpacity?: number;
        backgroundImage?: string;
        backgroundImageEnabled?: boolean;
        maxWidth?: string;
        borderRadius?: string;
        [key: string]: any;
    };
}
export interface MessageContainerSettings {
    displayType?: InAppMessageType;
    widthMode?: 'full' | 'custom';
    customWidth?: string;
    maxWidth?: string;
    maxWidthUnit?: 'px' | 'em' | '%';
    padding?: number;
    margin?: number;
    viewportPadding?: number;
    backgroundColor?: string;
    backgroundOpacity?: number;
    backgroundImage?: string;
    backgroundImageEnabled?: boolean;
    borderWidth?: number;
    borderStyle?: 'solid' | 'dashed' | 'dotted' | 'none';
    borderColor?: string;
    borderRadius?: number;
    showCloseButton?: boolean;
    closeButtonPosition?: 'top-right' | 'top-left' | 'bottom-right' | 'bottom-left';
    closeButtonStyle?: {
        size?: number;
        color?: string;
        icon?: string;
    };
    notificationAnimation?: NotificationAnimationDirection;
    notificationPosition?: 'top' | 'bottom' | 'left' | 'right';
}
export interface ContentSettings {
    defaultFontFamily?: string;
    customFonts?: string[];
    contentAlignment?: 'left' | 'center' | 'right';
    defaultFontSize?: string;
    defaultLineHeight?: string;
    defaultTextColor?: string;
}
export interface TriggerConfig {
    type: 'delay' | 'event' | 'page_visit' | 'immediate';
    delay?: {
        value: number;
        unit: 'seconds' | 'minutes' | 'hours';
    };
    eventName?: string;
    pagePath?: string;
    conditions?: any;
}
export interface ExpirationConfig {
    type: 'duration' | 'event' | 'never';
    duration?: {
        value: number;
        unit: 'minutes' | 'hours' | 'days';
    };
    eventName?: string;
    conditions?: any;
}
export interface InAppMessageConfig {
    messageType?: InAppMessageType;
    blocks?: Block[];
    pages?: InAppMessagePage[];
    position?: BannerPosition;
    animation?: AnimationType;
    backgroundColor?: string;
    dismissible?: boolean;
    closeButton?: boolean;
    showCloseButton?: boolean;
    showNavigationButtons?: boolean;
    /** Designed page buttons (src/pageNav.ts). Without it the classic Previous / Next buttons show. */
    pageNavigation?: IamPageNavigation;
    closeButtonPosition?: 'top-right' | 'top-left' | 'bottom-right' | 'bottom-left';
    overlay?: boolean;
    overlayOpacity?: number;
    notificationAnimation?: NotificationAnimationDirection;
    notificationPosition?: 'top' | 'bottom' | 'left' | 'right';
    containerSettings?: MessageContainerSettings;
    contentSettings?: ContentSettings;
    /** Prizes for the message's game block (wheel / scratch / giftbox). */
    game?: IamGameConfig;
    triggerConfig?: TriggerConfig;
    expirationConfig?: ExpirationConfig;
    version?: string;
}
export interface InAppMessage {
    _id: string;
    workspaceId: string;
    journeyId: string;
    enrollmentId: string;
    stepId: string;
    customerId: string;
    config: InAppMessageConfig;
    triggerConfig?: TriggerConfig;
    expirationConfig?: ExpirationConfig;
    status: 'pending' | 'delivered' | 'expired' | 'dismissed';
    triggeredAt?: Date | string;
    expiresAt?: Date | string;
    deliveredAt?: Date | string;
    dismissedAt?: Date | string;
    createdAt?: Date | string;
    updatedAt?: Date | string;
    journeyRecurring?: boolean;
}
//# sourceMappingURL=inAppMessage.d.ts.map