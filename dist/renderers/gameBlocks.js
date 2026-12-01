import { markWinningSlice, renderWheelBlock, shadowFilter, spinWheel, targetRotation } from '../forms/wheel';
import { burstConfetti } from '../confetti';
import { ensureGameStyles } from './gameStyles';
import { copyToClipboard, prefersReducedMotion, replaceGameTokens, scratchedShare, scratchThreshold, } from '../iamGames';
const ERROR_TEXT = 'Something went wrong, try again';
function clamp(value, min, max, fallback) {
    const n = Number(value);
    if (value === undefined || value === null || value === '' || !isFinite(n))
        return fallback;
    return Math.max(min, Math.min(max, n));
}
function createShell(kind, alignment, padding) {
    const root = document.createElement('div');
    root.className = `tappd-iam-game tappd-iam-game-${kind}`;
    root.style.textAlign = alignment || 'center';
    if (padding !== undefined && padding !== null)
        root.style.padding = `${Number(padding)}px`;
    const error = document.createElement('p');
    error.className = 'tappd-iam-game-error';
    error.setAttribute('role', 'alert');
    error.style.cssText = 'margin:6px 0 0;font-size:13px;color:#B91C1C;display:none;';
    return {
        root,
        error,
        showError: () => {
            error.textContent = ERROR_TEXT;
            error.style.display = 'block';
        },
        hideError: () => {
            error.style.display = 'none';
            error.textContent = '';
        },
    };
}
/** Signup forms: subtle hint under a game that can't be played yet. Removed on unlock. */
function addLockedHint(shell, session) {
    if (!session.locked || !session.lockedHint)
        return null;
    const hint = document.createElement('p');
    hint.className = 'tappd-iam-game-hint';
    hint.textContent = session.lockedHint;
    hint.style.cssText = 'margin:6px 0 0;font-size:12px;opacity:0.7;';
    shell.root.appendChild(hint);
    return hint;
}
/** Appends the inline error line last and returns the block element. */
function finish(shell) {
    shell.root.appendChild(shell.error);
    return shell.root;
}
/* ------------------------------------------------------------------------------------------ */
/* Wheel                                                                                       */
/* ------------------------------------------------------------------------------------------ */
/** Signup-form wheel wired to the message's game: slices are `config.game.prizes[].label`. */
export function renderIamWheelBlock(block, session) {
    const labels = session.prizeLabels;
    const wheelCfg = Object.assign(Object.assign({}, (block.config.wheel || {})), { slices: labels });
    const shell = createShell('wheel');
    const wheelEl = renderWheelBlock(Object.assign(Object.assign({}, block), { config: Object.assign(Object.assign({}, block.config), { wheel: wheelCfg }) }));
    shell.root.appendChild(wheelEl);
    const frame = wheelEl.firstElementChild;
    if (!labels.length || !frame)
        return finish(shell);
    const result = session.result;
    if (result) {
        const spinner = wheelEl.querySelector('.tappd-wheel-spinner');
        if (spinner && result.prizeIndex < labels.length) {
            spinner.style.transform = `rotate(${targetRotation(result.prizeIndex, labels.length, 0, 0)}deg)`;
        }
        const status = wheelEl.querySelector('.tappd-wheel-status');
        if (status)
            status.textContent = `You won ${result.label || labels[result.prizeIndex] || ''}`;
        if (wheelEl.dataset.highlight && result.prizeIndex < labels.length)
            markWinningSlice(wheelEl, result.prizeIndex);
        return finish(shell);
    }
    frame.classList.add('tappd-game-target');
    frame.setAttribute('role', 'button');
    frame.setAttribute('tabindex', '0');
    frame.setAttribute('aria-label', 'Spin the wheel');
    frame.style.cursor = 'pointer';
    frame.style.borderRadius = '50%';
    let spinning = false;
    const start = () => {
        if (spinning || session.result || session.locked)
            return;
        spinning = true;
        shell.hideError();
        frame.setAttribute('aria-disabled', 'true');
        frame.style.cursor = 'default';
        session
            .ensureResult()
            .then((r) => spinWheel(shell.root, r.prizeIndex, Math.random, { win: session.isWin(r) }))
            .then(() => {
            frame.removeAttribute('role');
            frame.removeAttribute('tabindex');
            session.completeReveal();
        })
            .catch(() => {
            spinning = false;
            frame.removeAttribute('aria-disabled');
            frame.style.cursor = 'pointer';
            shell.showError();
        });
    };
    frame.addEventListener('click', (e) => {
        e.stopPropagation();
        start();
    });
    frame.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') {
            e.preventDefault();
            start();
        }
    });
    session.setHandle({ blockId: String(block.id), play: start });
    return finish(shell);
}
/* ------------------------------------------------------------------------------------------ */
/* Scratch                                                                                     */
/* ------------------------------------------------------------------------------------------ */
const GRID_COLS = 24;
const GRID_ROWS = 12;
const CHECK_EVERY_MS = 150;
const BRUSH_SHARE = { small: 0.08, medium: 0.13, large: 0.2 };
function parseHex(hex) {
    const m = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i.exec(String(hex || '').trim());
    if (!m)
        return null;
    const h = m[1].length === 3 ? m[1].split('').map((c) => c + c).join('') : m[1];
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
}
/** Mixes `hex` towards white (t > 0) or black (t < 0). Non-hex input comes back unchanged. */
export function shade(hex, t) {
    const rgb = parseHex(hex);
    if (!rgb)
        return hex;
    const target = t >= 0 ? 255 : 0;
    const k = Math.min(1, Math.abs(t));
    const out = rgb.map((c) => Math.round(c + (target - c) * k));
    return `#${out.map((c) => c.toString(16).padStart(2, '0')).join('')}`;
}
function isLight(hex) {
    const rgb = parseHex(hex);
    if (!rgb)
        return true;
    return (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255 > 0.6;
}
/** Card corner rule / mask for a shape (contract: IAM_GAMES_PLAN "Game styling v2"). */
export function scratchShapeStyle(cfg, height) {
    const shape = cfg.shape || 'rounded';
    if (shape === 'circle')
        return { radius: '50%' };
    if (shape === 'pill')
        return { radius: '9999px' };
    if (shape === 'rectangle')
        return { radius: '0' };
    const r = clamp(cfg.borderRadius, 0, 200, 12);
    if (shape === 'ticket') {
        const notch = Math.round(Math.max(8, Math.min(16, height * 0.1)));
        const mask = [
            `radial-gradient(circle at 0 50%, transparent ${notch}px, #000 ${notch + 0.5}px) left / 50.5% 100% no-repeat`,
            `radial-gradient(circle at 100% 50%, transparent ${notch}px, #000 ${notch + 0.5}px) right / 50.5% 100% no-repeat`,
        ].join(',');
        return { radius: `${Math.min(r, 14)}px`, mask };
    }
    return { radius: `${r}px` };
}
/** Deterministic 0..1 sequence so the sparkle layout is the same on every render. */
function seeded(seed) {
    let x = seed || 1;
    return () => {
        x = (x * 16807) % 2147483647;
        return (x - 1) / 2147483646;
    };
}
function drawStar(ctx, x, y, r) {
    ctx.beginPath();
    ctx.moveTo(x, y - r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.quadraticCurveTo(x, y, x, y + r);
    ctx.quadraticCurveTo(x, y, x - r, y);
    ctx.quadraticCurveTo(x, y, x, y - r);
    ctx.fill();
}
/** Paints the cover fill + pattern over the whole canvas (before image and text). */
export function paintScratchCover(ctx, w, h, cfg, dpr = 1) {
    const c1 = cfg.coverColor || '#9CA3AF';
    const style = cfg.coverStyle || 'solid';
    const c2 = cfg.coverColor2 || shade(c1, -0.3);
    if (style === 'gradient') {
        const g = ctx.createLinearGradient(0, 0, w, h);
        g.addColorStop(0, c1);
        g.addColorStop(1, c2);
        ctx.fillStyle = g;
    }
    else if (style === 'foil') {
        const g = ctx.createLinearGradient(0, 0, w, h);
        g.addColorStop(0, c1);
        g.addColorStop(0.28, c2);
        g.addColorStop(0.48, shade(c1, 0.55));
        g.addColorStop(0.56, shade(c1, 0.2));
        g.addColorStop(0.75, c2);
        g.addColorStop(1, shade(c1, 0.15));
        ctx.fillStyle = g;
    }
    else {
        ctx.fillStyle = c1;
    }
    ctx.fillRect(0, 0, w, h);
    const pattern = cfg.coverPattern || 'none';
    if (pattern === 'none')
        return;
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    const ink = isLight(c1) ? 'rgba(255,255,255,0.45)' : 'rgba(255,255,255,0.18)';
    if (pattern === 'dots') {
        const gap = 14 * dpr;
        ctx.fillStyle = ink;
        for (let y = gap / 2; y < h; y += gap) {
            const offset = Math.round(y / gap) % 2 ? gap / 2 : 0;
            for (let x = gap / 2 + offset; x < w; x += gap) {
                ctx.beginPath();
                ctx.arc(x, y, 1.6 * dpr, 0, Math.PI * 2);
                ctx.fill();
            }
        }
    }
    else if (pattern === 'stripes') {
        ctx.strokeStyle = isLight(c1) ? 'rgba(255,255,255,0.35)' : 'rgba(255,255,255,0.1)';
        ctx.lineWidth = 5 * dpr;
        const gap = 14 * dpr;
        for (let x = -h; x < w; x += gap) {
            ctx.beginPath();
            ctx.moveTo(x, h);
            ctx.lineTo(x + h, 0);
            ctx.stroke();
        }
    }
    else if (pattern === 'sparkle') {
        const rand = seeded(Math.round(w * 7 + h * 13));
        const count = Math.round((w * h) / (dpr * dpr * 900));
        for (let i = 0; i < count; i++) {
            const big = rand() > 0.82;
            ctx.fillStyle = `rgba(255,255,255,${(big ? 0.75 : 0.45) + rand() * 0.2})`;
            drawStar(ctx, rand() * w, rand() * h, (big ? 4 + rand() * 3 : 1.5 + rand() * 1.5) * dpr);
        }
    }
    ctx.restore();
}
/** Icon, headline and subtext, centred as one group. */
function drawCoverText(ctx, w, h, cfg, dpr, family) {
    var _a;
    const text = (_a = cfg.coverText) !== null && _a !== void 0 ? _a : 'Scratch here';
    const icon = String(cfg.coverIcon || '').slice(0, 4);
    const sub = cfg.coverSubtext || '';
    if (!text && !icon && !sub)
        return;
    const cssH = h / dpr;
    const cssW = w / dpr;
    const auto = Math.max(14, Math.min(26, Math.min(cssH / 6, cssW / 11)));
    const size = clamp(cfg.coverTextSize, 12, 40, auto) * dpr;
    const subSize = Math.max(11, Math.round(size / dpr * 0.55)) * dpr;
    const iconSize = Math.round(size * 1.35);
    const lines = [];
    if (icon)
        lines.push({ text: icon, font: `${iconSize}px ${family}`, size: iconSize, alpha: 1 });
    if (text)
        lines.push({ text, font: `800 ${size}px ${family}`, size, alpha: 1 });
    if (sub)
        lines.push({ text: sub, font: `500 ${subSize}px ${family}`, size: subSize, alpha: 0.85 });
    const gap = 4 * dpr;
    const total = lines.reduce((sum, l) => sum + l.size * 1.15, 0) + gap * (lines.length - 1);
    let y = h / 2 - total / 2;
    const color = cfg.coverTextColor || '#FFFFFF';
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.shadowColor = isLight(color) ? 'rgba(0,0,0,0.28)' : 'rgba(255,255,255,0.4)';
    ctx.shadowBlur = 4 * dpr;
    ctx.shadowOffsetY = 1 * dpr;
    for (const l of lines) {
        const lh = l.size * 1.15;
        ctx.font = l.font;
        ctx.globalAlpha = l.alpha;
        ctx.fillText(l.text, w / 2, y + lh / 2, w * 0.86);
        y += lh + gap;
    }
    ctx.restore();
}
export function renderScratchBlock(block, session) {
    var _a;
    ensureGameStyles();
    const cfg = block.config.scratch || {};
    const shape = cfg.shape || 'rounded';
    const width = clamp(cfg.width, 160, 480, 300);
    const height = shape === 'circle' ? width : clamp(cfg.height, 100, 320, 160);
    const threshold = scratchThreshold(cfg.threshold);
    const revealTemplate = typeof cfg.revealText === 'string' && cfg.revealText ? cfg.revealText : '[[game.prize]]';
    const subTemplate = typeof cfg.revealSubtext === 'string' ? cfg.revealSubtext : '';
    const revealColor = cfg.revealTextColor || '#111827';
    const shell = createShell('scratch', cfg.alignment, (_a = cfg.padding) !== null && _a !== void 0 ? _a : 8);
    const shapeStyle = scratchShapeStyle(cfg, height);
    const v1Shadow = cfg.shadow === undefined;
    const filter = shadowFilter(cfg.shadow);
    // The wrapper carries the drop shadow so it follows masked shapes such as the ticket.
    const wrap = document.createElement('div');
    wrap.className = 'tappd-scratch-wrap';
    wrap.style.cssText = [
        'display:inline-block',
        'vertical-align:top',
        'max-width:100%',
        cfg.fullWidth ? 'width:100%' : `width:${width}px`,
        filter ? `filter:${filter}` : '',
    ].filter(Boolean).join(';');
    shell.root.appendChild(wrap);
    const borderWidth = clamp(cfg.borderWidth, 0, 8, 0);
    const card = document.createElement('div');
    card.className = 'tappd-scratch-card';
    card.style.cssText = [
        'position:relative',
        'display:block',
        'width:100%',
        'box-sizing:border-box',
        `aspect-ratio:${width} / ${height}`,
        `border-radius:${shapeStyle.radius}`,
        'overflow:hidden',
        `background-color:${cfg.revealBackground || '#FFFFFF'}`,
        cfg.revealImage ? `background-image:url("${String(cfg.revealImage).replace(/"/g, '%22')}")` : '',
        'background-size:cover',
        'background-position:center',
        'user-select:none',
        '-webkit-user-select:none',
        borderWidth ? `border:${borderWidth}px ${cfg.borderStyle === 'dashed' ? 'dashed' : 'solid'} ${cfg.borderColor || '#FFFFFF'}` : '',
        v1Shadow ? 'box-shadow:0 1px 3px rgba(0,0,0,0.12)' : '',
        shapeStyle.mask ? `-webkit-mask:${shapeStyle.mask};mask:${shapeStyle.mask}` : '',
    ].filter(Boolean).join(';');
    wrap.appendChild(card);
    const reveal = document.createElement('div');
    reveal.className = 'tappd-scratch-reveal';
    reveal.setAttribute('aria-live', 'polite');
    const autoSize = Math.round(Math.max(16, Math.min(28, height / 6)));
    reveal.style.cssText = [
        'position:absolute',
        'inset:0',
        'display:flex',
        'flex-direction:column',
        'align-items:center',
        'justify-content:center',
        `padding:${shape === 'circle' ? '18%' : shape === 'ticket' ? '12px 24px' : '12px'}`,
        'box-sizing:border-box',
        'text-align:center',
        `color:${revealColor}`,
    ].join(';');
    card.appendChild(reveal);
    const headline = document.createElement('div');
    headline.className = 'tappd-scratch-prize';
    headline.style.cssText = `font-size:${clamp(cfg.revealTextSize, 12, 48, autoSize)}px;font-weight:800;line-height:1.2;word-break:break-word;`;
    const subline = document.createElement('div');
    subline.className = 'tappd-scratch-subtext';
    subline.style.cssText = 'margin-top:4px;font-size:13px;font-weight:500;line-height:1.35;opacity:0.85;';
    reveal.appendChild(headline);
    reveal.appendChild(subline);
    let chip = null;
    const fillReveal = () => {
        var _a;
        // The prize sits under the cover as soon as the server answers.
        headline.textContent = replaceGameTokens(revealTemplate, session.result);
        const sub = replaceGameTokens(subTemplate, session.result);
        subline.textContent = sub;
        subline.style.display = sub ? '' : 'none';
        const code = (_a = session.result) === null || _a === void 0 ? void 0 : _a.code;
        if (cfg.showCode && code && !chip) {
            chip = document.createElement('button');
            chip.type = 'button';
            chip.className = 'tappd-code-chip';
            chip.setAttribute('aria-label', `Copy code ${code}`);
            const value = document.createElement('span');
            value.textContent = code;
            const hintEl = document.createElement('small');
            hintEl.textContent = 'Copy';
            chip.appendChild(value);
            chip.appendChild(hintEl);
            chip.addEventListener('click', (e) => {
                e.stopPropagation();
                copyToClipboard(code).then((ok) => {
                    if (!ok)
                        return;
                    hintEl.textContent = 'Copied';
                    setTimeout(() => (hintEl.textContent = 'Copy'), 2000);
                });
            });
            reveal.appendChild(chip);
        }
    };
    fillReveal();
    if (session.result)
        return finish(shell);
    const canvas = document.createElement('canvas');
    canvas.className = 'tappd-scratch-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.cssText = [
        'position:absolute',
        'inset:0',
        'width:100%',
        'height:100%',
        'display:block',
        'touch-action:none',
        'cursor:pointer',
        'transition:opacity 0.4s ease-out',
    ].join(';');
    card.appendChild(canvas);
    let hintEl = null;
    const showHint = () => {
        if (hintEl || !cfg.hint || cfg.hint === 'none')
            return;
        hintEl = document.createElement('div');
        hintEl.className = `tappd-scratch-hint tappd-scratch-${cfg.hint === 'swipe' ? 'swipe' : 'shine'}`;
        hintEl.setAttribute('aria-hidden', 'true');
        if (cfg.hint === 'swipe')
            hintEl.appendChild(document.createElement('span'));
        card.appendChild(hintEl);
    };
    const hideHint = () => {
        const el = hintEl;
        if (!el)
            return;
        hintEl = null;
        el.classList.add('tappd-gone');
        setTimeout(() => el.remove(), 260);
    };
    const revealBtn = document.createElement('button');
    revealBtn.type = 'button';
    revealBtn.className = 'tappd-sr-only tappd-button';
    revealBtn.textContent = 'Reveal';
    revealBtn.setAttribute('aria-label', 'Reveal your prize');
    revealBtn.style.marginTop = '8px';
    shell.root.appendChild(revealBtn);
    let hint = addLockedHint(shell, session);
    if (session.locked) {
        canvas.style.cursor = 'default';
        revealBtn.disabled = true;
    }
    else {
        showHint();
    }
    const ctx = canvas.getContext('2d');
    let dpr = 1;
    let brush = 20;
    let ready = false;
    let cleared = false;
    let requested = false;
    let wantClear = false;
    let drawing = false;
    let last = null;
    let lastCheck = 0;
    let grid = new Array(GRID_COLS * GRID_ROWS).fill(false);
    let pixelsReadable = true;
    let coverImg = null;
    const family = () => (typeof getComputedStyle === 'function' && getComputedStyle(card).fontFamily) || 'sans-serif';
    const drawImage = () => {
        if (!ctx || !coverImg || !coverImg.naturalWidth)
            return;
        ctx.save();
        // source-atop keeps what has already been scratched away.
        ctx.globalCompositeOperation = 'source-atop';
        const scale = Math.max(canvas.width / coverImg.naturalWidth, canvas.height / coverImg.naturalHeight);
        const w = coverImg.naturalWidth * scale;
        const h = coverImg.naturalHeight * scale;
        try {
            ctx.drawImage(coverImg, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
        }
        catch (_a) {
            // ignore broken images
        }
        ctx.restore();
    };
    const drawCover = () => {
        if (!ctx)
            return;
        ctx.save();
        ctx.globalCompositeOperation = 'source-over';
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        paintScratchCover(ctx, canvas.width, canvas.height, cfg, dpr);
        ctx.restore();
        drawImage();
        drawCoverText(ctx, canvas.width, canvas.height, cfg, dpr, family());
        grid = new Array(GRID_COLS * GRID_ROWS).fill(false);
    };
    const setup = () => {
        if (ready || cleared)
            return;
        const rect = canvas.getBoundingClientRect();
        const cssW = rect.width || width;
        const cssH = rect.height || height;
        dpr = Math.max(1, Math.min(3, (typeof window !== 'undefined' && window.devicePixelRatio) || 1));
        canvas.width = Math.max(1, Math.round(cssW * dpr));
        canvas.height = Math.max(1, Math.round(cssH * dpr));
        const share = BRUSH_SHARE[cfg.brushSize || 'medium'] || BRUSH_SHARE.medium;
        brush = Math.max(10, Math.min(cssW, cssH) * share) * dpr;
        ready = true;
        drawCover();
    };
    if (cfg.coverImage) {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
            coverImg = img;
            if (ready && !cleared) {
                drawImage();
                drawCoverText(ctx, canvas.width, canvas.height, cfg, dpr, family());
            }
        };
        img.src = cfg.coverImage;
    }
    // Size the bitmap once the card has a layout; draw at the configured size meanwhile.
    canvas.width = width;
    canvas.height = height;
    if (ctx)
        paintScratchCover(ctx, width, height, cfg, 1);
    requestAnimationFrame(() => {
        if (canvas.isConnected)
            setup();
        else
            requestAnimationFrame(setup);
    });
    const clearCover = () => {
        if (cleared)
            return;
        cleared = true;
        hideHint();
        canvas.style.pointerEvents = 'none';
        revealBtn.remove();
        const reduced = prefersReducedMotion();
        if (reduced)
            canvas.style.transition = 'none';
        canvas.style.opacity = '0';
        setTimeout(() => canvas.remove(), reduced ? 0 : 450);
        session.completeReveal();
        if (cfg.confetti && session.isWin())
            burstConfetti(card, cfg.confettiColors);
    };
    const request = () => {
        if (requested)
            return;
        requested = true;
        shell.hideError();
        session
            .ensureResult()
            .then(() => {
            fillReveal();
            if (wantClear)
                clearCover();
        })
            .catch(() => {
            requested = false;
            wantClear = false;
            if (ready)
                drawCover();
            shell.showError();
        });
    };
    const markGrid = (x, y) => {
        const cw = canvas.width / GRID_COLS;
        const ch = canvas.height / GRID_ROWS;
        const r = brush / 2;
        const c0 = Math.max(0, Math.floor((x - r) / cw));
        const c1 = Math.min(GRID_COLS - 1, Math.floor((x + r) / cw));
        const r0 = Math.max(0, Math.floor((y - r) / ch));
        const r1 = Math.min(GRID_ROWS - 1, Math.floor((y + r) / ch));
        for (let row = r0; row <= r1; row++)
            for (let col = c0; col <= c1; col++)
                grid[row * GRID_COLS + col] = true;
    };
    const share = () => {
        if (ctx && pixelsReadable) {
            try {
                const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
                // About 2500 samples; an odd step avoids sampling one column only.
                const step = Math.max(1, Math.floor((canvas.width * canvas.height) / 2500)) | 1;
                return scratchedShare(data, step);
            }
            catch (_a) {
                pixelsReadable = false; // tainted by a cross-origin cover image
            }
        }
        let n = 0;
        for (const g of grid)
            if (g)
                n++;
        return n / grid.length;
    };
    const check = (force) => {
        const now = Date.now();
        if (!force && now - lastCheck < CHECK_EVERY_MS)
            return;
        lastCheck = now;
        if (share() >= threshold) {
            wantClear = true;
            if (session.result)
                clearCover();
        }
    };
    const point = (e) => {
        const rect = canvas.getBoundingClientRect();
        const sx = rect.width ? canvas.width / rect.width : dpr;
        const sy = rect.height ? canvas.height / rect.height : dpr;
        return [(e.clientX - rect.left) * sx, (e.clientY - rect.top) * sy];
    };
    const scratchTo = (p) => {
        if (!ctx)
            return;
        ctx.save();
        ctx.globalCompositeOperation = 'destination-out';
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.lineWidth = brush;
        ctx.beginPath();
        const from = last || p;
        ctx.moveTo(from[0], from[1]);
        // A tap without movement still needs a non-zero segment to leave a dot.
        ctx.lineTo(last ? p[0] : p[0] + 0.01, p[1]);
        ctx.stroke();
        ctx.restore();
        markGrid(p[0], p[1]);
        last = p;
    };
    canvas.addEventListener('pointerdown', (e) => {
        if (cleared || session.locked)
            return;
        e.preventDefault();
        e.stopPropagation();
        hideHint();
        setup();
        request();
        drawing = true;
        last = null;
        try {
            canvas.setPointerCapture(e.pointerId);
        }
        catch (_a) {
            // not supported everywhere
        }
        scratchTo(point(e));
    });
    canvas.addEventListener('pointermove', (e) => {
        if (!drawing || cleared)
            return;
        e.preventDefault();
        scratchTo(point(e));
        check(false);
    });
    const end = (e) => {
        if (!drawing)
            return;
        e.stopPropagation(); // keep the page swipe from reading a scratch as a swipe
        drawing = false;
        last = null;
        if (!cleared)
            check(true);
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    const play = () => {
        if (cleared || session.locked)
            return;
        setup();
        wantClear = true;
        if (session.result)
            clearCover();
        else
            request();
    };
    revealBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        play();
    });
    session.setHandle({
        blockId: String(block.id),
        play,
        unlock: () => {
            canvas.style.cursor = 'pointer';
            revealBtn.disabled = false;
            hint === null || hint === void 0 ? void 0 : hint.remove();
            hint = null;
            showHint();
            fillReveal();
        },
    });
    return finish(shell);
}
/* ------------------------------------------------------------------------------------------ */
/* Gift box                                                                                    */
/* ------------------------------------------------------------------------------------------ */
function giftBox(index, count, size, cfg) {
    const palette = Array.isArray(cfg.boxColors) ? cfg.boxColors.filter(Boolean) : [];
    const boxColor = palette.length >= 2 ? palette[index % palette.length] : cfg.boxColor || '#DC2626';
    const ribbon = cfg.ribbonColor || '#FBBF24';
    // v2 boxes get light shading; v1 stays flat.
    const v2 = cfg.boxMark !== undefined || cfg.idleAnimation !== undefined || cfg.revealStyle !== undefined || palette.length >= 2;
    const bodyFill = v2 ? `linear-gradient(180deg, ${shade(boxColor, 0.08)} 0%, ${shade(boxColor, -0.12)} 100%)` : boxColor;
    const lidFill = v2 ? `linear-gradient(180deg, ${shade(boxColor, 0.22)} 0%, ${boxColor} 100%)` : boxColor;
    const wrap = document.createElement('div');
    wrap.style.cssText = `display:flex;flex-direction:column;align-items:center;width:${size}px;max-width:100%;transition:opacity 0.3s;`;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'tappd-giftbox';
    button.setAttribute('aria-label', `Gift box ${index + 1} of ${count}`);
    button.style.cssText = `position:relative;width:${size}px;height:${size}px;max-width:100%;padding:0;margin:0;border:none;background:none;cursor:pointer;border-radius:8px;animation-delay:${(index * 0.22).toFixed(2)}s;`;
    const body = document.createElement('span');
    body.setAttribute('aria-hidden', 'true');
    body.style.cssText = `position:absolute;left:10%;right:10%;bottom:2%;height:58%;background:${bodyFill};border-radius:${v2 ? 6 : 4}px;box-shadow:inset 0 -6px 0 rgba(0,0,0,0.12);overflow:hidden;`;
    const bodyRibbon = document.createElement('span');
    bodyRibbon.style.cssText = `position:absolute;top:0;bottom:0;left:50%;width:16%;transform:translateX(-50%);background:${ribbon};`;
    body.appendChild(bodyRibbon);
    const mark = cfg.boxMark === 'question' ? '?' : cfg.boxMark === 'number' ? String(index + 1) : '';
    if (mark) {
        const markEl = document.createElement('span');
        markEl.textContent = mark;
        // A round seal on the ribbon, so the mark reads on any box and ribbon color.
        const d = Math.round(size * 0.3);
        markEl.style.cssText = `position:absolute;top:50%;left:50%;width:${d}px;height:${d}px;margin:${-d / 2}px 0 0 ${-d / 2}px;display:flex;align-items:center;justify-content:center;box-sizing:border-box;border-radius:50%;background:${shade(boxColor, -0.28)};border:${Math.max(2, Math.round(size / 40))}px solid ${ribbon};font:800 ${Math.round(d * 0.58)}px/1 system-ui,-apple-system,sans-serif;color:${cfg.markColor || '#FFFFFF'};`;
        body.appendChild(markEl);
    }
    const lid = document.createElement('span');
    lid.className = 'tappd-giftbox-lid';
    lid.setAttribute('aria-hidden', 'true');
    lid.style.cssText = `position:absolute;left:4%;right:4%;top:24%;height:18%;background:${lidFill};border-radius:${v2 ? 5 : 4}px;transform-origin:15% 100%;box-shadow:inset 0 -4px 0 rgba(0,0,0,0.18)${v2 ? ',0 3px 4px rgba(0,0,0,0.12)' : ''};`;
    const lidRibbon = document.createElement('span');
    lidRibbon.style.cssText = `position:absolute;top:0;bottom:0;left:50%;width:16%;transform:translateX(-50%);background:${ribbon};`;
    lid.appendChild(lidRibbon);
    for (const side of [-1, 1]) {
        const loop = document.createElement('span');
        loop.style.cssText = `position:absolute;bottom:92%;left:50%;width:26%;height:90%;border:${Math.max(3, Math.round(size / 18))}px solid ${ribbon};border-radius:50% 50% 50% 50%;box-sizing:border-box;transform:translateX(${side < 0 ? '-100%' : '0'}) rotate(${side * 20}deg);transform-origin:${side < 0 ? '100%' : '0'} 100%;`;
        lid.appendChild(loop);
    }
    button.appendChild(body);
    button.appendChild(lid);
    const label = document.createElement('div');
    label.className = 'tappd-giftbox-label';
    const labelColor = cfg.revealStyle === 'badge' ? '' : cfg.revealTextColor ? `color:${cfg.revealTextColor};` : '';
    label.style.cssText = `min-height:1.4em;margin-top:6px;font-size:14px;font-weight:700;line-height:1.3;text-align:center;word-break:break-word;${cfg.revealStyle === 'badge' ? 'display:flex;justify-content:center;width:100%;' : ''}${labelColor}`;
    wrap.appendChild(button);
    wrap.appendChild(label);
    return { wrap, button, label };
}
/** Fills the opened box's label: plain text (v1) or a badge with the optional code line. */
function fillGiftLabel(label, cfg, result, animate) {
    label.textContent = '';
    const prize = (result === null || result === void 0 ? void 0 : result.label) || '';
    if (cfg.revealStyle !== 'badge') {
        label.textContent = prize;
        return;
    }
    if (!prize)
        return;
    const badge = document.createElement('div');
    badge.className = 'tappd-giftbox-badge';
    badge.style.flexShrink = '0';
    if (!animate)
        badge.style.animation = 'none';
    badge.style.background = cfg.revealBackground || '#111827';
    badge.style.color = cfg.revealTextColor || '#FFFFFF';
    const text = document.createElement('span');
    text.textContent = prize;
    text.style.cssText = 'font-size:14px;font-weight:800;white-space:nowrap;';
    badge.appendChild(text);
    if (cfg.showCode && (result === null || result === void 0 ? void 0 : result.code)) {
        const code = result.code;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.setAttribute('aria-label', `Copy code ${code}`);
        btn.textContent = code;
        btn.style.cssText = 'all:unset;white-space:nowrap;cursor:pointer;font:700 11px/1.2 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.06em;opacity:.85;border-bottom:1px dashed currentColor;';
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            copyToClipboard(code).then((ok) => {
                if (!ok)
                    return;
                btn.textContent = 'Copied';
                setTimeout(() => (btn.textContent = code), 2000);
            });
        });
        badge.appendChild(btn);
    }
    label.appendChild(badge);
}
export function renderGiftBoxBlock(block, session) {
    var _a;
    ensureGameStyles();
    const cfg = block.config.giftbox || {};
    const count = Math.round(clamp(cfg.count, 2, 6, 3));
    const size = clamp(cfg.size, 56, 140, 84);
    const shell = createShell('giftbox', cfg.alignment, (_a = cfg.padding) !== null && _a !== void 0 ? _a : 8);
    const row = document.createElement('div');
    const justify = cfg.alignment === 'left' ? 'flex-start' : cfg.alignment === 'right' ? 'flex-end' : 'center';
    const gap = clamp(cfg.gap, 4, 40, 12);
    row.style.cssText = `display:flex;flex-wrap:wrap;gap:${gap}px;justify-content:${justify};align-items:flex-start;`;
    const filter = shadowFilter(cfg.shadow);
    if (filter)
        row.style.filter = filter;
    if (cfg.idleAnimation && cfg.idleAnimation !== 'none')
        row.classList.add(`tappd-giftbox-idle-${cfg.idleAnimation}`);
    shell.root.appendChild(row);
    const boxes = Array.from({ length: count }, (_, i) => giftBox(i, count, size, cfg));
    boxes.forEach((b) => row.appendChild(b.wrap));
    const setDisabled = (disabled) => {
        boxes.forEach((b) => {
            b.button.disabled = disabled;
            b.button.style.cursor = disabled ? 'default' : 'pointer';
        });
    };
    const open = (index, animate) => {
        const result = session.result;
        setDisabled(true);
        boxes.forEach((b, i) => {
            if (i === index) {
                if (!animate) {
                    const lid = b.button.querySelector('.tappd-giftbox-lid');
                    if (lid)
                        lid.style.transition = 'none';
                }
                b.button.classList.add('tappd-open');
                fillGiftLabel(b.label, cfg, result, animate);
                b.button.setAttribute('aria-label', `Gift box ${i + 1}: ${(result === null || result === void 0 ? void 0 : result.label) || ''}`);
            }
            else if (cfg.dimOthers !== false) {
                b.wrap.style.opacity = '0.4';
            }
        });
    };
    if (session.result) {
        const chosen = session.chosenBox !== null && session.chosenBox < count ? session.chosenBox : 0;
        open(chosen, false);
        return finish(shell);
    }
    let hint = addLockedHint(shell, session);
    if (session.locked)
        setDisabled(true);
    let busy = false;
    const pick = (index) => {
        if (busy || session.locked)
            return;
        busy = true;
        shell.hideError();
        setDisabled(true);
        session
            .ensureResult()
            .then(() => {
            session.chosenBox = index;
            open(index, true);
            setTimeout(() => {
                session.completeReveal();
                if (cfg.confetti && session.isWin())
                    burstConfetti(boxes[index].wrap, cfg.confettiColors);
            }, prefersReducedMotion() ? 0 : 500);
        })
            .catch(() => {
            busy = false;
            setDisabled(false);
            shell.showError();
        });
    };
    boxes.forEach((b, i) => b.button.addEventListener('click', (e) => {
        e.stopPropagation();
        pick(i);
    }));
    session.setHandle({
        blockId: String(block.id),
        play: () => pick(Math.floor(Math.random() * count)),
        unlock: () => {
            hint === null || hint === void 0 ? void 0 : hint.remove();
            hint = null;
            setDisabled(false);
        },
    });
    return finish(shell);
}
//# sourceMappingURL=gameBlocks.js.map