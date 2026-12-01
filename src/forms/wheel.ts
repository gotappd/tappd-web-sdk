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
import { burstConfetti } from '../confetti';
import { ensureGameStyles } from '../renderers/gameStyles';

export interface WheelBlockConfig {
  size?: number; // px, diameter
  colors?: string[]; // slice fills, repeated around the wheel
  textColor?: string; // '' or 'auto' picks black or white per slice
  borderColor?: string;
  pointerColor?: string;
  alignment?: 'left' | 'center' | 'right';
  padding?: number;
  slices?: string[]; // labels, filled in at render time
  rimWidth?: number; // 2..14 viewBox units (of 200), default 3
  rimLights?: boolean; // bulbs on the rim; they chase while spinning
  lightColor?: string;
  hubText?: string; // up to 6 chars, e.g. 'SPIN'
  hubColor?: string; // default borderColor
  hubTextColor?: string; // default pointerColor
  hubImage?: string; // logo URL, replaces hubText
  spinSeconds?: number; // 2..10, default 4.5
  shadow?: 'none' | 'soft' | 'lifted';
  confetti?: boolean;
  confettiColors?: string[];
}

export const DEFAULT_WHEEL_COLORS = ['#111827', '#F3F4F6'];
const SPIN_MS = 4500;
const REDUCED_SPIN_MS = 600;
const SVG_NS = 'http://www.w3.org/2000/svg';

export interface WheelSliceShape {
  label: string;
  path: string;
  fill: string;
  textColor: string;
  centerAngle: number;
}

function polar(cx: number, cy: number, r: number, angleDeg: number): [number, number] {
  const a = (angleDeg * Math.PI) / 180;
  return [cx + r * Math.sin(a), cy - r * Math.cos(a)];
}

/** Black or white, whichever reads better on the fill. */
export function contrastText(hex: string): string {
  const m = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i.exec(String(hex || '').trim());
  if (!m) return '#111827';
  const h = m[1].length === 3 ? m[1].split('').map((c) => c + c).join('') : m[1];
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum > 0.4 ? '#111827' : '#FFFFFF';
}

/** Slice paths and colours in a 0..200 viewBox. `r` is the slice radius (98 in v1). */
export function wheelSlices(labels: string[], cfg: WheelBlockConfig = {}, r = 98): WheelSliceShape[] {
  const n = labels.length;
  if (n === 0) return [];
  const colors = (cfg.colors && cfg.colors.length ? cfg.colors : DEFAULT_WHEEL_COLORS).filter(Boolean);
  const seg = 360 / n;
  const c = 100;
  return labels.map((label, i) => {
    let fill = colors[i % colors.length];
    // The last slice touches the first; with 3+ colors swap in one that matches neither neighbour.
    if (i === n - 1 && n > 1 && colors.length > 2 && n % colors.length === 1) fill = colors[1];
    const start = i * seg;
    const end = start + seg;
    const [x1, y1] = polar(c, c, r, start);
    const [x2, y2] = polar(c, c, r, end);
    const large = seg > 180 ? 1 : 0;
    const path = n === 1
      ? `M ${c} ${c - r} A ${r} ${r} 0 1 1 ${c - 0.01} ${c - r} Z`
      : `M ${c} ${c} L ${x1.toFixed(3)} ${y1.toFixed(3)} A ${r} ${r} 0 ${large} 1 ${x2.toFixed(3)} ${y2.toFixed(3)} Z`;
    const auto = !cfg.textColor || cfg.textColor === 'auto';
    return { label, path, fill, textColor: auto ? contrastText(fill) : cfg.textColor!, centerAngle: start + seg / 2 };
  });
}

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

