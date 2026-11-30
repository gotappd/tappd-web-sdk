import { renderWheelBlock, spinWheel, targetRotation } from '../forms/wheel';
import { prefersReducedMotion, replaceGameTokens, scratchedShare, scratchThreshold, } from '../iamGames';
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
            .then((r) => spinWheel(shell.root, r.prizeIndex))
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
export function renderScratchBlock(block, session) {
    var _a;
    const cfg = block.config.scratch || {};
    const width = clamp(cfg.width, 160, 480, 300);
    const height = clamp(cfg.height, 100, 320, 160);
    const threshold = scratchThreshold(cfg.threshold);
    const revealTemplate = typeof cfg.revealText === 'string' && cfg.revealText ? cfg.revealText : '[[game.prize]]';
    const shell = createShell('scratch', cfg.alignment, (_a = cfg.padding) !== null && _a !== void 0 ? _a : 8);
    const card = document.createElement('div');
    card.className = 'tappd-scratch-card';
    card.style.cssText = [
        'position:relative',
        'display:inline-block',
        'vertical-align:top',
        `width:${width}px`,
        'max-width:100%',
        `aspect-ratio:${width} / ${height}`,
        `border-radius:${clamp(cfg.borderRadius, 0, 200, 12)}px`,
        'overflow:hidden',
        `background:${cfg.revealBackground || '#FFFFFF'}`,
        'user-select:none',
        '-webkit-user-select:none',
        'box-shadow:0 1px 3px rgba(0,0,0,0.12)',
    ].join(';');
    shell.root.appendChild(card);
    const reveal = document.createElement('div');
    reveal.className = 'tappd-scratch-reveal';
    reveal.setAttribute('aria-live', 'polite');
    reveal.style.cssText = [
        'position:absolute',
        'inset:0',
        'display:flex',
        'align-items:center',
        'justify-content:center',
        'padding:12px',
        'box-sizing:border-box',
        'text-align:center',
        'font-size:20px',
        'font-weight:700',
        'line-height:1.3',
        `color:${cfg.revealTextColor || '#111827'}`,
    ].join(';');
    card.appendChild(reveal);
    const fillReveal = () => {
        // The prize sits under the cover as soon as the server answers.
        reveal.textContent = replaceGameTokens(revealTemplate, session.result);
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
    const drawText = () => {
        var _a;
        if (!ctx)
            return;
        const text = (_a = cfg.coverText) !== null && _a !== void 0 ? _a : 'Scratch here';
        if (!text)
            return;
        ctx.save();
        ctx.globalCompositeOperation = 'source-atop';
        const family = (typeof getComputedStyle === 'function' && getComputedStyle(card).fontFamily) || 'sans-serif';
        const size = Math.round(Math.max(14, Math.min(24, canvas.height / dpr / 7)) * dpr);
        ctx.font = `700 ${size}px ${family}`;
        ctx.fillStyle = cfg.coverTextColor || '#FFFFFF';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, canvas.width / 2, canvas.height / 2, canvas.width * 0.9);
        ctx.restore();
    };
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
        ctx.fillStyle = cfg.coverColor || '#9CA3AF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.restore();
        drawImage();
        drawText();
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
        brush = Math.max(14, Math.min(cssW, cssH) * 0.13) * dpr;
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
                drawText();
            }
        };
        img.src = cfg.coverImage;
    }
    // Size the bitmap once the card has a layout; draw at the configured size meanwhile.
    canvas.width = width;
    canvas.height = height;
    if (ctx) {
        ctx.fillStyle = cfg.coverColor || '#9CA3AF';
        ctx.fillRect(0, 0, width, height);
    }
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
        canvas.style.pointerEvents = 'none';
        revealBtn.remove();
        const reduced = prefersReducedMotion();
        if (reduced)
            canvas.style.transition = 'none';
        canvas.style.opacity = '0';
        setTimeout(() => canvas.remove(), reduced ? 0 : 450);
        session.completeReveal();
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
            fillReveal();
        },
    });
    return finish(shell);
}
/* ------------------------------------------------------------------------------------------ */
/* Gift box                                                                                    */
/* ------------------------------------------------------------------------------------------ */
function giftBox(index, count, size, cfg) {
    const boxColor = cfg.boxColor || '#DC2626';
    const ribbon = cfg.ribbonColor || '#FBBF24';
    const wrap = document.createElement('div');
    wrap.style.cssText = `display:flex;flex-direction:column;align-items:center;width:${size}px;max-width:100%;transition:opacity 0.3s;`;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'tappd-giftbox';
    button.setAttribute('aria-label', `Gift box ${index + 1} of ${count}`);
    button.style.cssText = `position:relative;width:${size}px;height:${size}px;max-width:100%;padding:0;margin:0;border:none;background:none;cursor:pointer;border-radius:8px;`;
    const body = document.createElement('span');
    body.setAttribute('aria-hidden', 'true');
    body.style.cssText = `position:absolute;left:10%;right:10%;bottom:2%;height:58%;background:${boxColor};border-radius:4px;box-shadow:inset 0 -6px 0 rgba(0,0,0,0.12);`;
    const bodyRibbon = document.createElement('span');
    bodyRibbon.style.cssText = `position:absolute;top:0;bottom:0;left:50%;width:16%;transform:translateX(-50%);background:${ribbon};`;
    body.appendChild(bodyRibbon);
    const lid = document.createElement('span');
    lid.className = 'tappd-giftbox-lid';
    lid.setAttribute('aria-hidden', 'true');
    lid.style.cssText = `position:absolute;left:4%;right:4%;top:24%;height:18%;background:${boxColor};border-radius:4px;transform-origin:15% 100%;box-shadow:inset 0 -4px 0 rgba(0,0,0,0.18);`;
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
    label.style.cssText = `min-height:1.4em;margin-top:6px;font-size:14px;font-weight:700;line-height:1.3;text-align:center;word-break:break-word;${cfg.revealTextColor ? `color:${cfg.revealTextColor};` : ''}`;
    wrap.appendChild(button);
    wrap.appendChild(label);
    return { wrap, button, label };
}
export function renderGiftBoxBlock(block, session) {
    var _a;
    const cfg = block.config.giftbox || {};
    const count = Math.round(clamp(cfg.count, 2, 6, 3));
    const size = clamp(cfg.size, 56, 140, 84);
    const shell = createShell('giftbox', cfg.alignment, (_a = cfg.padding) !== null && _a !== void 0 ? _a : 8);
    const row = document.createElement('div');
    const justify = cfg.alignment === 'left' ? 'flex-start' : cfg.alignment === 'right' ? 'flex-end' : 'center';
    row.style.cssText = `display:flex;flex-wrap:wrap;gap:12px;justify-content:${justify};align-items:flex-start;`;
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
                b.label.textContent = (result === null || result === void 0 ? void 0 : result.label) || '';
                b.button.setAttribute('aria-label', `Gift box ${i + 1}: ${(result === null || result === void 0 ? void 0 : result.label) || ''}`);
            }
            else {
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
            setTimeout(() => session.completeReveal(), prefersReducedMotion() ? 0 : 500);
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