/*
 * Tappd web push service worker.
 *
 * Served from cdn.tappd.io/web-sdk/v1/tappd-sw.js and loaded with importScripts() by a
 * small entry script on the site's own origin (a service worker must be same-origin):
 *   - Shopify: /apps/tappd/sw.js (app proxy → sdk.tappd.io/api/v1/sdk/shopify-proxy/sw.js)
 *   - Other sites: host /sw.js containing
 *       importScripts('https://cdn.tappd.io/web-sdk/v1/tappd-sw.js');
 *
 * The browser SDK registers the entry script as <path>?appId=...&apiUrl=..., so the
 * worker reads both from its own URL to report notification clicks.
 *
 * Payload (from worker-journeys webPushService): { title, body, icon, image, badge, url,
 * tag, renotify, requireInteraction, silent, timestamp, data: { tappd_delivery_log_id, ... } }
 */
(function () {
  'use strict';

  var params = new URL(self.location.href).searchParams;
  var APP_ID = params.get('appId') || '';
  var API_URL = (params.get('apiUrl') || 'https://sdk.tappd.io/api/v1/sdk').replace(/\/$/, '');

  self.addEventListener('install', function () {
    self.skipWaiting();
  });

  self.addEventListener('activate', function (event) {
    event.waitUntil(self.clients.claim());
  });

  function parsePayload(event) {
    if (!event.data) return {};
    try {
      return event.data.json() || {};
    } catch (e) {
      return { body: event.data.text() };
    }
  }

  function reportInteraction(type, payload) {
    var data = payload.data || {};
    var deliveryLogId = data.tappd_delivery_log_id;
    if (!APP_ID || !deliveryLogId) return Promise.resolve();
    return fetch(API_URL + '/push/interactions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        appId: APP_ID,
        type: type,
        deliveryLogId: deliveryLogId,
        platform: 'web',
        metadata: { url: payload.url || data.url || null },
      }),
      keepalive: true,
    }).catch(function () {});
  }

  self.addEventListener('push', function (event) {
    var payload = parsePayload(event);
    var data = payload.data || {};

    // In-app message sync pings carry no visible content. Hand them to open tabs so the
    // SDK can fetch the new message; browsers still require a visible notification for
    // every push, so these should not be sent to web subscribers at all.
    if (data.tappd_iam_sync === '1' && !payload.title) {
      event.waitUntil(
        self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
          list.forEach(function (client) {
            client.postMessage({ type: 'tappd:iam_sync', data: data });
          });
        })
      );
      return;
    }

    var title = payload.title || 'Notification';
    var options = {
      body: payload.body || '',
      icon: payload.icon || undefined,
      image: payload.image || undefined,
      badge: payload.badge || undefined,
      tag: payload.tag || undefined,
      renotify: !!(payload.tag && payload.renotify),
      requireInteraction: !!payload.requireInteraction,
      silent: !!payload.silent,
      timestamp: payload.timestamp || Date.now(),
      data: {
        url: payload.url || data.url || null,
        payload: { url: payload.url || data.url || null, data: data },
      },
    };

    event.waitUntil(self.registration.showNotification(title, options));
  });

  self.addEventListener('notificationclick', function (event) {
    var notification = event.notification;
    var stored = notification.data || {};
    notification.close();

    var target = stored.url || '/';
    var targetUrl;
    try {
      targetUrl = new URL(target, self.location.origin).href;
    } catch (e) {
      targetUrl = self.location.origin + '/';
    }

    event.waitUntil(
      Promise.all([
        reportInteraction('clicked', stored.payload || {}),
        self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
          for (var i = 0; i < list.length; i++) {
            var client = list[i];
            if (client.url === targetUrl && 'focus' in client) return client.focus();
          }
          if (self.clients.openWindow) return self.clients.openWindow(targetUrl);
        }),
      ])
    );
  });

  // Browser rotated the subscription (expiry or key change): register the new one so
  // the customer keeps receiving push without revisiting the site.
  self.addEventListener('pushsubscriptionchange', function (event) {
    if (!APP_ID) return;
    var oldEndpoint = event.oldSubscription && event.oldSubscription.endpoint;
    event.waitUntil(
      fetch(API_URL + '/web-push/vapid-public-key', { headers: { 'X-App-Id': APP_ID } })
        .then(function (res) { return res.json(); })
        .then(function (body) {
          var key = (body.data && body.data.publicKey) || body.publicKey;
          return self.registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(key),
          });
        })
        .then(function (sub) {
          var json = sub.toJSON();
          return fetch(API_URL + '/web-push/resubscribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ appId: APP_ID, oldEndpoint: oldEndpoint, subscription: json }),
          });
        })
        .catch(function () {})
    );
  });

  function urlBase64ToUint8Array(base64String) {
    var padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    var base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    var raw = atob(base64);
    var out = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  }
})();