function num(value: unknown, min: number, max: number, fallback: number): number {
  const n = Number(value);
  if (value === undefined || value === null || value === '' || !isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

/** Rim, hub and label positions for a config (contract: IAM_GAMES_PLAN "Game styling v2"). */
export function wheelGeometry(cfg: WheelBlockConfig = {}): WheelGeometry {
  const hasHub = Boolean((cfg.hubText && String(cfg.hubText).trim()) || cfg.hubImage);
  const hubR = hasHub ? 22 : 12;
  const legacy = (cfg.rimWidth === undefined || cfg.rimWidth === null) && !cfg.rimLights;
  if (legacy) {
    return { legacy, sliceR: 98, rimR: 98, rimStroke: 3, hubR, labelX: 176, labelRoom: hasHub ? 176 - 100 - hubR - 4 : 60, pointerTip: 18, lights: 0 };
  }
  let w = num(cfg.rimWidth, 2, 14, 3);
  if (cfg.rimLights && w < 8) w = 8;
  const sliceR = 100 - w;
  const labelX = 100 + sliceR - 8;
  return {
    legacy,
    sliceR,
    rimR: 100 - w / 2,
    rimStroke: w,
    hubR,
    labelX,
    labelRoom: Math.min(60, labelX - 100 - hubR - 4),
    pointerTip: w + 14,
    lights: cfg.rimLights ? 16 : 0,
  };
}

/** Spin length in ms: spinSeconds (2..10) or 4.5 s. */
export function wheelSpinMs(cfg: WheelBlockConfig = {}): number {
  return Math.round(num(cfg.spinSeconds, 2, 10, SPIN_MS / 1000) * 1000);
}

export function shadowFilter(shadow: unknown): string {
  if (shadow === 'soft') return 'drop-shadow(0 4px 12px rgba(0,0,0,0.16))';
  if (shadow === 'lifted') return 'drop-shadow(0 14px 24px rgba(0,0,0,0.28))';
  return '';
}

/** Hub text: up to 6 chars, sized to fit inside the hub. */
export function fitHubText(text: string, hubR: number): { text: string; fontSize: number } {
  const t = String(text || '').trim().slice(0, 6);
  const fontSize = Math.min(hubR * 0.62, (hubR * 1.6) / (0.64 * Math.max(1, t.length)));
  return { text: t, fontSize: Math.round(fontSize * 10) / 10 };
}

/**
 * Rotation (degrees, clockwise) that brings slice `index` under the top pointer after
 * `turns` full turns. `jitter` (-1..1) moves the stop within the slice so it doesn't
 * always land dead centre; it stays clear of the slice edges.
 */
export function targetRotation(index: number, count: number, turns = 6, jitter = 0): number {
  const seg = 360 / count;
  const centre = (index + 0.5) * seg;
  const offset = Math.max(-1, Math.min(1, jitter)) * seg * 0.35;
  return turns * 360 + (360 - centre) + offset;
}

/**
 * Labels run from the rim towards the hub. The font shrinks so the label fits between
 * the hub and the rim (about 60 units, clear of the pointer); past 6px it is cut short instead.
 */
export function fitLabel(label: string, count: number, room = 60): { text: string; fontSize: number } {
  const base = count > 8 ? 8 : count > 5 ? 9.5 : 11;
  const perChar = 0.6; // average glyph width as a share of font size
  let text = String(label || '').trim();
  let fontSize = Math.min(base, room / (perChar * Math.max(1, text.length)));
  if (fontSize < 6) {
    fontSize = 6;
    const max = Math.floor(room / (perChar * 6));
    text = `${text.slice(0, max - 1)}…`;
  }
  return { text, fontSize: Math.round(fontSize * 10) / 10 };
}

let wheelSeq = 0;

/** Wheel block: an SVG wheel with a pointer. Shows nothing when the form has no slices. */
export function renderWheelBlock(block: Block): HTMLElement {
  const cfg: WheelBlockConfig = ((block.config as any).wheel || {}) as WheelBlockConfig;
  const labels = Array.isArray(cfg.slices) ? cfg.slices : [];
  const container = document.createElement('div');
  container.className = 'tappd-block-wheel';
  if (!labels.length) return container;
  ensureGameStyles();

  const geo = wheelGeometry(cfg);
  const rimColor = cfg.borderColor || '#FFFFFF';
  const pointerColor = cfg.pointerColor || '#111827';
  const size = Math.max(160, Math.min(480, Number(cfg.size) || 280));
  container.style.textAlign = cfg.alignment || 'center';
  container.style.padding = `${Number(cfg.padding ?? 8)}px`;
  container.dataset.spinMs = String(wheelSpinMs(cfg));
  if (cfg.confetti) container.dataset.confetti = '1';
  if (Array.isArray(cfg.confettiColors)) container.dataset.confettiColors = JSON.stringify(cfg.confettiColors);
  if (!geo.legacy) container.dataset.highlight = '1';

  const frame = document.createElement('div');
  frame.style.position = 'relative';
  frame.style.display = 'inline-block';
  frame.style.width = `${size}px`;
  frame.style.maxWidth = '100%';
  frame.style.aspectRatio = '1 / 1';
  const filter = shadowFilter(cfg.shadow);
  if (filter) frame.style.filter = filter;
  container.appendChild(frame);

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 200 200');
  svg.setAttribute('width', '100%');
  svg.setAttribute('height', '100%');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', `Prize wheel: ${labels.join(', ')}`);
  svg.style.overflow = 'visible';
  frame.appendChild(svg);

  const uid = `tappd-wheel-${++wheelSeq}`;
  const defs = document.createElementNS(SVG_NS, 'defs');
  svg.appendChild(defs);

  const spinner = document.createElementNS(SVG_NS, 'g');
  spinner.setAttribute('class', 'tappd-wheel-spinner');
  (spinner as any).style.transformOrigin = '100px 100px';
  (spinner as any).style.transformBox = 'view-box';
  svg.appendChild(spinner);

  const shapes = wheelSlices(labels, cfg, geo.sliceR);
  for (const s of shapes) {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', s.path);
    path.setAttribute('fill', s.fill);
    path.setAttribute('stroke', rimColor);
    path.setAttribute('stroke-width', geo.legacy ? '1' : '0.75');
    path.setAttribute('class', 'tappd-wheel-slice');
    spinner.appendChild(path);
  }
  for (const s of shapes) {
    // Labels run from the hub outwards along the middle of the slice.
    const text = document.createElementNS(SVG_NS, 'text');
    const fitted = fitLabel(s.label, labels.length, geo.labelRoom);
    text.setAttribute('x', String(geo.labelX));
    text.setAttribute('y', '100');
    text.setAttribute('text-anchor', 'end');
    text.setAttribute('dominant-baseline', 'central');
    text.setAttribute('font-size', String(fitted.fontSize));
    text.setAttribute('font-weight', geo.legacy ? '600' : '700');
    text.setAttribute('font-family', 'inherit');
    text.setAttribute('fill', s.textColor);
    text.setAttribute('transform', `rotate(${(s.centerAngle - 90).toFixed(3)} 100 100)`);
    text.textContent = fitted.text;
    spinner.appendChild(text);
  }

  if (!geo.legacy) {
    // Soft depth: lighter centre, darker edge.
    const grad = document.createElementNS(SVG_NS, 'radialGradient');
    grad.setAttribute('id', `${uid}-depth`);
    grad.innerHTML = '<stop offset="0.55" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.16"/>';
    defs.appendChild(grad);
    const depth = document.createElementNS(SVG_NS, 'circle');
    depth.setAttribute('cx', '100');
    depth.setAttribute('cy', '100');
    depth.setAttribute('r', String(geo.sliceR));
    depth.setAttribute('fill', `url(#${uid}-depth)`);
    depth.setAttribute('pointer-events', 'none');
    svg.appendChild(depth);
  }

  const rim = document.createElementNS(SVG_NS, 'circle');
  rim.setAttribute('cx', '100');
  rim.setAttribute('cy', '100');
  rim.setAttribute('r', String(geo.rimR));
  rim.setAttribute('fill', 'none');
  rim.setAttribute('stroke', rimColor);
  rim.setAttribute('stroke-width', String(geo.rimStroke));
  svg.appendChild(rim);

  if (geo.lights) {
    const lightColor = cfg.lightColor || '#FDE68A';
    for (let i = 0; i < geo.lights; i++) {
      const [x, y] = polar(100, 100, geo.rimR, (360 / geo.lights) * i + 360 / geo.lights / 2);
      const bulb = document.createElementNS(SVG_NS, 'circle');
      bulb.setAttribute('cx', x.toFixed(2));
      bulb.setAttribute('cy', y.toFixed(2));
      bulb.setAttribute('r', String(Math.max(1.6, geo.rimStroke * 0.26)));
      bulb.setAttribute('fill', lightColor);
      bulb.setAttribute('class', `tappd-wheel-light ${i % 2 ? 'tappd-wheel-light-b' : 'tappd-wheel-light-a'}`);
      svg.appendChild(bulb);
    }
  }

  const hubFill = cfg.hubColor || rimColor;
  const hub = document.createElementNS(SVG_NS, 'circle');
  hub.setAttribute('cx', '100');
  hub.setAttribute('cy', '100');
  hub.setAttribute('r', String(geo.hubR));
  hub.setAttribute('fill', hubFill);
  hub.setAttribute('stroke', pointerColor);
  hub.setAttribute('stroke-width', geo.hubR > 12 ? '2.5' : '2');
  svg.appendChild(hub);
  if (cfg.hubImage) {
    const clip = document.createElementNS(SVG_NS, 'clipPath');
    clip.setAttribute('id', `${uid}-hub`);
    clip.innerHTML = `<circle cx="100" cy="100" r="${geo.hubR - 2}"/>`;
    defs.appendChild(clip);
    const img = document.createElementNS(SVG_NS, 'image');
    img.setAttribute('href', String(cfg.hubImage));
    img.setAttribute('x', String(100 - geo.hubR + 2));
    img.setAttribute('y', String(100 - geo.hubR + 2));
    img.setAttribute('width', String((geo.hubR - 2) * 2));
    img.setAttribute('height', String((geo.hubR - 2) * 2));
    img.setAttribute('preserveAspectRatio', 'xMidYMid slice');
    img.setAttribute('clip-path', `url(#${uid}-hub)`);
    svg.appendChild(img);
  } else if (cfg.hubText && String(cfg.hubText).trim()) {
    const fitted = fitHubText(cfg.hubText, geo.hubR);
    const t = document.createElementNS(SVG_NS, 'text');
    t.setAttribute('x', '100');
    t.setAttribute('y', '100');
    t.setAttribute('text-anchor', 'middle');
    t.setAttribute('dominant-baseline', 'central');
    t.setAttribute('font-size', String(fitted.fontSize));
    t.setAttribute('font-weight', '800');
    t.setAttribute('font-family', 'inherit');
    t.setAttribute('letter-spacing', '0.04em');
    t.setAttribute('fill', cfg.hubTextColor || pointerColor);
    t.textContent = fitted.text;
    svg.appendChild(t);
  }

  const pointer = document.createElementNS(SVG_NS, 'path');
  pointer.setAttribute('d', geo.legacy ? 'M 100 18 L 90 0 L 110 0 Z' : `M 100 ${geo.pointerTip} L 88.5 1.5 Q 100 -3 111.5 1.5 Z`);
  pointer.setAttribute('fill', pointerColor);
  pointer.setAttribute('stroke', '#FFFFFF');
  pointer.setAttribute('stroke-width', '1.5');
  pointer.setAttribute('stroke-linejoin', 'round');
  pointer.setAttribute('class', 'tappd-wheel-pointer');
  svg.appendChild(pointer);

  const live = document.createElement('span');
  live.className = 'tappd-wheel-status';
  live.setAttribute('aria-live', 'polite');
  live.style.cssText = 'position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;';
  container.appendChild(live);

  return container;
}

function prefersReducedMotion(): boolean {
  try {
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
  } catch {
    return false;
  }
}

function parseColors(raw: string | undefined): unknown {
  if (!raw) return undefined;
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

/**
 * Spins the first wheel inside `root` to `index` and resolves when it stops. Resolves at
 * once when there is no wheel, so callers can always await it. `win` fires the wheel's
 * confetti (when the block has it on) after the stop.
 */
export function spinWheel(
  root: ParentNode | null | undefined,
  index: number,
  rand: () => number = Math.random,
  opts: { win?: boolean } = {}
): Promise<void> {
  const wheel = root?.querySelector?.('.tappd-block-wheel') as HTMLElement | null;
  const spinner = wheel?.querySelector('.tappd-wheel-spinner') as SVGGElement | null;
  const count = wheel?.querySelectorAll('.tappd-wheel-spinner path').length || 0;
  if (!wheel || !spinner || !count || index < 0 || index >= count) return Promise.resolve();

  const reduced = prefersReducedMotion();
  const ms = reduced ? REDUCED_SPIN_MS : Number(wheel.dataset.spinMs) || SPIN_MS;
  const turns = reduced ? 1 : Math.max(3, Math.round(ms / 750));
  const deg = targetRotation(index, count, turns, rand() * 2 - 1);
  const style = (spinner as any).style as CSSStyleDeclaration;
  style.transition = `transform ${ms}ms cubic-bezier(0.15, 0.85, 0.2, 1)`;
  wheel.classList.add('tappd-wheel-spinning');
  // Next frame, so the transition runs from the resting position.
  return new Promise((resolve) => {
    const done = () => {
      wheel.classList.remove('tappd-wheel-spinning');
      const label = wheel.querySelectorAll('.tappd-wheel-spinner text')[index]?.textContent || '';
      const status = wheel.querySelector('.tappd-wheel-status');
      if (status && label) status.textContent = `You won ${label}`;
      if (wheel.dataset.highlight) markWinningSlice(wheel, index);
      if (opts.win && wheel.dataset.confetti) {
        burstConfetti(wheel.querySelector('svg') || wheel, parseColors(wheel.dataset.confettiColors));
      }
      resolve();
    };
    requestAnimationFrame(() => {
      style.transform = `rotate(${deg}deg)`;
      setTimeout(done, ms + 150);
    });
  });
}

/** v2: dims the other slices so the prize stands out once the wheel stops. */
export function markWinningSlice(wheel: HTMLElement, index: number): void {
  wheel.querySelectorAll('.tappd-wheel-spinner path').forEach((p, i) => {
    if (i !== index) (p as SVGElement).style.opacity = '0.55';
  });
  wheel.querySelectorAll('.tappd-wheel-spinner text').forEach((t, i) => {
    if (i !== index) (t as SVGElement).style.opacity = '0.55';
  });
  wheel.classList.add('tappd-wheel-won');
}

/** Copies slice labels into every wheel block of a form config (top level and inside rows). */
export function fillWheelSlices(config: any, labels: string[]): any {
  const walk = (v: any): any => {
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === 'object') {
      const out: any = {};
      for (const k of Object.keys(v)) out[k] = walk(v[k]);
      if (out.type === 'wheel' && out.config) out.config = { ...out.config, wheel: { ...(out.config.wheel || {}), slices: labels } };
      return out;
    }
    return v;
  };
  return walk(config);
}
