/**
 * Page buttons for multi-page in-app messages: eight designed styles drawn in plain DOM.
 *
 * Kept byte-identical in packages/web-sdk/src/pageNav.ts and apps/front/utils/iamPageNav.ts
 * so the builder preview draws exactly what the SDK draws. Compare the two files after edits.
 *
 * config.pageNavigation picks the style. Without it (older messages) the SDK keeps its classic
 * Previous / Next buttons; showNavigationButtons === false still hides every control.
 * Every element resets theme CSS with `all: unset`, so store themes can't restyle it.
 */
export const IAM_PAGE_NAV_STYLES = ['buttons', 'arrows_dots', 'dots', 'progress', 'steps', 'sides', 'links', 'hidden'];
/** Content padding beside the side arrows. */
export const SIDE_NAV_INSET = 54;
export const DEFAULT_PAGE_NAV_COLORS = {
    fill: '#111827',
    text: '#ffffff',
    outline: '#d9d4cc',
    ink: '#4b5563',
    dot: '#d6d1c9',
};
/** The style to draw, or null for the classic Previous / Next buttons. */
export function pageNavStyleOf(config) {
    var _a;
    const s = (_a = config === null || config === void 0 ? void 0 : config.pageNavigation) === null || _a === void 0 ? void 0 : _a.style;
    return typeof s === 'string' && IAM_PAGE_NAV_STYLES.includes(s) ? s : null;
}
const SIZES = {
    sm: { h: 34, font: 13, icon: 15, small: 30 },
    md: { h: 40, font: 14, icon: 16, small: 34 },
    lg: { h: 46, font: 15, icon: 17, small: 38 },
};
const ICONS = {
    left: 'M15 18l-6-6 6-6',
    right: 'M9 18l6-6-6-6',
    arrow: 'M5 12h14M13 6l6 6-6 6',
    check: 'M5 12l5 5 9-10',
};
function el(doc, tag, css) {
    const e = doc.createElement(tag);
    e.style.cssText = `all: unset; box-sizing: border-box; ${css}`;
    return e;
}
function icon(doc, path, size) {
    const span = el(doc, 'span', `display: inline-flex; width: ${size}px; height: ${size}px; flex-shrink: 0;`);
    span.setAttribute('aria-hidden', 'true');
    span.innerHTML = `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="display:block"><path d="${path}"></path></svg>`;
    return span;
}
function button(doc, css, label, onClick, disabled = false) {
    const b = el(doc, 'button', `cursor: ${disabled ? 'default' : 'pointer'}; font: inherit; -webkit-tap-highlight-color: transparent; ${css}`);
    b.setAttribute('type', 'button');
    b.setAttribute('aria-label', label);
    if (disabled) {
        b.setAttribute('aria-disabled', 'true');
        b.style.opacity = '0.35';
    }
    b.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!disabled)
            onClick();
    });
    b.addEventListener('pointerdown', (e) => e.stopPropagation());
    b.addEventListener('pointerup', (e) => e.stopPropagation());
    return b;
}
/**
 * Builds the controls for the current page. Returns null for a single page, for
 * showNavigationButtons === false, or when no style is set (the caller draws the classic buttons).
 */
