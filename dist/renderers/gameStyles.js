/**
 * Keyframes and classes for the game blocks (wheel lights, scratch hints, gift box idle
 * animations, reveal badge). Injected once per document, so signup forms and in-app
 * messages both get them.
 */
const STYLE_ID = 'tappd-game-styles';
const CSS = `
.tappd-wheel-light{transition:opacity .2s}
.tappd-wheel-light-a{animation:tappd-bulb 1.6s steps(1,end) infinite}
.tappd-wheel-light-b{animation:tappd-bulb 1.6s steps(1,end) infinite .8s}
.tappd-wheel-spinning .tappd-wheel-light-a{animation-duration:.28s}
.tappd-wheel-spinning .tappd-wheel-light-b{animation-duration:.28s;animation-delay:.14s}
.tappd-wheel-won .tappd-wheel-light{animation-duration:.5s}
.tappd-wheel-won .tappd-wheel-light-b{animation-delay:.25s}
.tappd-block-wheel .tappd-wheel-slice,.tappd-block-wheel .tappd-wheel-spinner text{transition:opacity .35s ease}
@keyframes tappd-bulb{0%{opacity:1}50%{opacity:.25}}

.tappd-scratch-hint{position:absolute;inset:0;pointer-events:none;overflow:hidden;border-radius:inherit;transition:opacity .25s}
.tappd-scratch-hint.tappd-gone{opacity:0}
.tappd-scratch-shine::after{content:"";position:absolute;top:-20%;bottom:-20%;left:-60%;width:45%;background:linear-gradient(100deg,rgba(255,255,255,0) 0%,rgba(255,255,255,.55) 50%,rgba(255,255,255,0) 100%);transform:skewX(-18deg);animation:tappd-shine 2.8s ease-in-out infinite 0.6s}
@keyframes tappd-shine{0%{left:-60%}55%,100%{left:130%}}
.tappd-scratch-swipe span{position:absolute;width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:50%;background:rgba(255,255,255,.85);box-shadow:0 0 0 6px rgba(255,255,255,.3),0 4px 10px rgba(0,0,0,.25);animation:tappd-swipe 2.6s ease-in-out infinite .4s;left:22%;top:38%}
@keyframes tappd-swipe{0%{left:22%;top:38%;opacity:0;transform:scale(.6)}12%{opacity:1;transform:scale(1)}35%{left:72%;top:42%}55%{left:30%;top:62%}75%{left:76%;top:64%;opacity:1}90%,100%{left:76%;top:64%;opacity:0;transform:scale(.8)}}

.tappd-code-chip{display:inline-flex;align-items:center;gap:6px;margin-top:8px;padding:5px 10px;border:1.5px dashed currentColor;border-radius:8px;font:700 13px/1.2 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.06em;background:rgba(255,255,255,.14);color:inherit;cursor:pointer}
.tappd-code-chip:focus-visible{outline:2px solid var(--tappd-accent,#2563eb);outline-offset:2px}
.tappd-code-chip small{font:600 10px/1 system-ui,sans-serif;letter-spacing:.04em;opacity:.7;text-transform:uppercase}

.tappd-giftbox-idle-wiggle .tappd-giftbox:not(:disabled){animation:tappd-wiggle 2.8s ease-in-out infinite}
.tappd-giftbox-idle-float .tappd-giftbox:not(:disabled){animation:tappd-float 2.4s ease-in-out infinite}
.tappd-giftbox-idle-pulse .tappd-giftbox:not(:disabled){animation:tappd-pulse 2s ease-in-out infinite}
.tappd-giftbox:not(:disabled):hover{transform:translateY(-3px) scale(1.04);animation-play-state:paused}
.tappd-giftbox{transition:transform .2s ease}
@keyframes tappd-wiggle{0%,62%,100%{transform:rotate(0)}68%{transform:rotate(-7deg)}74%{transform:rotate(6deg)}80%{transform:rotate(-4deg)}86%{transform:rotate(2deg)}}
@keyframes tappd-float{0%,100%{transform:translateY(0)}50%{transform:translateY(-6px)}}
@keyframes tappd-pulse{0%,100%{transform:scale(1)}50%{transform:scale(1.06)}}
.tappd-giftbox-badge{display:inline-flex;flex-direction:column;align-items:center;gap:2px;padding:6px 12px;border-radius:999px;box-shadow:0 6px 16px rgba(0,0,0,.18);animation:tappd-pop .45s cubic-bezier(.2,.9,.3,1.35) both}
@keyframes tappd-pop{0%{transform:translateY(8px) scale(.6);opacity:0}100%{transform:none;opacity:1}}

@media (prefers-reduced-motion: reduce){
  .tappd-wheel-light,.tappd-scratch-shine::after,.tappd-scratch-swipe span,.tappd-giftbox,.tappd-giftbox-badge{animation:none!important}
  .tappd-scratch-swipe,.tappd-scratch-shine{display:none}
}
`;
export function ensureGameStyles() {
    if (typeof document === 'undefined' || document.getElementById(STYLE_ID))
        return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = CSS;
    (document.head || document.documentElement).appendChild(style);
}
//# sourceMappingURL=gameStyles.js.map