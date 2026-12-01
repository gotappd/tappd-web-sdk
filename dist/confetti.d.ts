/**
 * Lightweight confetti burst for game reveals. One fixed, click-through canvas over the page
 * that removes itself when the last piece falls. No-op with prefers-reduced-motion.
 */
export declare const DEFAULT_CONFETTI_COLORS: string[];
export declare function confettiColors(colors: unknown): string[];
/**
 * Fires a burst from the centre of `origin` (or the viewport centre). Resolves when done.
 * `count` is capped so low-end phones keep up.
 */
export declare function burstConfetti(origin: Element | null | undefined, colors?: unknown, count?: number): Promise<void>;
//# sourceMappingURL=confetti.d.ts.map