export function buildPageNav(config, pageIndex, pageCount, handlers, doc = document) {
    var _a, _b;
    const style = pageNavStyleOf(config);
    if (!style || pageCount <= 1 || (config === null || config === void 0 ? void 0 : config.showNavigationButtons) === false)
        return null;
    const parts = { top: null, bottom: null, overlay: null, sideInset: 0 };
    if (style === 'hidden')
        return parts;
    const pn = config.pageNavigation || {};
    const c = Object.assign(Object.assign({}, DEFAULT_PAGE_NAV_COLORS), (pn.colors || {}));
    const sz = SIZES[pn.size || 'md'] || SIZES.md;
    const shape = pn.shape || 'pill';
    const radius = shape === 'square' ? '4px' : shape === 'rounded' ? '10px' : '999px';
    const roundRadius = shape === 'square' ? '4px' : shape === 'rounded' ? '10px' : '50%';
    const first = pageIndex <= 0;
    const last = pageIndex >= pageCount - 1;
    const hideFirst = (pn.firstPage || 'hide') === 'hide';
    const doneOnLast = (pn.lastPage || 'done') === 'done';
    const backLabel = (pn.backLabel || 'Back').trim() || 'Back';
    const nextLabel = (pn.nextLabel || 'Next').trim() || 'Next';
    const doneLabel = (pn.doneLabel || 'Done').trim() || 'Done';
    const space = Math.max(0, Math.min(64, Number((_a = pn.spaceAbove) !== null && _a !== void 0 ? _a : 12) || 0));
    const showBack = !(first && hideFirst);
    const showNext = !(last && !doneOnLast);
    const onForward = last ? handlers.onDone : handlers.onNext;
    const forwardLabel = last ? doneLabel : nextLabel;
    const bottom = el(doc, 'div', `display: flex; align-items: center; width: 100%; gap: 8px; padding: ${space}px 16px 16px; flex-shrink: 0; font-family: inherit; line-height: 1.2;`);
    bottom.setAttribute('role', 'navigation');
    bottom.setAttribute('aria-label', 'Pages');
    bottom.className = 'tappd-page-nav';
    const filled = (label, onClick, withArrow, grow = true) => {
        const b = button(doc, `display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: ${sz.h}px; padding: 0 18px; border-radius: ${radius}; background: ${c.fill}; color: ${c.text}; font-size: ${sz.font}px; font-weight: 600; ${grow ? 'flex: 1 1 0;' : ''}`, label, onClick);
        const t = el(doc, 'span', 'white-space: nowrap; overflow: hidden; text-overflow: ellipsis;');
        t.textContent = label;
        b.appendChild(t);
        if (withArrow)
            b.appendChild(icon(doc, ICONS.arrow, sz.icon - 2));
        return b;
    };
    const outlined = (label, onClick, disabled) => {
        const b = button(doc, `display: inline-flex; align-items: center; justify-content: center; height: ${sz.h}px; padding: 0 18px; border-radius: ${radius}; border: 1.5px solid ${c.outline}; background: transparent; color: ${c.ink}; font-size: ${sz.font}px; font-weight: 600; flex: 1 1 0;`, label, onClick, disabled);
        const t = el(doc, 'span', 'white-space: nowrap; overflow: hidden; text-overflow: ellipsis;');
        t.textContent = label;
        b.appendChild(t);
        return b;
    };
    const roundBtn = (path, label, onClick, primary, dim, disabled = false) => {
        const b = button(doc, `display: inline-flex; align-items: center; justify-content: center; width: ${dim}px; height: ${dim}px; border-radius: ${roundRadius}; ${primary ? `background: ${c.fill}; color: ${c.text};` : `border: 1.5px solid ${c.outline}; background: transparent; color: ${c.ink};`} flex-shrink: 0;`, label, onClick, disabled);
        b.appendChild(icon(doc, path, sz.icon));
        return b;
    };
    const placeholder = (dim) => el(doc, 'span', `display: inline-block; width: ${dim}px; height: ${dim}px; flex-shrink: 0;`);
    const dots = (clickable) => {
        const row = el(doc, 'div', 'display: flex; align-items: center; justify-content: center; gap: 6px;');
        for (let i = 0; i < pageCount; i++) {
            const active = i === pageIndex;
            const css = `display: inline-block; height: 6px; width: ${active ? 20 : 6}px; border-radius: 999px; background: ${active ? c.fill : c.dot}; transition: width 200ms ease-out, background-color 200ms ease-out;`;
            if (clickable) {
                const d = button(doc, `${css} padding: 0;`, `Page ${i + 1} of ${pageCount}`, () => handlers.onGo(i));
                if (active)
                    d.setAttribute('aria-current', 'step');
                row.appendChild(d);
            }
            else {
                row.appendChild(el(doc, 'span', css));
            }
        }
        return row;
    };
    const backBtn = (forRound = false) => forRound
        ? roundBtn(ICONS.left, backLabel, handlers.onPrev, false, sz.h, first)
        : outlined(backLabel, handlers.onPrev, first);
    switch (style) {
        case 'buttons': {
            if (showBack)
                bottom.appendChild(backBtn());
            if (showNext)
                bottom.appendChild(filled(forwardLabel, onForward, !last));
            break;
        }
        case 'arrows_dots': {
            bottom.style.justifyContent = 'space-between';
            bottom.appendChild(showBack ? backBtn(true) : placeholder(sz.h));
            bottom.appendChild(dots(true));
            bottom.appendChild(showNext ? roundBtn(last ? ICONS.check : ICONS.right, forwardLabel, onForward, true, sz.h) : placeholder(sz.h));
            break;
        }
        case 'dots': {
            bottom.style.justifyContent = 'center';
            bottom.appendChild(dots(true));
            break;
        }
        case 'progress': {
            const top = el(doc, 'div', 'display: flex; align-items: center; gap: 10px; width: 100%; padding: 14px 16px 0; flex-shrink: 0; font-family: inherit;');
            top.className = 'tappd-page-progress';
            if (showBack) {
                const b = button(doc, `display: inline-flex; align-items: center; justify-content: center; width: 24px; height: 24px; color: ${c.ink};`, backLabel, handlers.onPrev, first);
                b.appendChild(icon(doc, ICONS.left, sz.icon));
                top.appendChild(b);
            }
            const track = el(doc, 'div', `display: block; flex: 1 1 auto; height: 4px; border-radius: 999px; background: ${c.dot}; overflow: hidden;`);
            track.setAttribute('role', 'progressbar');
            track.setAttribute('aria-valuemin', '1');
            track.setAttribute('aria-valuemax', String(pageCount));
            track.setAttribute('aria-valuenow', String(pageIndex + 1));
            const fillBar = el(doc, 'div', `display: block; height: 100%; width: ${Math.round(((pageIndex + 1) / pageCount) * 100)}%; border-radius: 999px; background: ${c.fill}; transition: width 250ms ease-out;`);
            track.appendChild(fillBar);
            top.appendChild(track);
            const count = el(doc, 'span', `font-size: 12px; font-weight: 600; color: ${c.ink}; font-variant-numeric: tabular-nums; white-space: nowrap;`);
            count.textContent = `${pageIndex + 1}/${pageCount}`;
            top.appendChild(count);
            parts.top = top;
            if (showNext)
                bottom.appendChild(filled(forwardLabel, onForward, false));
            break;
        }
        case 'steps': {
            bottom.style.justifyContent = 'space-between';
            const label = el(doc, 'span', `font-size: ${sz.font - 1}px; font-weight: 500; color: ${c.ink}; font-variant-numeric: tabular-nums; white-space: nowrap;`);
            label.textContent = `Step ${pageIndex + 1} of ${pageCount}`;
            bottom.appendChild(label);
            const pair = el(doc, 'div', 'display: flex; gap: 6px;');
            const smallRadius = shape === 'pill' ? '50%' : shape === 'rounded' ? '9px' : '4px';
            const small = (path, l, fn, primary, disabled = false) => {
                const b = button(doc, `display: inline-flex; align-items: center; justify-content: center; width: ${sz.small}px; height: ${sz.small}px; border-radius: ${smallRadius}; ${primary ? `background: ${c.fill}; color: ${c.text};` : `border: 1.5px solid ${c.outline}; color: ${c.ink};`}`, l, fn, disabled);
                b.appendChild(icon(doc, path, sz.icon - 1));
                return b;
            };
            if (showBack)
                pair.appendChild(small(ICONS.left, backLabel, handlers.onPrev, false, first));
            if (showNext)
                pair.appendChild(small(last ? ICONS.check : ICONS.right, forwardLabel, onForward, true));
            bottom.appendChild(pair);
            break;
        }
        case 'sides': {
            bottom.style.justifyContent = 'center';
            bottom.appendChild(dots(false));
            const overlay = el(doc, 'div', 'position: absolute; inset: 0; pointer-events: none; z-index: 3;');
            overlay.className = 'tappd-page-sides';
            const side = (path, l, fn, primary, which, disabled = false) => {
                const b = button(doc, `position: absolute; top: 50%; ${which}: 10px; margin-top: -18px; display: inline-flex; align-items: center; justify-content: center; width: 36px; height: 36px; border-radius: ${roundRadius}; background: ${primary ? c.fill : '#ffffff'}; color: ${primary ? c.text : c.ink}; box-shadow: 0 4px 14px rgba(0,0,0,0.16); pointer-events: auto;`, l, fn, disabled);
                b.appendChild(icon(doc, path, sz.icon));
                return b;
            };
            if (showBack)
                overlay.appendChild(side(ICONS.left, backLabel, handlers.onPrev, false, 'left', first));
            if (showNext)
                overlay.appendChild(side(last ? ICONS.check : ICONS.right, forwardLabel, onForward, true, 'right'));
            parts.overlay = overlay;
            parts.sideInset = SIDE_NAV_INSET;
            break;
        }
        case 'links': {
            bottom.style.justifyContent = 'space-between';
            const link = (label, text, fn, primary, disabled, visible) => {
                const b = button(doc, `display: inline-flex; align-items: center; gap: 4px; padding: 6px 2px; font-size: ${sz.font}px; font-weight: ${primary ? 600 : 500}; color: ${primary ? c.fill : c.ink}; ${primary ? 'text-decoration: underline; text-decoration-thickness: 1.5px; text-underline-offset: 4px;' : ''} visibility: ${visible ? 'visible' : 'hidden'};`, label, fn, disabled);
                b.textContent = text;
                return b;
            };
            bottom.appendChild(link(backLabel, `← ${backLabel}`, handlers.onPrev, false, first, showBack));
            bottom.appendChild(link(forwardLabel, last ? forwardLabel : `${forwardLabel} →`, onForward, true, false, showNext));
            break;
        }
    }
    parts.bottom = bottom.childNodes.length ? bottom : null;
    // Use the message's own font, not the host page's.
    const font = (_b = config === null || config === void 0 ? void 0 : config.contentSettings) === null || _b === void 0 ? void 0 : _b.defaultFontFamily;
    if (font) {
        for (const part of [parts.top, parts.bottom, parts.overlay]) {
            if (part)
                part.style.fontFamily = String(font);
        }
    }
    return parts;
}
//# sourceMappingURL=pageNav.js.map