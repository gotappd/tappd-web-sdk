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
var __rest = (this && this.__rest) || function (s, e) {
    var t = {};
    for (var p in s) if (Object.prototype.hasOwnProperty.call(s, p) && e.indexOf(p) < 0)
        t[p] = s[p];
    if (s != null && typeof Object.getOwnPropertySymbols === "function")
        for (var i = 0, p = Object.getOwnPropertySymbols(s); i < p.length; i++) {
            if (e.indexOf(p[i]) < 0 && Object.prototype.propertyIsEnumerable.call(s, p[i]))
                t[p[i]] = s[p[i]];
        }
    return t;
};
/** Messages triggered by an event that one session may show, one per event name. */
export const MAX_EVENT_MESSAGES = 2;
/** An event-started journey message counts as a reaction to the event for this long. */
export const EVENT_FRESH_MS = 60 * 60 * 1000;
const MAX_HELD = 100;
export function emptyPacingState(mode = 'sequential') {
    return { mode, lastAt: 0, scheduledShown: false, events: [], held: {} };
}
export function normalizePacingMode(raw) {
    return raw === 'one_per_session' ? 'one_per_session' : 'sequential';
}
/** Reads saved state; anything unusable becomes an empty state. */
export function parsePacingState(raw) {
    try {
        const s = JSON.parse(raw || 'null');
        if (!s || typeof s !== 'object')
            return emptyPacingState();
        const held = {};
        for (const [id, h] of Object.entries((s.held || {}))) {
            if (h && typeof h.event === 'string' && Number.isFinite(h.at))
                held[id] = { event: h.event, at: h.at };
        }
        return {
            mode: normalizePacingMode(s.mode),
            lastAt: Number.isFinite(s.lastAt) ? s.lastAt : 0,
            scheduledShown: s.scheduledShown === true,
            events: Array.isArray(s.events) ? s.events.filter((e) => typeof e === 'string') : [],
            held,
        };
    }
    catch (_a) {
        return emptyPacingState();
    }
}
/** Records activity. After `gapMs` without any, a new session starts with nothing shown. */
export function touchPacing(state, now, gapMs) {
    // A last activity in the future means the device clock was moved back: start over.
    const expired = now - state.lastAt > gapMs || state.lastAt > now + gapMs;
    return expired ? Object.assign(Object.assign({}, state), { lastAt: now, scheduledShown: false, events: [] }) : Object.assign(Object.assign({}, state), { lastAt: now });
}
/** The event a message reacts to, or null when it is a scheduled message. */
export function pacingEventOf(message, now) {
    var _a;
    const trigger = (message === null || message === void 0 ? void 0 : message.triggerConfig) || ((_a = message === null || message === void 0 ? void 0 : message.config) === null || _a === void 0 ? void 0 : _a.triggerConfig);
    if ((trigger === null || trigger === void 0 ? void 0 : trigger.type) === 'event')
        return trigger.eventName || null;
    if (!(message === null || message === void 0 ? void 0 : message.pacingEvent))
        return null;
    // Cached on the device for a while: no longer a reaction, so it takes the scheduled turn.
    const createdAt = new Date(message.createdAt).getTime();
    return Number.isFinite(createdAt) && now - createdAt <= EVENT_FRESH_MS ? String(message.pacingEvent) : null;
}
function isCritical(message) {
    return String((message === null || message === void 0 ? void 0 : message.displayPriority) || '').toLowerCase().trim() === 'critical';
}
function hold(state, id, event, at) {
    const _a = state.held, _b = id, _previous = _a[_b], rest = __rest(_a, [typeof _b === "symbol" ? _b : _b + ""]);
    const entries = Object.entries(Object.assign(Object.assign({}, rest), { [id]: { event, at } }));
    return Object.assign(Object.assign({}, state), { held: Object.fromEntries(entries.slice(-MAX_HELD)) });
}
/**
 * Picks the message to show from `sorted` (eligible messages, highest priority first), or null.
 * Returns the state too: event messages that lose their turn are held until the event repeats.
 */
export function pickPacedMessage(sorted, state, now, lastEventAt) {
    var _a;
    if (state.mode !== 'one_per_session')
        return { message: sorted[0] || null, state };
    let next = state;
    for (const message of sorted) {
        const id = String(message._id);
        if (isCritical(message))
            return { message, state: next };
        const held = next.held[id];
        if (held && !(((_a = lastEventAt(held.event)) !== null && _a !== void 0 ? _a : 0) > held.at))
            continue;
        const event = held ? held.event : pacingEventOf(message, now);
        if (event) {
            if (next.events.includes(event) || next.events.length >= MAX_EVENT_MESSAGES) {
                next = hold(next, id, event, now);
                continue;
            }
            return { message, state: next };
        }
        if (!next.scheduledShown)
            return { message, state: next };
    }
    return { message: null, state: next };
}
/**
 * Records that `message` was shown, and holds the other waiting messages for the same event.
 * `waiting` is every message the device knows about.
 */
export function recordPacedMessage(state, message, now, waiting) {
    var _a;
    const id = String(message === null || message === void 0 ? void 0 : message._id);
    const event = ((_a = state.held[id]) === null || _a === void 0 ? void 0 : _a.event) || pacingEventOf(message, now);
    const _b = state.held, _c = id, _shown = _b[_c], held = __rest(_b, [typeof _c === "symbol" ? _c : _c + ""]);
    let next = Object.assign(Object.assign({}, state), { held });
    if (!event)
        return Object.assign(Object.assign({}, next), { scheduledShown: true });
    if (!next.events.includes(event))
        next = Object.assign(Object.assign({}, next), { events: [...next.events, event] });
    if (state.mode !== 'one_per_session')
        return next;
    for (const other of waiting) {
        if (!(other === null || other === void 0 ? void 0 : other._id) || String(other._id) === id || other.isTest === true || isCritical(other))
            continue;
        if (pacingEventOf(other, now) === event)
            next = hold(next, String(other._id), event, now);
    }
    return next;
}
//# sourceMappingURL=iamPacing.js.map