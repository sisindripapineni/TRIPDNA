/* eslint-disable no-undef */
/**
 * TripDNA Firebase Cloud Messaging Service Worker
 * Compatible with Vite dev server (/) and GitHub Pages subpath deployments (./ or /<repo>/).
 * Reads public Firebase web configuration passed via query params when registered.
 */
(function initTripDnaMessagingSw() {
  var messaging = null;

  function parseConfigFromSearch() {
    try {
      var params = new URLSearchParams(self.location.search || '');
      var apiKey = params.get('apiKey');
      var projectId = params.get('projectId');
      var messagingSenderId = params.get('messagingSenderId');
      var appId = params.get('appId');
      if (!apiKey || !projectId || !messagingSenderId || !appId) return null;
      return {
        apiKey: apiKey,
        authDomain: params.get('authDomain') || '',
        projectId: projectId,
        storageBucket: params.get('storageBucket') || '',
        messagingSenderId: messagingSenderId,
        appId: appId,
        measurementId: params.get('measurementId') || '',
      };
    } catch (_) {
      return null;
    }
  }

  function bootstrapFirebase(cfg) {
    if (!cfg || messaging) return;
    try {
      importScripts('https://www.gstatic.com/firebasejs/13.5.0/firebase-app-compat.js');
      importScripts('https://www.gstatic.com/firebasejs/13.5.0/firebase-messaging-compat.js');
      if (!firebase.apps.length) {
        firebase.initializeApp(cfg);
      }
      messaging = firebase.messaging();
      messaging.onBackgroundMessage(function (payload) {
        var n = (payload && payload.notification) || {};
        var data = (payload && payload.data) || {};
        var title = n.title || data.title || 'TripDNA Travel Briefing';
        var options = {
          body: n.body || data.body || 'Open TripDNA to review your travel updates.',
          data: {
            url: (data && data.url) || self.registration.scope || './',
          },
        };
        return self.registration.showNotification(title, options);
      });
    } catch (_) {
      // Fail safely if CDN or messaging APIs are unavailable
    }
  }

  var initialConfig = parseConfigFromSearch();
  if (initialConfig) {
    bootstrapFirebase(initialConfig);
  }

  self.addEventListener('message', function (event) {
    if (event && event.data && event.data.type === 'TRIPDNA_FIREBASE_CONFIG') {
      bootstrapFirebase(event.data.config);
    }
  });

  self.addEventListener('notificationclick', function (event) {
    event.notification.close();
    var targetUrl =
      (event.notification && event.notification.data && event.notification.data.url) ||
      self.registration.scope ||
      './';

    event.waitUntil(
      self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (clientsList) {
        for (var i = 0; i < clientsList.length; i += 1) {
          var client = clientsList[i];
          if (client.url === targetUrl && 'focus' in client) {
            return client.focus();
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
        return null;
      })
    );
  });
})();
