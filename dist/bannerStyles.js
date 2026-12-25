/**
 * Banner styles: the eight designed banners (announcement bar, countdown bar, promo code, big
 * offer, editorial hero, feature card, corner card, free shipping progress), drawn with plain DOM
 * so the web SDK and the editor preview run the very same code.
 *
 * TWIN FILE: packages/web-sdk/src/bannerStyles.ts and apps/front/utils/bannerStyles.ts are kept
 * byte-identical. Change one, then copy it over the other.
 *
 * Every element is reset with an inline `all: unset` (the root with `all: initial`) before its own
 * styles, so store themes can't restyle it. Text goes in with textContent, links and image URLs
 * are checked, and nothing here reads or writes outside the banner except the shared stylesheet.
 */
export const BANNER_STYLES = ['announcement', 'countdown', 'promo_code', 'big_offer', 'editorial', 'feature', 'corner', 'shipping'];
/** The style a version uses, or null for the older layouts (bar, stacked, split, image behind). */
export function bannerStyleOf(design) {
    const s = design && design.style;
    return typeof s === 'string' && BANNER_STYLES.indexOf(s) !== -1 ? s : null;
}
const SERIF = '"Iowan Old Style", "Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif';
const SANS = 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
const INK = '#141414';
const STYLE_ID = 'tappd-banner-styles';
/**
 * The few banner styles that can't be inline: focus ring, hover, no theme pseudo-elements.
 * !important because each banner part is reset with an inline `all: unset`.
 */
