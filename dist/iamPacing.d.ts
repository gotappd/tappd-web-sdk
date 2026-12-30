/**
 * In-app message pacing: how many messages one session may show.
 *
 * The workspace picks the mode (Settings → General → Sending) and the API sends it with the
 * messages as `inAppPacing`:
 * - sequential: closing a message shows the next one (how the SDK always worked);
 * - one_per_session: one scheduled message per session, plus messages triggered by something the
 *   person did (one per event, MAX_EVENT_MESSAGES in total). Critical messages skip the limits.
 *
 * A session ends after `gapMs` without activity. The state is saved on the device, so page loads
 * and app restarts continue the same session.
 *
 * Pure functions, no storage. Same file in web-sdk and react-native-mobile-sdk; the Flutter port
 * is lib/src/iam/iam_pacing.dart. Keep the three in step.
 */
export type IamPacingMode = 'one_per_session' | 'sequential';
/** Messages triggered by an event that one session may show, one per event name. */
export declare const MAX_EVENT_MESSAGES = 2;
/** An event-started journey message counts as a reaction to the event for this long. */
export declare const EVENT_FRESH_MS: number;
export interface IamPacingState {
    mode: IamPacingMode;
    /** Last activity (ms). 0 = no session yet. */
    lastAt: number;
    /** This session already showed its scheduled message. */
    scheduledShown: boolean;
    /** Events this session already showed a message for. */
    events: string[];
    /** Messages that lost their turn: each waits until its event happens again after `at`. */
    held: Record<string, {
        event: string;
        at: number;
    }>;
}
export declare function emptyPacingState(mode?: IamPacingMode): IamPacingState;
export declare function normalizePacingMode(raw: unknown): IamPacingMode;
/** Reads saved state; anything unusable becomes an empty state. */
export declare function parsePacingState(raw: string | null | undefined): IamPacingState;
/** Records activity. After `gapMs` without any, a new session starts with nothing shown. */
export declare function touchPacing(state: IamPacingState, now: number, gapMs: number): IamPacingState;
/** The event a message reacts to, or null when it is a scheduled message. */
export declare function pacingEventOf(message: any, now: number): string | null;
/**
 * Picks the message to show from `sorted` (eligible messages, highest priority first), or null.
 * Returns the state too: event messages that lose their turn are held until the event repeats.
 */
export declare function pickPacedMessage(sorted: any[], state: IamPacingState, now: number, lastEventAt: (eventName: string) => number | undefined): {
    message: any | null;
    state: IamPacingState;
};
/**
 * Records that `message` was shown, and holds the other waiting messages for the same event.
 * `waiting` is every message the device knows about.
 */
export declare function recordPacedMessage(state: IamPacingState, message: any, now: number, waiting: any[]): IamPacingState;
//# sourceMappingURL=iamPacing.d.ts.map