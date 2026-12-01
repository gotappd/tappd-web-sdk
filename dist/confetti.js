/**
 * Lightweight confetti burst for game reveals. One fixed, click-through canvas over the page
 * that removes itself when the last piece falls. No-op with prefers-reduced-motion.
 */
export const DEFAULT_CONFETTI_COLORS = ['#F43F5E', '#F59E0B', '#10B981', '#3B82F6', '#A855F7'];
const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
function reducedMotion() {
    var _a;
    try {
        return typeof window !== 'undefined' && ((_a = window.matchMedia) === null || _a === void 0 ? void 0 : _a.call(window, '(prefers-reduced-motion: reduce)').matches) === true;
    }
    catch (_b) {
        return false;
    }
}
export function confettiColors(colors) {
    const list = Array.isArray(colors) ? colors.filter((c) => typeof c === 'string' && HEX.test(c.trim())).map((c) => c.trim()) : [];
    return list.length ? list.slice(0, 6) : DEFAULT_CONFETTI_COLORS;
}
/**
 * Fires a burst from the centre of `origin` (or the viewport centre). Resolves when done.
 * `count` is capped so low-end phones keep up.
 */
export function burstConfetti(origin, colors, count = 140) {
    if (typeof document === 'undefined' || typeof window === 'undefined' || reducedMotion())
        return Promise.resolve();
    const palette = confettiColors(colors);
    const canvas = document.createElement('canvas');
    canvas.className = 'tappd-confetti';
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:2147483647;';
    const ctx = canvas.getContext('2d');
    if (!ctx)
        return Promise.resolve();
    const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    canvas.width = Math.round(vw * dpr);
    canvas.height = Math.round(vh * dpr);
    document.body.appendChild(canvas);
    let ox = vw / 2;
    let oy = vh / 2;
    try {
        const r = origin === null || origin === void 0 ? void 0 : origin.getBoundingClientRect();
        if (r && r.width) {
            ox = r.left + r.width / 2;
            oy = r.top + r.height / 2;
        }
    }
    catch (_a) {
        // keep the viewport centre
    }
    const n = Math.max(20, Math.min(220, count));
    const scale = Math.max(0.7, Math.min(1.3, Math.min(vw, vh) / 700));
    const pieces = [];
    for (let i = 0; i < n; i++) {
        // Mostly upward, fanned out to both sides.
        const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.25;
        const speed = (7 + Math.random() * 9) * scale;
        pieces.push({
            x: ox,
            y: oy,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - 2 * scale,
            rot: Math.random() * Math.PI * 2,
            vr: (Math.random() - 0.5) * 0.35,
            w: (6 + Math.random() * 6) * scale,
            h: (8 + Math.random() * 8) * scale,
            color: palette[i % palette.length],
            shape: (i % 7 === 0 ? 1 : i % 5 === 0 ? 2 : 0),
            wobble: Math.random() * Math.PI * 2,
        });
    }
    const gravity = 0.32 * scale;
    const drag = 0.985;
    const start = performance.now();
    const maxMs = 3200;
    return new Promise((resolve) => {
        const frame = (now) => {
            const t = now - start;
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.clearRect(0, 0, vw, vh);
            let alive = 0;
            const fade = t > maxMs - 700 ? Math.max(0, (maxMs - t) / 700) : 1;
            for (const p of pieces) {
                p.vx *= drag;
                p.vy = p.vy * drag + gravity;
                p.wobble += 0.12;
                p.x += p.vx + Math.sin(p.wobble) * 0.6;
                p.y += p.vy;
                p.rot += p.vr;
                if (p.y > vh + 30)
                    continue;
                alive++;
                ctx.save();
                ctx.globalAlpha = fade;
                ctx.translate(p.x, p.y);
                ctx.rotate(p.rot);
                ctx.fillStyle = p.color;
                // Flip on one axis so pieces read as tumbling paper.
                const flip = Math.abs(Math.cos(p.wobble));
                if (p.shape === 1) {
                    ctx.beginPath();
                    ctx.arc(0, 0, p.w / 2, 0, Math.PI * 2);
                    ctx.fill();
                }
                else if (p.shape === 2) {
                    ctx.fillRect(-p.w / 4, (-p.h * flip) / 1.2, p.w / 2, (p.h * 2 * flip) / 1.2);
                }
                else {
                    ctx.fillRect(-p.w / 2, (-p.h / 2) * flip, p.w, p.h * flip);
                }
                ctx.restore();
            }
            if (alive && t < maxMs)
                requestAnimationFrame(frame);
            else {
                canvas.remove();
                resolve();
            }
        };
        requestAnimationFrame(frame);
    });
}
//# sourceMappingURL=confetti.js.map