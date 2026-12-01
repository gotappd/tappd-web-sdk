/**
 * Spin-to-win wheel block for signup forms.
 *
 * The server draws the prize when the email is submitted; the wheel only animates to the
 * slice the server returned (wheelIndex). The browser never sees the odds. Slice labels
 * are copied into the block config by SignupForms before rendering (config.wheel.slices).
 *
 * Angles are measured clockwise from 12 o'clock, where the pointer sits.
 */
import type { Block } from '../types/inAppMessage';
export interface WheelBlockConfig {
    size?: number;
    colors?: string[];
    textColor?: string;
    borderColor?: string;
    pointerColor?: string;
    alignment?: 'left' | 'center' | 'right';
    padding?: number;
    slices?: string[];
    rimWidth?: number;
    rimLights?: boolean;
    lightColor?: string;
    hubText?: string;
    hubColor?: string;
    hubTextColor?: string;
    hubImage?: string;
    spinSeconds?: number;
    shadow?: 'none' | 'soft' | 'lifted';
    confetti?: boolean;
    confettiColors?: string[];
}
export declare const DEFAULT_WHEEL_COLORS: string[];
export interface WheelSliceShape {
    label: string;
    path: string;
    fill: string;
    textColor: string;
    centerAngle: number;
}
/** Black or white, whichever reads better on the fill. */
export declare function contrastText(hex: string): string;
/** Slice paths and colours in a 0..200 viewBox. `r` is the slice radius (98 in v1). */
export declare function wheelSlices(labels: string[], cfg?: WheelBlockConfig, r?: number): WheelSliceShape[];
export interface WheelGeometry {
    /** v1 look: no rim/hub/lights settings at all. */
    legacy: boolean;
    sliceR: number;
    rimR: number;
    rimStroke: number;
    hubR: number;
    labelX: number;
    labelRoom: number;
    pointerTip: number;
    lights: number;
}
/** Rim, hub and label positions for a config (contract: IAM_GAMES_PLAN "Game styling v2"). */
export declare function wheelGeometry(cfg?: WheelBlockConfig): WheelGeometry;
/** Spin length in ms: spinSeconds (2..10) or 4.5 s. */
export declare function wheelSpinMs(cfg?: WheelBlockConfig): number;
export declare function shadowFilter(shadow: unknown): string;
/** Hub text: up to 6 chars, sized to fit inside the hub. */
export declare function fitHubText(text: string, hubR: number): {
    text: string;
    fontSize: number;
};
/**
 * Rotation (degrees, clockwise) that brings slice `index` under the top pointer after
 * `turns` full turns. `jitter` (-1..1) moves the stop within the slice so it doesn't
 * always land dead centre; it stays clear of the slice edges.
 */
export declare function targetRotation(index: number, count: number, turns?: number, jitter?: number): number;
/**
 * Labels run from the rim towards the hub. The font shrinks so the label fits between
 * the hub and the rim (about 60 units, clear of the pointer); past 6px it is cut short instead.
 */
export declare function fitLabel(label: string, count: number, room?: number): {
    text: string;
    fontSize: number;
};
/** Wheel block: an SVG wheel with a pointer. Shows nothing when the form has no slices. */
export declare function renderWheelBlock(block: Block): HTMLElement;
/**
 * Spins the first wheel inside `root` to `index` and resolves when it stops. Resolves at
 * once when there is no wheel, so callers can always await it. `win` fires the wheel's
 * confetti (when the block has it on) after the stop.
 */
export declare function spinWheel(root: ParentNode | null | undefined, index: number, rand?: () => number, opts?: {
    win?: boolean;
}): Promise<void>;
/** v2: dims the other slices so the prize stands out once the wheel stops. */
export declare function markWinningSlice(wheel: HTMLElement, index: number): void;
/** Copies slice labels into every wheel block of a form config (top level and inside rows). */
export declare function fillWheelSlices(config: any, labels: string[]): any;
//# sourceMappingURL=wheel.d.ts.map