export function ensureBannerStyles() {
    if (typeof document === 'undefined' || document.getElementById(STYLE_ID))
        return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = [
        '.tappd-banner::before,.tappd-banner::after,.tappd-banner *::before,.tappd-banner *::after{content:none!important;display:none!important}',
        '.tappd-banner button,.tappd-banner a{transition:opacity .15s ease-out!important}',
        '.tappd-banner button:hover,.tappd-banner a:hover{opacity:.85!important}',
        '.tappd-banner button:focus-visible,.tappd-banner a:focus-visible{outline:2px solid var(--tappd-banner-text,currentColor)!important;outline-offset:2px!important}',
        '.tappd-banner .tappd-fill{transition:width .5s ease-out!important}',
        '@media (prefers-reduced-motion: reduce){.tappd-banner button,.tappd-banner a,.tappd-banner .tappd-fill{transition:none!important}}',
    ].join('\n');
    (document.head || document.documentElement).appendChild(style);
}
function css(node, styles) {
    const s = node.style;
    for (const k in styles) {
        const v = styles[k];
        s[k] = v === null || v === undefined ? '' : String(v);
    }
}
const INLINE_TAGS = ['span', 'a', 'strong', 'em', 's'];
/** A reset element: none of the page's CSS reaches it. */
function make(tag, styles, text) {
    const node = document.createElement(tag);
    node.style.setProperty('all', 'unset');
    node.style.boxSizing = 'border-box';
    node.style.display = tag === 'button' ? 'inline-flex' : INLINE_TAGS.indexOf(tag) !== -1 ? 'inline' : 'block';
    if (tag === 'img')
        node.style.overflow = 'hidden';
    if (tag === 'a' || tag === 'button')
        node.style.cursor = 'pointer';
    if (styles)
        css(node, styles);
    if (text !== undefined)
        node.textContent = text;
    return node;
}
function icon(paths, size, stroke = 2) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', String(stroke));
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    css(svg, { display: 'block', flexShrink: '0', width: size + 'px', height: size + 'px' });
    for (const d of paths) {
        const p = document.createElementNS(ns, 'path');
        p.setAttribute('d', d);
        svg.appendChild(p);
    }
    return svg;
}
const ARROW = ['M5 12h14', 'M13 6l6 6-6 6'];
const CHECK = ['M5 12l5 5L20 7'];
const CLOSE = ['M6 6l12 12', 'M18 6L6 18'];
const COPY = ['M9 9h11v11H9z', 'M5 15V6a2 2 0 0 1 2-2h9'];
const TRUCK = ['M3 7h11v9H3z', 'M14 10h4l3 3v3h-7', 'M5.5 17.5a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0', 'M15.5 17.5a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0'];
/** Links: http(s), site-relative, anchors, mailto and tel only. */
export function safeLink(url) {
    const u = typeof url === 'string' ? url.trim() : '';
    if (!u)
        return '';
    if (/^(https?:\/\/|\/(?!\/)|#|mailto:|tel:)/i.test(u))
        return u;
    return '';
}
function safeImage(url) {
    const u = typeof url === 'string' ? url.trim() : '';
    if (/^(https?:\/\/|\/(?!\/))/i.test(u) || /^data:image\/(png|jpe?g|gif|webp|svg\+xml)[;,]/i.test(u))
        return u;
    return '';
}
/** #rgb / #rrggbb with alpha, or the colour as given when it isn't hex. */
export function withAlpha(color, a) {
    const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(color || '').trim());
    if (!m)
        return color;
    let h = m[1];
    if (h.length === 3)
        h = h.charAt(0) + h.charAt(0) + h.charAt(1) + h.charAt(1) + h.charAt(2) + h.charAt(2);
    const n = parseInt(h, 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
}
function two(n) {
    return n < 10 ? '0' + n : String(n);
}
function text(v, max = 300) {
    return typeof v === 'string' ? v.trim().slice(0, max) : '';
}
export function formatMoney(amount, currency) {
    const whole = Math.abs(amount - Math.round(amount)) < 0.005;
    try {
        return new Intl.NumberFormat(undefined, {
            style: 'currency',
            currency: currency || 'USD',
            minimumFractionDigits: whole ? 0 : 2,
            maximumFractionDigits: whole ? 0 : 2,
        }).format(amount);
    }
    catch (_a) {
        return (whole ? String(Math.round(amount)) : amount.toFixed(2)) + ' ' + (currency || '');
    }
}
function ctaOf(c) {
    const cta = c && c.cta;
    const t = text(cta && cta.text, 60);
    if (!t)
        return null;
    const action = cta.action === 'close' ? 'close' : 'link';
    const link = safeLink(cta.link);
    if (action === 'link' && !link)
        return { text: t, action: 'none', link: '' };
    return { text: t, action, link };
}
function secondaryOf(c) {
    const s = c && c.secondaryCta;
    const t = text(s && s.text, 60);
    const link = safeLink(s && s.link);
    return t && link ? { text: t, link } : null;
}
/** Wires a button or link: tracks, then follows the link (new-tab clicks are only tracked). */
function bind(node, cta, ctx) {
    node.addEventListener('click', (e) => {
        if (node.tagName === 'A' && (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1)) {
            if (!ctx.opts.preview)
                ctx.opts.onCta({ action: 'none' });
            return;
        }
        e.preventDefault();
        ctx.opts.onCta(cta);
    });
}
/** Filled button (or pill). A link when it opens a page, else a button. */
function solidButton(ctx, cta, colors, styles) {
    const isLink = cta.action === 'link' && !!cta.link;
    const node = make(isLink ? 'a' : 'button', {
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '8px',
        minHeight: '44px',
        padding: '0 24px',
        borderRadius: '999px',
        backgroundColor: colors.bg,
        color: colors.fg,
        fontFamily: 'inherit',
        fontSize: '15px',
        fontWeight: '600',
        lineHeight: '1.2',
        textAlign: 'center',
        whiteSpace: 'nowrap',
        flexShrink: '0',
    });
    if (isLink)
        node.setAttribute('href', cta.link);
    else
        node.setAttribute('type', 'button');
    node.appendChild(make('span', undefined, cta.text));
    if (styles)
        css(node, styles);
    bind(node, cta, ctx);
    return field(ctx, node, 'cta');
}
/** Underlined text link (second button). */
function textLink(ctx, label, link, styles, name = 'secondaryCta') {
    const a = make('a', {
        display: 'inline-flex',
        alignItems: 'center',
        minHeight: '44px',
        fontFamily: 'inherit',
        fontSize: '15px',
        fontWeight: '500',
        textDecoration: 'underline',
        textUnderlineOffset: '5px',
        textDecorationColor: 'currentColor',
        textDecorationThickness: '1px',
    }, label);
    a.setAttribute('href', link);
    if (styles)
        css(a, styles);
    bind(a, { action: 'link', link }, ctx);
    return field(ctx, a, name);
}
function eyebrow(ctx, color, styles) {
    const t = text(ctx.c.eyebrow, 60);
    if (!t)
        return null;
    const p = make('p', {
        margin: '0',
        fontSize: '12px',
        fontWeight: '600',
        letterSpacing: '0.14em',
        textTransform: 'uppercase',
        lineHeight: '1.3',
        color: color || 'inherit',
    }, t);
    if (styles)
        css(p, styles);
    return field(ctx, p, 'eyebrow');
}
function heading(ctx, styles) {
    const t = text(ctx.c.title, 160);
    if (!t)
        return null;
    const h = make('h2', {
        margin: '0',
        fontFamily: ctx.heading,
        fontWeight: '500',
        letterSpacing: '-0.02em',
        lineHeight: '1.08',
        textWrap: 'balance',
        overflowWrap: 'break-word',
    }, t);
    h.id = 'tappd-banner-title-' + ctx.opts.idPrefix;
    if (styles)
        css(h, styles);
    ctx.titleEl = h;
    return field(ctx, h, 'title');
}
function paragraph(value, styles) {
    const t = text(value, 400);
    if (!t)
        return null;
    const p = make('p', { margin: '0', fontSize: '15px', lineHeight: '1.55' }, t);
    if (styles)
        css(p, styles);
    return p;
}
function closeButton(ctx, styles) {
    const onClose = ctx.opts.onClose;
    if (!onClose)
        return null;
    const b = make('button', {
        alignItems: 'center',
        justifyContent: 'center',
        width: '36px',
        height: '36px',
        flexShrink: '0',
        borderRadius: '8px',
        color: 'inherit',
        opacity: '0.7',
    });
    b.setAttribute('type', 'button');
    b.setAttribute('aria-label', ctx.opts.closeLabel || 'Close');
    b.appendChild(icon(CLOSE, 16));
    b.addEventListener('click', (e) => {
        e.preventDefault();
        onClose();
    });
    if (styles)
        css(b, styles);
    return b;
}
/** Editor preview: tags a part with the field it shows, so a click can jump to that field. */
function field(ctx, node, name) {
    if (node && ctx.opts.preview)
        node.setAttribute('data-tappd-field', name);
    return node;
}
function message(ctx, styles) {
    return field(ctx, paragraph(ctx.c.message, styles), 'message');
}
function append(parent, ...kids) {
    for (const k of kids)
        if (k)
            parent.appendChild(k);
}
function actionsRow(ctx, primary, secondary, styles) {
    if (!primary && !secondary)
        return null;
    const row = make('div', { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '12px 24px', marginTop: '6px' });
    append(row, primary, secondary);
    if (styles)
        css(row, styles);
    return row;
}
// ---------------------------------------------------------------- the styles
function announcement(ctx) {
    const { root, c } = ctx;
    const cta = ctaOf(c);
    let messages = [];
    if (Array.isArray(c.messages)) {
        for (const m of c.messages.slice(0, 5)) {
            const t = text(m && m.text, 140);
            if (t)
                messages.push({ text: t, linkText: text(m.linkText, 40), link: safeLink(m.link) });
        }
    }
    if (!messages.length) {
        messages = [{ text: text(c.title, 140) || text(c.message, 140), linkText: cta ? cta.text : '', link: cta ? cta.link : '' }];
    }
    css(root, { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '4px', minHeight: '44px', padding: '4px 8px' });
    const many = messages.length > 1;
    const arrowBtn = (label, d) => {
        const b = make('button', { alignItems: 'center', justifyContent: 'center', width: '32px', height: '32px', flexShrink: '0', color: 'inherit', opacity: '0.7', borderRadius: '6px' });
        b.setAttribute('type', 'button');
        b.setAttribute('aria-label', label);
        b.appendChild(icon(d, 16));
        return b;
    };
    const prev = many ? arrowBtn('Previous message', ['M15 18l-6-6 6-6']) : make('span', { width: '32px', flexShrink: '0' });
    const line = make('p', {
        margin: '0',
        flex: '1',
        minWidth: '0',
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'center',
        columnGap: '10px',
        rowGap: '2px',
        textAlign: 'center',
        fontSize: '13px',
        fontWeight: '500',
        letterSpacing: '0.02em',
        lineHeight: '1.4',
    });
    line.setAttribute('aria-live', 'off');
    field(ctx, line, 'messages');
    const msgText = make('span');
    const sep = make('span', { opacity: '0.45' }, '·');
    sep.setAttribute('aria-hidden', 'true');
    const link = make('a', {
        display: 'inline-flex',
        alignItems: 'center',
        gap: '6px',
        textDecoration: 'underline',
        textUnderlineOffset: '3px',
        textDecorationColor: withAlpha(ctx.fg, 0.55),
    });
    const linkLabel = make('span');
    link.appendChild(linkLabel);
    link.appendChild(icon(ARROW, 14));
    append(line, msgText, sep, link);
    const right = make('div', { display: 'flex', alignItems: 'center', gap: '2px', flexShrink: '0' });
    const dots = make('div', { display: 'flex', gap: '5px', marginRight: '6px' });
    dots.setAttribute('aria-hidden', 'true');
    const dotEls = messages.map(() => {
        const dot = make('span', { display: 'block', width: '5px', height: '5px', borderRadius: '50%', backgroundColor: 'currentColor' });
        dots.appendChild(dot);
        return dot;
    });
    const next = many ? arrowBtn('Next message', ['M9 18l6-6-6-6']) : null;
    if (many)
        append(right, dots, next);
    const close = closeButton(ctx);
    append(right, close);
    if (!many && !close)
        right.appendChild(make('span', { width: '32px' }));
    let i = 0;
    let current = messages[0];
    const show = (n) => {
        i = (n + messages.length) % messages.length;
        current = messages[i];
        msgText.textContent = current.text;
        // The editor preview shows the link as soon as it has words, before its page is added.
        const hasLink = !!(current.linkText && (current.link || ctx.opts.preview));
        css(link, { display: hasLink ? 'inline-flex' : 'none' });
        css(sep, { display: hasLink ? 'inline' : 'none' });
        linkLabel.textContent = current.linkText;
        if (hasLink)
            link.setAttribute('href', current.link);
        else
            link.removeAttribute('href');
        dotEls.forEach((dot, k) => css(dot, { opacity: k === i ? '1' : '0.35' }));
    };
    link.addEventListener('click', (e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) {
            if (!ctx.opts.preview)
                ctx.opts.onCta({ action: 'none' });
            return;
        }
        e.preventDefault();
        ctx.opts.onCta({ action: 'link', link: current.link });
    });
    show(0);
    if (many) {
        let paused = false;
        const manual = (step) => () => {
            line.setAttribute('aria-live', 'polite');
            show(i + step);
        };
        prev.addEventListener('click', manual(-1));
        if (next)
            next.addEventListener('click', manual(1));
        root.addEventListener('mouseenter', () => { paused = true; });
        root.addEventListener('mouseleave', () => { paused = false; });
        root.addEventListener('focusin', () => { paused = true; });
        root.addEventListener('focusout', () => { paused = false; });
        const reduce = typeof window !== 'undefined' && typeof window.matchMedia === 'function'
            && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (!reduce)
            ctx.every(5000, () => { if (!paused)
                show(i + 1); });
    }
    append(root, prev, line, right);
    ctx.layouts.push((size) => {
        css(line, { fontSize: size === 'sm' ? '12px' : '13px' });
        css(sep, { visibility: size === 'sm' ? 'hidden' : 'visible', width: size === 'sm' ? '100%' : '', height: size === 'sm' ? '0' : '', overflow: 'hidden' });
        css(dots, { display: size === 'sm' ? 'none' : 'flex' });
    });
}
function countdown(ctx) {
    const { root, c } = ctx;
    const cta = ctaOf(c);
    const end = c.endsAt ? new Date(c.endsAt).getTime() : NaN;
    const left = make('p', { margin: '0', display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', columnGap: '10px', rowGap: '2px', fontSize: '14px', lineHeight: '1.35' });
    const t = text(c.title, 80);
    if (t) {
        const title = make('span', { fontFamily: ctx.heading, fontStyle: 'italic', fontSize: '20px', fontWeight: '500', letterSpacing: '-0.01em' }, t);
        title.id = 'tappd-banner-title-' + ctx.opts.idPrefix;
        ctx.titleEl = title;
        left.appendChild(field(ctx, title, 'title'));
    }
    const m = text(c.message, 120);
    if (m)
        left.appendChild(field(ctx, make('span', { opacity: '0.85' }, m), 'message'));
    const timer = make('div', { display: 'flex', alignItems: 'center', gap: '6px' });
    const label = make('span', { fontSize: '11px', letterSpacing: '0.1em', textTransform: 'uppercase', opacity: '0.75', marginRight: '6px' }, 'Ends in');
    timer.appendChild(label);
    const units = ['days', 'hrs', 'min', 'sec'].map((name, k) => {
        const box = make('div', {
            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '2px',
            minWidth: '48px', height: '46px', padding: '0 6px', borderRadius: '8px', backgroundColor: withAlpha(ctx.fg, 0.14),
        });
        const value = make('span', { fontSize: '18px', fontWeight: '600', lineHeight: '1', fontVariantNumeric: 'tabular-nums' }, '00');
        box.appendChild(value);
        box.appendChild(make('span', { fontSize: '9px', letterSpacing: '0.1em', textTransform: 'uppercase', opacity: '0.7', lineHeight: '1' }, name));
        timer.appendChild(box);
        if (k < 3) {
            const colon = make('span', { opacity: '0.5', fontWeight: '600' }, ':');
            colon.setAttribute('aria-hidden', 'true');
            timer.appendChild(colon);
        }
        return { box, value };
    });
    const spoken = make('span', { position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clipPath: 'inset(50%)', whiteSpace: 'nowrap' });
    timer.appendChild(spoken);
    timer.setAttribute('role', 'timer');
    const right = make('div', { display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '8px' });
    if (cta)
        right.appendChild(solidButton(ctx, cta, { bg: ctx.accent, fg: ctx.accentText }, { minHeight: '40px', fontSize: '14px', padding: '0 20px' }));
    const close = closeButton(ctx);
    append(right, close);
    const tick = () => {
        const ms = Math.max(0, end - Date.now());
        const s = Math.floor(ms / 1000);
        const parts = [Math.floor(s / 86400), Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60, s % 60];
        units.forEach((u, k) => { u.value.textContent = two(parts[k]); });
        css(units[0].box, { display: parts[0] > 0 ? 'flex' : 'none' });
        const colon0 = units[0].box.nextSibling;
        if (colon0)
            css(colon0, { display: parts[0] > 0 ? 'inline' : 'none' });
        spoken.textContent = (parts[0] ? parts[0] + ' days ' : '') + parts[1] + ' hours ' + parts[2] + ' minutes left';
        if (ms <= 0 && !ctx.opts.preview)
            css(root, { display: 'none' });
    };
    const hasTimer = isFinite(end);
    if (hasTimer) {
        tick();
        ctx.every(1000, tick);
    }
    append(root, left, hasTimer ? timer : null, right);
    ctx.layouts.push((size) => {
        const wide = size === 'lg';
        css(root, wide
            ? { display: 'grid', gridTemplateColumns: hasTimer ? 'minmax(0,1fr) auto minmax(0,1fr)' : 'minmax(0,1fr) auto', alignItems: 'center', gap: '24px', padding: '10px 12px 10px 32px', textAlign: 'left', flexDirection: '' }
            : { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px', padding: '14px 44px 14px', textAlign: 'center', gridTemplateColumns: '' });
        css(left, { justifyContent: wide ? 'flex-start' : 'center' });
        css(label, { display: size === 'sm' ? 'none' : 'inline' });
        if (close)
            css(close, wide ? { position: '', top: '', right: '' } : { position: 'absolute', top: '6px', right: '6px' });
        css(right, { justifyContent: wide ? 'flex-end' : 'center' });
    });
}
function promoCode(ctx) {
    const { root, c } = ctx;
    const code = text(c.code, 40);
    const cta = ctaOf(c);
    css(root, { display: 'flex', justifyContent: 'space-between' });
    const rings = [220, 140].map((sz) => {
        const r = make('div', { position: 'absolute', right: -sz / 4 + 'px', top: -sz / 4 + 'px', width: sz + 'px', height: sz + 'px', borderRadius: '50%', border: '1px solid ' + withAlpha(ctx.fg, 0.1), pointerEvents: 'none' });
        r.setAttribute('aria-hidden', 'true');
        return r;
    });
    const copy = make('div', { position: 'relative', display: 'flex', flexDirection: 'column', gap: '10px', maxWidth: '600px', minWidth: '0' });
    const h = heading(ctx, { fontSize: '40px' });
    const msg = message(ctx, { opacity: '0.8' });
    append(copy, eyebrow(ctx, ctx.accent), h, msg);
    if (cta && cta.action === 'link' && !code)
        append(copy, actionsRow(ctx, solidButton(ctx, cta, { bg: ctx.accent, fg: ctx.accentText }), null));
    else if (cta && cta.action === 'link')
        copy.appendChild(textLink(ctx, cta.text, cta.link, { fontSize: '14px', minHeight: '32px' }, 'cta'));
    let ticket = null;
    let codeEl = null;
    let codeBox = null;
    let btnWrap = null;
    let copyBtn = null;
    if (code) {
        ticket = make('div', {
            position: 'relative', display: 'flex', alignItems: 'stretch', flexShrink: '0',
            backgroundColor: '#ffffff', color: INK, borderRadius: '14px',
            boxShadow: '0 1px 2px rgba(0,0,0,.06), 0 8px 24px rgba(0,0,0,.08)',
        });
        for (const side of ['left', 'right']) {
            const notch = make('span', { display: 'block', position: 'absolute', top: '50%', width: '20px', height: '20px', marginTop: '-10px', borderRadius: '50%', backgroundColor: ctx.bg });
            css(notch, side === 'left' ? { left: '-10px' } : { right: '-10px' });
            notch.setAttribute('aria-hidden', 'true');
            ticket.appendChild(notch);
        }
        codeBox = make('div', { display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: '4px', padding: '16px 24px', borderRight: '2px dashed rgba(20,20,20,.16)', minWidth: '0', flex: '1' });
        codeBox.appendChild(make('span', { fontSize: '11px', letterSpacing: '0.12em', textTransform: 'uppercase', color: '#6b6b6b' }, 'Your code'));
        codeEl = make('span', { fontSize: '24px', fontWeight: '600', letterSpacing: '0.14em', lineHeight: '1.2', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }, code);
        codeBox.appendChild(field(ctx, codeEl, 'code'));
        btnWrap = make('div', { display: 'flex', alignItems: 'center', padding: '14px 18px' });
        const btn = make('button', {
            alignItems: 'center', justifyContent: 'center', gap: '8px', minHeight: '44px', minWidth: '132px', padding: '0 18px',
            borderRadius: '10px', backgroundColor: ctx.accent, color: ctx.accentText, fontFamily: 'inherit', fontSize: '14px', fontWeight: '600', whiteSpace: 'nowrap',
        });
        btn.setAttribute('type', 'button');
        const copyIcon = icon(COPY, 16);
        const doneIcon = icon(CHECK, 16, 2.4);
        css(doneIcon, { display: 'none' });
        const btnLabel = make('span', undefined, 'Copy code');
        btnLabel.setAttribute('aria-live', 'polite');
        append(btn, copyIcon, doneIcon, btnLabel);
        let reset = null;
        btn.addEventListener('click', (e) => {
            e.preventDefault();
            copyText(code);
            ctx.opts.onCta({ action: 'copy' });
            btnLabel.textContent = 'Copied';
            css(copyIcon, { display: 'none' });
            css(doneIcon, { display: 'block' });
            clearTimeout(reset);
            reset = setTimeout(() => {
                btnLabel.textContent = 'Copy code';
                css(copyIcon, { display: 'block' });
                css(doneIcon, { display: 'none' });
            }, 2000);
        });
        ctx.cleanups.push(() => clearTimeout(reset));
        copyBtn = btn;
        btnWrap.appendChild(btn);
        append(ticket, codeBox, btnWrap);
    }
    append(root, rings[0], rings[1], copy, ticket);
    ctx.layouts.push((size) => {
        const sm = size === 'sm';
        // Side by side only when there's room; below that the ticket sits under the text.
        css(root, {
            flexDirection: size === 'lg' ? 'row' : 'column',
            alignItems: size === 'lg' ? 'center' : sm ? 'stretch' : 'flex-start',
            gap: size === 'lg' ? '40px' : '24px',
            padding: size === 'lg' ? '40px 48px' : size === 'md' ? '32px 36px' : '28px 20px 24px',
        });
        rings.forEach((r) => css(r, { display: size === 'lg' ? 'block' : 'none' }));
        if (h)
            css(h, { fontSize: size === 'lg' ? '40px' : size === 'md' ? '32px' : '26px' });
        if (codeEl)
            css(codeEl, { fontSize: sm ? '20px' : '24px' });
        // Phones: code on top, a full-width Copy button under it.
        if (ticket)
            css(ticket, { flexDirection: sm ? 'column' : 'row' });
        if (codeBox)
            css(codeBox, sm
                ? { borderRight: '0', borderBottom: '2px dashed rgba(20,20,20,.16)', alignItems: 'center', textAlign: 'center', padding: '16px 20px 14px' }
                : { borderRight: '2px dashed rgba(20,20,20,.16)', borderBottom: '0', alignItems: 'flex-start', textAlign: 'left', padding: '16px 24px' });
        if (btnWrap)
            css(btnWrap, { padding: sm ? '12px' : '14px 18px' });
        if (copyBtn)
            css(copyBtn, { width: sm ? '100%' : '' });
    });
}
function copyText(value) {
    try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
            navigator.clipboard.writeText(value).catch(() => fallbackCopy(value));
            return;
        }
    }
    catch ( /* fall through */_a) { /* fall through */ }
    fallbackCopy(value);
}
function fallbackCopy(value) {
    try {
        const ta = document.createElement('textarea');
        ta.value = value;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
    }
    catch ( /* nothing more to try */_a) { /* nothing more to try */ }
}
function bigOffer(ctx) {
    const { root, c } = ctx;
    const cta = ctaOf(c);
    const second = secondaryOf(c);
    const big = make('div', { display: 'flex', alignItems: 'flex-end', gap: '10px', minWidth: '0' });
    const bigText = text(c.bigText, 8);
    const numberEl = bigText ? make('span', { fontFamily: ctx.heading, fontWeight: '400', lineHeight: '0.8', letterSpacing: '-0.05em', whiteSpace: 'nowrap' }, bigText) : null;
    const suffixText = text(c.bigSuffix, 12);
    const suffixEl = suffixText ? make('span', { fontFamily: ctx.heading, fontStyle: 'italic', lineHeight: '1', paddingBottom: '4px' }, suffixText) : null;
    append(big, field(ctx, numberEl, 'bigText'), field(ctx, suffixEl, 'bigSuffix'));
    const divider = make('div', { position: 'absolute', top: '0', bottom: '0', width: '1px', backgroundColor: withAlpha(ctx.fg, 0.2) });
    divider.setAttribute('aria-hidden', 'true');
    const copy = make('div', { display: 'flex', flexDirection: 'column', gap: '14px', minWidth: '0' });
    const h = heading(ctx);
    append(copy, eyebrow(ctx, undefined, { opacity: '0.75' }), h, message(ctx, { opacity: '0.82' }), actionsRow(ctx, cta ? solidButton(ctx, cta, { bg: ctx.accent, fg: ctx.accentText }) : null, second ? textLink(ctx, second.text, second.link, { textDecorationColor: withAlpha(ctx.fg, 0.5) }) : null));
    append(root, bigText || suffixText ? divider : null, bigText || suffixText ? big : null, copy);
    ctx.layouts.push((size) => {
        const lg = size === 'lg';
        css(root, lg
            ? { display: 'grid', gridTemplateColumns: '42% minmax(0,1fr)', alignItems: 'center', minHeight: '300px', padding: '0', gap: '0' }
            : { display: 'flex', flexDirection: 'column', alignItems: 'flex-start', minHeight: '', padding: size === 'md' ? '40px 40px 36px' : '32px 24px 28px', gap: '24px' });
        css(divider, { display: lg ? 'block' : 'none', left: '42%' });
        css(big, { padding: lg ? '48px 32px 48px 56px' : '0' });
        if (numberEl)
            css(numberEl, { fontSize: lg ? '168px' : size === 'md' ? '120px' : '88px' });
        if (suffixEl)
            css(suffixEl, { fontSize: lg ? '44px' : size === 'md' ? '34px' : '28px' });
        css(copy, { padding: lg ? '48px 56px 48px 40px' : '0' });
        if (h)
            css(h, { fontSize: lg ? '38px' : size === 'md' ? '32px' : '26px' });
    });
}
function editorial(ctx) {
    const { root, c, d } = ctx;
    const cta = ctaOf(c);
    const second = secondaryOf(c);
    const img = safeImage(c.imageUrl);
    const center = d.textAlign === 'center';
    if (img) {
        const photo = make('div', { position: 'absolute', top: '0', right: '0', bottom: '0', left: '0', backgroundImage: 'url("' + img.replace(/"/g, '%22') + '")', backgroundSize: 'cover', backgroundPosition: d.imageFocus === 'left' ? 'left center' : d.imageFocus === 'right' ? 'right center' : 'center' });
        photo.setAttribute('aria-hidden', 'true');
        const o = Number(d.overlayOpacity);
        const tint = make('div', { position: 'absolute', top: '0', right: '0', bottom: '0', left: '0', backgroundColor: ctx.bg, opacity: String(isFinite(o) ? Math.min(90, Math.max(0, o)) / 100 : 0.35) });
        tint.setAttribute('aria-hidden', 'true');
        append(root, photo, tint);
    }
    const copy = make('div', { position: 'relative', display: 'flex', flexDirection: 'column', gap: '18px', maxWidth: '580px', alignItems: center ? 'center' : 'flex-start', textAlign: center ? 'center' : 'left' });
    const eb = eyebrow(ctx, undefined, { display: 'flex', alignItems: 'center', gap: '12px', opacity: '0.85' });
    if (eb && !center)
        eb.insertBefore(make('span', { display: 'block', width: '32px', height: '1px', backgroundColor: 'currentColor', opacity: '0.7' }), eb.firstChild);
    const h = heading(ctx, { fontWeight: '400', letterSpacing: '-0.025em', lineHeight: '1.03' });
    const msg = message(ctx, { fontSize: '17px', opacity: '0.82', maxWidth: '460px' });
    const actions = actionsRow(ctx, cta ? solidButton(ctx, cta, { bg: ctx.accent, fg: ctx.accentText }, { minHeight: '52px', padding: '0 32px' }) : null, second ? textLink(ctx, second.text, second.link, { textDecorationColor: withAlpha(ctx.fg, 0.5) }) : null, { marginTop: '10px', justifyContent: center ? 'center' : 'flex-start' });
    append(copy, eb, h, msg, actions);
    root.appendChild(copy);
    ctx.layouts.push((size) => {
        css(root, {
            display: 'flex',
            alignItems: size === 'sm' ? 'flex-end' : 'center',
            justifyContent: center ? 'center' : 'flex-start',
            minHeight: size === 'lg' ? '480px' : size === 'md' ? '420px' : '440px',
            padding: size === 'lg' ? '64px' : size === 'md' ? '48px' : '28px 24px',
        });
        if (h)
            css(h, { fontSize: size === 'lg' ? '64px' : size === 'md' ? '52px' : '38px' });
        if (msg)
            css(msg, { fontSize: size === 'sm' ? '16px' : '17px' });
    });
}
function feature(ctx) {
    const { root, c, d } = ctx;
    const cta = ctaOf(c);
    const second = secondaryOf(c);
    const img = safeImage(c.imageUrl);
    const imageRight = d.imagePosition === 'right';
    css(root, { border: '1px solid ' + withAlpha(ctx.fg, 0.12) });
    let media = null;
    if (img) {
        media = make('div', { position: 'relative', overflow: 'hidden', backgroundColor: withAlpha(ctx.accent, 0.08) });
        const pic = make('img', { position: 'absolute', top: '0', left: '0', width: '100%', height: '100%', objectFit: 'cover' });
        pic.setAttribute('src', img);
        pic.setAttribute('alt', text(c.imageAlt, 200));
        media.appendChild(pic);
    }
    const body = make('div', { display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: '16px', minWidth: '0' });
    const h = heading(ctx, { fontWeight: '400', letterSpacing: '-0.025em', lineHeight: '1.06' });
    let list = null;
    if (Array.isArray(c.points)) {
        const pts = c.points.map((p) => text(p, 80)).filter(Boolean).slice(0, 4);
        if (pts.length) {
            list = make('ul', { display: 'flex', flexDirection: 'column', gap: '10px', margin: '2px 0', padding: '0', listStyle: 'none' });
            for (const p of pts) {
                const li = make('li', { display: 'flex', alignItems: 'center', gap: '12px', fontSize: '14px', lineHeight: '1.4' });
                const dot = make('span', { display: 'flex', alignItems: 'center', justifyContent: 'center', width: '24px', height: '24px', flexShrink: '0', borderRadius: '50%', backgroundColor: withAlpha(ctx.accent, 0.12), color: ctx.accent });
                dot.appendChild(icon(CHECK, 13, 2.6));
                li.appendChild(dot);
                li.appendChild(make('span', undefined, p));
                list.appendChild(li);
            }
        }
    }
    append(body, eyebrow(ctx, ctx.accent), h, message(ctx, { fontSize: '16px', opacity: '0.8' }), list, actionsRow(ctx, cta ? solidButton(ctx, cta, { bg: ctx.accent, fg: ctx.accentText }, { minHeight: '50px', padding: '0 28px' }) : null, second ? textLink(ctx, second.text, second.link) : null));
    append(root, media, body);
    ctx.layouts.push((size) => {
        const stacked = size === 'sm' || !media;
        css(root, { display: 'grid', gridTemplateColumns: stacked ? 'minmax(0,1fr)' : 'repeat(2, minmax(0,1fr))' });
        if (media)
            css(media, { order: !stacked && imageRight ? '2' : '0', minHeight: size === 'lg' ? '420px' : size === 'md' ? '340px' : '220px', height: size === 'sm' ? '220px' : '' });
        css(body, { padding: size === 'lg' ? '48px 56px' : size === 'md' ? '36px' : '24px 20px 28px' });
        if (h)
            css(h, { fontSize: size === 'lg' ? '44px' : size === 'md' ? '34px' : '28px' });
    });
}
function corner(ctx) {
    const { root, c } = ctx;
    const cta = ctaOf(c);
    const img = safeImage(c.imageUrl);
    css(root, { display: 'flex', alignItems: 'center', gap: '16px', padding: '16px', border: '1px solid ' + withAlpha(ctx.fg, 0.1), maxWidth: '480px' });
    let thumb = null;
    if (img) {
        thumb = make('div', { position: 'relative', width: '88px', height: '88px', flexShrink: '0', borderRadius: '12px', overflow: 'hidden', backgroundColor: withAlpha(ctx.accent, 0.08) });
        const pic = make('img', { position: 'absolute', top: '0', left: '0', width: '100%', height: '100%', objectFit: 'cover' });
        pic.setAttribute('src', img);
        pic.setAttribute('alt', text(c.imageAlt, 200));
        thumb.appendChild(pic);
    }
    const body = make('div', { flex: '1', minWidth: '0', display: 'flex', flexDirection: 'column', gap: '4px', paddingRight: ctx.opts.onClose ? '24px' : '0' });
    const eb = eyebrow(ctx, ctx.accent, { fontSize: '11px', letterSpacing: '0.12em', display: 'flex', alignItems: 'center', gap: '6px' });
    if (eb)
        eb.insertBefore(make('span', { display: 'block', width: '6px', height: '6px', borderRadius: '50%', backgroundColor: 'currentColor' }), eb.firstChild);
    const h = heading(ctx, { fontSize: '19px', lineHeight: '1.2', letterSpacing: '-0.01em' });
    let link = null;
    if (cta) {
        if (cta.action === 'link' && cta.link) {
            link = make('a', { display: 'inline-flex', alignItems: 'center', gap: '6px', marginTop: '4px', minHeight: '28px', fontSize: '14px', fontWeight: '600', color: ctx.accent });
            link.setAttribute('href', cta.link);
        }
        else {
            link = make('button', { alignItems: 'center', gap: '6px', marginTop: '4px', minHeight: '28px', fontSize: '14px', fontWeight: '600', color: ctx.accent, fontFamily: 'inherit' });
            link.setAttribute('type', 'button');
        }
        link.appendChild(make('span', undefined, cta.text));
        link.appendChild(icon(ARROW, 14, 2.2));
        bind(link, cta, ctx);
        field(ctx, link, 'cta');
    }
    append(body, eb, h, message(ctx, { fontSize: '13px', opacity: '0.7', lineHeight: '1.45' }), link);
    append(root, thumb, body, closeButton(ctx, { position: 'absolute', top: '6px', right: '6px', width: '32px', height: '32px' }));
    ctx.layouts.push((size) => {
        if (thumb)
            css(thumb, { width: size === 'sm' ? '72px' : '88px', height: size === 'sm' ? '72px' : '88px' });
        if (h)
            css(h, { fontSize: size === 'sm' ? '17px' : '19px' });
    });
}
function shipping(ctx) {
    const { root, c } = ctx;
    const goal = Number(c.shippingGoal);
    const hasGoal = isFinite(goal) && goal > 0;
    css(root, { display: 'flex', alignItems: 'center', justifyContent: 'center', borderBottom: '1px solid ' + withAlpha(ctx.fg, 0.1) });
    const badge = make('span', { display: 'flex', alignItems: 'center', justifyContent: 'center', width: '32px', height: '32px', flexShrink: '0', borderRadius: '50%', backgroundColor: withAlpha(ctx.accent, 0.12), color: ctx.accent });
    badge.appendChild(icon(TRUCK, 16, 1.8));
    const line = make('p', { margin: '0', fontSize: '14px', lineHeight: '1.4', minWidth: '0' });
    line.setAttribute('aria-live', 'polite');
    field(ctx, line, 'message');
    const track = make('div', { position: 'relative', height: '6px', borderRadius: '999px', backgroundColor: withAlpha(ctx.fg, 0.1), overflow: 'hidden', flexShrink: '0' });
    track.setAttribute('role', 'progressbar');
    track.setAttribute('aria-label', 'Progress to free shipping');
    const fill = make('div', { height: '100%', width: '0%', borderRadius: '999px', backgroundColor: ctx.accent });
    fill.className = 'tappd-fill';
    track.appendChild(fill);
    const amounts = make('span', { fontSize: '13px', opacity: '0.65', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' });
    const close = closeButton(ctx, { position: 'absolute', top: '50%', right: '8px', marginTop: '-18px' });
    /** Puts a template's {amount} or {goal} in bold. */
    const fillLine = (template, values) => {
        while (line.firstChild)
            line.removeChild(line.firstChild);
        const parts = template.split(/(\{amount\}|\{goal\})/);
        for (const part of parts) {
            const key = part === '{amount}' ? 'amount' : part === '{goal}' ? 'goal' : '';
            if (key)
                line.appendChild(make('strong', { fontWeight: '600' }, values[key] || ''));
            else if (part)
                line.appendChild(document.createTextNode(part));
        }
    };
    let known = false;
    let last = '';
    let sizeNow = 'lg';
    const render = (cart) => {
        const key = cart ? cart.total + cart.currency : 'none';
        if (key === last)
            return;
        last = key;
        known = !!cart && hasGoal;
        const currency = (cart && cart.currency) || text(c.currency, 3) || 'USD';
        const goalText = hasGoal ? formatMoney(goal, currency) : '';
        if (!known) {
            fillLine(text(c.offerText, 160) || 'Free shipping on orders over {goal}', { goal: goalText });
        }
        else {
            const total = cart ? cart.total : 0;
            const left = Math.max(0, goal - total);
            if (left <= 0)
                fillLine(text(c.title, 160) || 'You’ve got free shipping', {});
            else
                fillLine(text(c.message, 160) || 'You’re {amount} away from free shipping', { amount: formatMoney(left, currency), goal: goalText });
            const pct = Math.min(100, Math.max(0, Math.round((total / goal) * 100)));
            css(fill, { width: pct + '%' });
            track.setAttribute('aria-valuemin', '0');
            track.setAttribute('aria-valuemax', String(goal));
            track.setAttribute('aria-valuenow', String(Math.min(goal, total)));
            amounts.textContent = formatMoney(total, currency) + ' / ' + goalText;
        }
        css(track, { display: known ? 'block' : 'none' });
        css(amounts, { display: known && sizeNow !== 'sm' ? 'inline' : 'none' });
    };
    render(null);
    const getCart = ctx.opts.getCart;
    if (getCart && hasGoal) {
        let busy = false;
        const refresh = () => {
            if (busy)
                return;
            busy = true;
            getCart().then((cart) => { busy = false; render(cart); }, () => { busy = false; });
        };
        refresh();
        if (!ctx.opts.preview && typeof document !== 'undefined') {
            ctx.every(6000, () => { if (!document.hidden)
                refresh(); });
            // Most themes add to the cart with a form post or an Add button: check again right after.
            const soon = (e) => {
                const t = e.target;
                if (!t || !t.closest)
                    return;
                if (e.type === 'submit' ? t.closest('form[action*="cart"]') : t.closest('[name="add"], .add_to_cart_button, [data-add-to-cart], button[type="submit"][name="add"]')) {
                    setTimeout(refresh, 900);
                    setTimeout(refresh, 2500);
                }
            };
            document.addEventListener('submit', soon, true);
            document.addEventListener('click', soon, true);
            const vis = () => { if (!document.hidden)
                refresh(); };
            document.addEventListener('visibilitychange', vis);
            ctx.cleanups.push(() => {
                document.removeEventListener('submit', soon, true);
                document.removeEventListener('click', soon, true);
                document.removeEventListener('visibilitychange', vis);
            });
        }
    }
    append(root, badge, line, track, amounts, close);
    ctx.layouts.push((size) => {
        sizeNow = size;
        const sm = size === 'sm';
        css(root, { flexDirection: sm ? 'column' : 'row', gap: sm ? '8px' : '16px', padding: sm ? '10px 44px 12px' : '10px 56px', minHeight: '52px', textAlign: sm ? 'center' : 'left' });
        css(badge, { display: sm ? 'none' : 'flex' });
        css(track, { width: sm ? '100%' : size === 'md' ? '180px' : '280px', display: known ? 'block' : 'none' });
        css(amounts, { display: known && !sm ? 'inline' : 'none' });
    });
}
const RENDERERS = {
    announcement,
    countdown,
    promo_code: promoCode,
    big_offer: bigOffer,
    editorial,
    feature,
    corner,
    shipping,
};
/** Default corner radius per style (bars are square, cards are rounded). */
const DEFAULT_RADIUS = {
    announcement: '0px',
    countdown: '0px',
    promo_code: '20px',
    big_offer: '20px',
    editorial: '20px',
    feature: '24px',
    corner: '16px',
    shipping: '0px',
};
/** Draws one of the eight styles from a version's content, design and config. */
export function renderStyledBanner(style, variant, opts) {
    ensureBannerStyles();
    const d = (variant && variant.design) || {};
    const c = (variant && variant.content) || {};
    const root = document.createElement('div');
    root.className = 'tappd-banner tappd-banner--' + style;
    root.style.setProperty('all', 'initial');
    const mode = d.fontStyle === 'serif' || d.fontStyle === 'sans' ? d.fontStyle : 'site';
    const site = opts.siteFonts || null;
    const body = mode === 'site' && site && site.body ? site.body : SANS;
    const head = mode === 'serif' ? SERIF : mode === 'sans' ? SANS : (site && (site.heading || site.body)) || SANS;
    const bg = text(d.backgroundColor, 40) || '#ffffff';
    const fg = text(d.textColor, 40) || INK;
    const isBar = style === 'announcement' || style === 'countdown' || style === 'shipping';
    const radius = isBar ? '0px' : text(d.borderRadius, 20) || DEFAULT_RADIUS[style];
    css(root, {
        display: 'block',
        position: 'relative',
        width: '100%',
        boxSizing: 'border-box',
        overflow: 'hidden',
        backgroundColor: bg,
        color: fg,
        fontFamily: body,
        fontSize: '15px',
        lineHeight: '1.5',
        textAlign: 'left',
        borderRadius: radius,
        margin: text(d.margin, 40) || '0',
        WebkitFontSmoothing: 'antialiased',
    });
    root.style.setProperty('--tappd-banner-text', fg);
    const cleanups = [];
    let alive = true;
    let wasConnected = false;
    const destroy = () => {
        if (!alive)
            return;
        alive = false;
        cleanups.forEach((fn) => { try {
            fn();
        }
        catch ( /* ignore */_a) { /* ignore */ } });
    };
    const ctx = {
        root,
        d,
        c,
        opts,
        bg,
        fg,
        accent: text(d.ctaBackgroundColor, 40) || INK,
        accentText: text(d.ctaTextColor, 40) || '#ffffff',
        radius,
        body,
        heading: head,
        layouts: [],
        cleanups,
        titleEl: null,
        every: (ms, fn) => {
            const id = setInterval(() => {
                if (!alive)
                    return clearInterval(id);
                if (root.isConnected)
                    wasConnected = true;
                else if (wasConnected) {
                    clearInterval(id);
                    destroy();
                    return;
                }
                fn();
            }, ms);
            cleanups.push(() => clearInterval(id));
        },
    };
    RENDERERS[style](ctx);
    let lastSize = null;
    const applyResponsive = () => {
        if (!alive)
            return;
        const w = root.clientWidth || (root.parentElement && root.parentElement.clientWidth) || 1024;
        const size = w < 560 ? 'sm' : w < 900 ? 'md' : 'lg';
        if (size === lastSize)
            return;
        lastSize = size;
        ctx.layouts.forEach((fn) => fn(size, w));
    };
    applyResponsive();
    return { element: root, titleEl: ctx.titleEl, applyResponsive, destroy };
}
/** Starter content and colours when someone picks a style (their own brand colour as the accent). */
export function styleStarter(style, brand) {
    const b = brand || '#1e3a5f';
    const ink = INK;
    const starters = {
        announcement: {
            content: { messages: [{ text: 'Free shipping on orders over $75', linkText: 'Shop new arrivals', link: '' }] },
            design: { backgroundColor: b, textColor: '#ffffff', ctaBackgroundColor: '#ffffff', ctaTextColor: b },
        },
        countdown: {
            content: { title: 'Winter sale', message: 'Up to 40% off sitewide', cta: { text: 'Shop the sale', link: '', action: 'link' } },
            design: { backgroundColor: b, textColor: '#ffffff', ctaBackgroundColor: '#ffffff', ctaTextColor: b },
        },
        promo_code: {
            content: { eyebrow: 'Welcome offer', title: '15% off your first order', message: 'Use the code at checkout.', code: 'WELCOME15' },
            design: { backgroundColor: '#f1ebe1', textColor: ink, ctaBackgroundColor: b, ctaTextColor: '#ffffff' },
        },
        big_offer: {
            content: { bigText: '30%', bigSuffix: 'off', eyebrow: 'The archive sale', title: 'Last season’s pieces at their lowest price', message: 'Ends Sunday at midnight, while stock lasts.', cta: { text: 'Shop the sale', link: '', action: 'link' } },
            design: { backgroundColor: b, textColor: '#ffffff', ctaBackgroundColor: '#ffffff', ctaTextColor: b },
        },
        editorial: {
            content: { eyebrow: 'New season', title: 'Quiet pieces for slow mornings', message: 'Made in small batches, built to last.', cta: { text: 'Shop the collection', link: '', action: 'link' } },
            design: { backgroundColor: '#1a1714', textColor: '#ffffff', ctaBackgroundColor: '#ffffff', ctaTextColor: ink, overlayOpacity: 35 },
        },
        feature: {
            content: { eyebrow: 'New collection', title: 'Made by hand, built for every day', message: 'Tell people what makes it worth a look.', points: ['Made in small batches', 'Free returns for 30 days'], cta: { text: 'Shop now', link: '', action: 'link' } },
            design: { backgroundColor: '#ffffff', textColor: ink, ctaBackgroundColor: b, ctaTextColor: '#ffffff' },
        },
        corner: {
            content: { eyebrow: 'Back in stock', title: 'Your bestseller is back', message: 'Limited quantities.', cta: { text: 'Shop now', link: '', action: 'link' } },
            design: { backgroundColor: '#ffffff', textColor: ink, ctaBackgroundColor: b, ctaTextColor: '#ffffff' },
        },
        shipping: {
            content: { shippingGoal: 75, message: 'You’re {amount} away from free shipping', title: 'You’ve got free shipping', offerText: 'Free shipping on orders over {goal}' },
            design: { backgroundColor: '#ffffff', textColor: ink, ctaBackgroundColor: b, ctaTextColor: '#ffffff' },
        },
    };
    return starters[style];
}
//# sourceMappingURL=bannerStyles.js.map