import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '../..');

const server = await createServer({
  root,
  server: { middlewareMode: true },
  appType: 'custom',
});

let passed = 0;
async function test(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`PASS: ${name}`);
  } catch (err) {
    console.error(`FAIL: ${name}`);
    console.error(err);
    process.exitCode = 1;
  }
}

try {
  const transport = await server.ssrLoadModule('/src/utils/transportUtils.js');
  const { default: MarkdownResponse } = await server.ssrLoadModule('/src/components/MarkdownResponse.jsx');
  const { isValidStructuredPlan, structuredPlanToMarkdown } = await server.ssrLoadModule('/src/components/StructuredTravelCard.jsx');
  const { default: AirportAutocomplete } = await server.ssrLoadModule('/src/components/AirportAutocomplete.jsx');
  const { default: StationAutocomplete } = await server.ssrLoadModule('/src/components/StationAutocomplete.jsx');
  const { default: LiveWeatherCard } = await server.ssrLoadModule('/src/components/LiveWeatherCard.jsx');
  const firebaseMod = await server.ssrLoadModule('/src/services/firebase.js');
  const { AnalyticsPreferenceToggle, NotificationPermissionControl } = await server.ssrLoadModule(
    '/src/components/PrivacyAndNotificationBar.jsx'
  );

  await test('Flight filtering and sorting (cheapest, fastest, stops, airline)', () => {
    const offers = [
      {
        id: '1',
        airline: 'IndiGo',
        stops: 0,
        cabin_class: 'economy',
        duration_minutes: 130,
        amount_inr: 6200,
        legs: [{ departing_at: '2027-01-15T07:00:00' }],
      },
      {
        id: '2',
        airline: 'Air India',
        stops: 1,
        cabin_class: 'business',
        duration_minutes: 240,
        amount_inr: 18500,
        legs: [{ departing_at: '2027-01-15T14:00:00' }],
      },
      {
        id: '3',
        airline: 'Akasa Air',
        stops: 0,
        cabin_class: 'economy',
        duration_minutes: 120,
        amount_inr: 5400,
        legs: [{ departing_at: '2027-01-15T19:30:00' }],
      },
    ];

    const cheapest = transport.filterAndSortFlights(offers, { sortBy: 'cheapest' });
    assert.deepEqual(cheapest.map((o) => o.id), ['3', '1', '2']);

    const fastest = transport.filterAndSortFlights(offers, { sortBy: 'fastest' });
    assert.deepEqual(fastest.map((o) => o.id), ['3', '1', '2']);

    const earliest = transport.filterAndSortFlights(offers, { sortBy: 'earliest' });
    assert.deepEqual(earliest.map((o) => o.id), ['1', '2', '3']);

    const latest = transport.filterAndSortFlights(offers, { sortBy: 'latest' });
    assert.deepEqual(latest.map((o) => o.id), ['3', '2', '1']);

    const nonstopIndigo = transport.filterAndSortFlights(offers, {
      airlineQuery: 'indigo',
      airlines: ['IndiGo'],
      stops: 'nonstop',
      maxPriceInr: 7000,
    });
    assert.equal(nonstopIndigo.length, 1);
    assert.equal(nonstopIndigo[0].id, '1');

    const arrivalFiltered = transport.filterAndSortFlights(
      [
        {
          id: 'arr_eve',
          airline: 'SpiceJet',
          stops: 0,
          amount_inr: 4900,
          legs: [{ departing_at: '2027-01-15T15:00:00', arriving_at: '2027-01-15T18:10:00' }],
        },
        {
          id: 'arr_morn',
          airline: 'IndiGo',
          stops: 0,
          amount_inr: 5200,
          legs: [{ departing_at: '2027-01-15T06:00:00', arriving_at: '2027-01-15T09:00:00' }],
        },
      ],
      { arrivalWindow: 'morning' }
    );
    assert.deepEqual(arrivalFiltered.map((x) => x.id), ['arr_morn']);
  });

  await test('Hotel filtering and sorting (price, rating, type, amenities)', () => {
    const hotels = [
      {
        id: 'h1',
        name: 'Tea Valley Resort',
        accommodation_type: 'Resort',
        nightly_inr: 4500,
        rating: 4.6,
        reviews: 820,
        amenities: ['Free Wi-Fi', 'Breakfast included'],
      },
      {
        id: 'h2',
        name: 'Munnar Cozy Homestay',
        accommodation_type: 'Vacation rental',
        nightly_inr: 2200,
        rating: 4.1,
        reviews: 120,
        amenities: ['Free Wi-Fi', 'Parking'],
      },
    ];
    const resorts = transport.filterAndSortHotels(hotels, {
      accommodationType: 'Resort',
      minRating: 4.5,
      amenities: ['Breakfast'],
    });
    assert.deepEqual(resorts.map((h) => h.id), ['h1']);

    const byCheapest = transport.filterAndSortHotels(hotels, { sortBy: 'cheapest' });
    assert.deepEqual(byCheapest.map((h) => h.id), ['h2', 'h1']);

    const byMostReviewed = transport.filterAndSortHotels(hotels, { sortBy: 'most_reviewed' });
    assert.deepEqual(byMostReviewed.map((h) => h.id), ['h1', 'h2']);
  });

  await test('Train filtering and sorting (Vande Bharat, Rajdhani, RailCore train_type, cheapest, fastest, arrival)', () => {
    assert.equal(transport.getTrainCategoryLabel({ train_type: 'VB', train_name: 'VANDE BHARAT EXP' }), 'Vande Bharat');
    assert.equal(transport.getTrainCategoryLabel({ train_type: 'SF', train_name: 'NAVJEEVAN SF EXP' }), 'Express');
    assert.equal(transport.getTrainCategoryLabel({ train_type: 'RAJDHANI', train_name: 'MUMBAI RAJDHANI' }), 'Rajdhani');

    const trains = [
      {
        train_number: '20901',
        train_name: 'Mumbai Central - Gandhinagar Vande Bharat',
        train_type: 'VB',
        departure_time: '06:00',
        arrival_time: '12:20',
        duration_minutes: 380,
        classes: ['CC', 'EC'],
        fares_by_class: { CC: 1400, EC: 2600 },
      },
      {
        train_number: '12951',
        train_name: 'Mumbai Rajdhani Express',
        train_type: 'RAJDHANI',
        departure_time: '17:00',
        arrival_time: '08:30',
        duration_minutes: 930,
        classes: ['1A', '2A', '3A'],
        fares_by_class: { '3A': 2900, '2A': 4100 },
      },
      {
        train_number: '12656',
        train_name: 'NAVJEEVAN SF EXP',
        train_type: 'SF',
        departure_time: '10:25',
        arrival_time: '18:00',
        duration_minutes: 455,
        classes: ['SL', '3A'],
        fares_by_class: {},
      },
    ];

    const vande = transport.filterAndSortTrains(trains, { category: 'Vande Bharat' });
    assert.equal(vande.length, 1);
    assert.equal(vande[0].train_number, '20901');

    const sfExpr = transport.filterAndSortTrains(trains, { category: 'Express' });
    assert.equal(sfExpr.length, 1);
    assert.equal(sfExpr[0].train_number, '12656');

    const byCheapest = transport.filterAndSortTrains(trains, { sortBy: 'cheapest' });
    assert.deepEqual(byCheapest.map((t) => t.train_number), ['20901', '12951', '12656']);

    const byArrival = transport.filterAndSortTrains(trains, { sortBy: 'arrival' });
    assert.equal(byArrival[0].train_number, '12951');
  });

  await test('Booking redirect URLs use verified official domains', () => {
    assert.ok(transport.buildIrctcBookingUrl().startsWith('https://www.irctc.co.in/'));
    assert.ok(transport.buildNtesEnquiryUrl().startsWith('https://enquiry.indianrail.gov.in/'));
    assert.ok(transport.buildFlightBookingFallbackUrl('DEL', 'BOM', '2027-01-15').includes('DEL'));
  });

  await test('MarkdownResponse renders GFM cleanly and blocks XSS raw HTML', () => {
    const md = [
      '### Title',
      '**Bold** [link](https://example.com) [bad](javascript:alert(1))',
      '',
      '- One',
      '',
      '1. First',
      '',
      '| A | B |',
      '| --- | --- |',
      '| 1 | x<br>y |',
      '',
      '---',
      '',
      '<script>alert(1)</script>',
    ].join('\n');
    const html = renderToStaticMarkup(React.createElement(MarkdownResponse, { content: md }));
    assert.ok(html.includes('<h3'));
    assert.ok(html.includes('<strong'));
    assert.ok(html.includes('<ul'));
    assert.ok(html.includes('<ol'));
    assert.ok(html.includes('<table'));
    assert.ok(html.includes('<hr'));
    assert.ok(html.includes('href="https://example.com"'));
    assert.ok(!html.includes('javascript:alert'));
    assert.ok(!html.includes('<script>'));
    assert.ok(html.includes('x · y'));
  });

  await test('StructuredTravelCard schema validation and Markdown conversion', () => {
    assert.equal(isValidStructuredPlan(null), false);
    assert.equal(isValidStructuredPlan({ destination: 'Goa' }), false);
    const valid = {
      destination: 'Jaipur, Rajasthan, India',
      budget: { currency: 'INR', total_estimated: 18000, categories: [{ name: 'Stay', amount: 10000, percentage: 55.6 }] },
      itinerary: [{ day: 1, title: 'Pink City Forts', activities: [{ period: 'Morning', title: 'Amer Fort', note: 'Arrive early' }] }],
    };
    assert.equal(isValidStructuredPlan(valid), true);
    assert.ok(structuredPlanToMarkdown(valid).includes('Amer Fort'));
  });

  await test('AirportAutocomplete & StationAutocomplete render selected labels cleanly without false empty errors', () => {
    const apHtml = renderToStaticMarkup(
      React.createElement(AirportAutocomplete, {
        id: 'ap-del',
        label: 'From',
        value: { iata: 'DEL', city: 'New Delhi', name: 'Indira Gandhi International Airport' },
        onSelect: () => {},
      })
    );
    assert.ok(apHtml.includes('value="New Delhi (DEL)"'));
    assert.ok(apHtml.includes('aria-label="Clear search"'));
    assert.ok(!apHtml.includes('No matching airport found'));

    const stHtml = renderToStaticMarkup(
      React.createElement(StationAutocomplete, {
        id: 'st-ndls',
        label: 'From Station',
        value: { code: 'NDLS', name: 'New Delhi Railway Station', city: 'New Delhi' },
        onSelect: () => {},
      })
    );
    assert.ok(stHtml.includes('New Delhi Railway Station (NDLS)'));
    assert.ok(stHtml.includes('aria-label="Clear search"'));
    assert.ok(!stHtml.includes('No matching station found'));
  });

  await test('LiveWeatherCard renders live metrics, feels-like, updated timestamp, and classified error states', () => {
    const liveHtml = renderToStaticMarkup(
      React.createElement(LiveWeatherCard, {
        cityLabel: 'Kerala Backwaters (Alleppey)',
        weather: {
          status: 'live',
          temp_c: 31,
          feels_like_c: 34,
          condition: 'Clouds',
          description: 'scattered clouds',
          humidity: 74,
          wind_kmh: 14,
          location_name: 'Alappuzha',
          cached: false,
          fetched_at: '2026-12-10T10:15:00Z',
        },
        onRetry: () => {},
      })
    );
    assert.ok(liveHtml.includes('31°C'));
    assert.ok(liveHtml.includes('Feels like 34°C'));
    assert.ok(liveHtml.includes('74% humidity'));
    assert.ok(liveHtml.includes('14 km/h wind'));
    assert.ok(liveHtml.includes('Alappuzha'));
    assert.ok(liveHtml.includes('Updated'));

    const quotaHtml = renderToStaticMarkup(
      React.createElement(LiveWeatherCard, {
        weather: {
          status: 'unavailable',
          error_type: 'quota_exceeded',
          error: 'API limit exceeded.',
        },
        onRetry: () => {},
      })
    );
    assert.ok(quotaHtml.includes('Weather API quota reached'));
    assert.ok(quotaHtml.includes('Retry'));

    const invalidHtml = renderToStaticMarkup(
      React.createElement(LiveWeatherCard, {
        weather: {
          status: 'unavailable',
          error_type: 'invalid_location',
          error: 'Could not resolve coordinates.',
        },
      })
    );
    assert.ok(invalidHtml.includes('Location not recognized'));
  });

  await test('Firebase config loads Vite env, enforces Analytics consent, and strips PII', async () => {
    const cfg = firebaseMod.getFirebaseConfig();
    assert.equal(cfg.projectId, 'tripdna-62593');
    assert.equal(cfg.measurementId, 'G-WPPVGP805V');
    assert.equal(firebaseMod.isFirebaseConfigured(cfg), true);

    const clean = firebaseMod.sanitizeEventParams({
      email: 'secret@example.com',
      user_id: 42,
      token: 'jwt_123',
      origin_iata: 'MAA',
      destination_iata: 'DEL',
    });
    assert.equal('email' in clean, false);
    assert.equal('user_id' in clean, false);
    assert.equal('token' in clean, false);
    assert.equal(clean.origin_iata, 'MAA');

    const memStore = new Map();
    const storage = {
      getItem: (k) => (memStore.has(k) ? memStore.get(k) : null),
      setItem: (k, v) => memStore.set(k, v),
    };
    const loggedEvents = [];
    const consentCalls = [];
    const deps = {
      forceBrowser: true,
      forceFresh: true,
      storage,
      config: cfg,
      getApps: () => [],
      initializeApp: (c) => ({ name: '[DEFAULT]', options: c }),
      isAnalyticsSupported: async () => true,
      getAnalytics: (app) => ({ app }),
      setConsent: (c) => consentCalls.push(c),
      logEvent: (_a, name, params) => loggedEvents.push({ name, params }),
    };

    // Denied/unset by default: must NOT log
    assert.equal(await firebaseMod.trackPageView('/flights?token=abc', deps), false);
    assert.equal(loggedEvents.length, 0);

    // Grant consent: must log anonymized events
    await firebaseMod.setAnalyticsConsent('granted', deps);
    assert.equal(consentCalls.at(-1).analytics_storage, 'granted');
    assert.equal(await firebaseMod.trackPageView('/flights?secret=1', deps), true);
    await firebaseMod.trackDestinationSearch({ queryLength: 6, scope: 'india_first', resultCount: 4 }, deps);
    await firebaseMod.trackFlightSearch({ origin: 'maa', destination: 'del', tripType: 'one_way' }, deps);
    await firebaseMod.trackTrainSearch({ origin: 'ndls', destination: 'mmct', quota: 'GN' }, deps);
    await firebaseMod.trackHotelSearch({ destination: 'Munnar', nights: 3 }, deps);
    await firebaseMod.trackItineraryCreate({ destination: 'Jaipur', days: 4, mode: 'studio' }, deps);

    assert.deepEqual(
      loggedEvents.map((e) => e.name),
      ['page_view', 'destination_search', 'flight_search', 'train_search', 'hotel_search', 'itinerary_create']
    );
    assert.equal(loggedEvents[0].params.page_path, '/flights');

    // Revoking consent stops event logging immediately
    await firebaseMod.setAnalyticsConsent('denied', deps);
    assert.equal(await firebaseMod.trackFlightSearch({ origin: 'MAA', destination: 'BOM' }, deps), false);
    assert.equal(loggedEvents.length, 6);
  });

  await test('Firebase handles unsupported browsers, Performance fallback, and GitHub Pages SW + FCM flows', async () => {
    const cfg = firebaseMod.getFirebaseConfig();
    // Broken Performance API still resolves wrapped async operation without throwing
    const val = await firebaseMod.tracePerformance(
      'broken_trace',
      async () => 'ok_result',
      {
        forceBrowser: true,
        forceFresh: true,
        config: cfg,
        getApps: () => [],
        initializeApp: () => {
          throw new Error('Init blocked by CSP');
        },
      }
    );
    assert.equal(val, 'ok_result');

    // GitHub Pages subpath SW URL generation
    const ghSw = firebaseMod.getServiceWorkerRegistrationConfig('/TripDNA/', cfg);
    assert.ok(ghSw.swPath.startsWith('/TripDNA/firebase-messaging-sw.js?'));
    assert.equal(ghSw.scope, '/TripDNA/');

    // Unsupported browser fails cleanly
    const unsup = await firebaseMod.requestPushPermissionAndPrepareToken({ window: {} });
    assert.equal(unsup.status, 'unsupported');

    // Granted without VAPID key returns honest vapid_pending
    const regCalls = [];
    const mockWin = {
      PushManager: function () {},
      Notification: { permission: 'granted', requestPermission: async () => 'granted' },
      navigator: {
        serviceWorker: {
          register: async (swPath, opts) => {
            regCalls.push({ swPath, opts });
            return { scope: opts.scope };
          },
        },
      },
    };
    const pendingRes = await firebaseMod.requestPushPermissionAndPrepareToken({
      window: mockWin,
      baseUrl: '/TripDNA/',
      config: cfg,
      vapidKey: '',
      isMessagingSupported: async () => true,
    });
    assert.equal(pendingRes.status, 'vapid_pending');
    assert.equal(pendingRes.swRegistered, true);
    assert.equal(pendingRes.token, null);
    assert.equal(regCalls[0].opts.scope, '/TripDNA/');

    // Granted WITH configured VAPID key mints token, stores in localStorage, and unsubscribe cleans both
    const tokenMem = new Map();
    const tokenStorage = {
      getItem: (k) => (tokenMem.has(k) ? tokenMem.get(k) : null),
      setItem: (k, v) => tokenMem.set(k, v),
      removeItem: (k) => tokenMem.delete(k),
    };
    const readyRes = await firebaseMod.requestPushPermissionAndPrepareToken({
      window: mockWin,
      forceBrowser: true,
      forceFresh: true,
      storage: tokenStorage,
      baseUrl: '/TripDNA/',
      config: cfg,
      isMessagingSupported: async () => true,
      getApps: () => [{ name: '[DEFAULT]' }],
      getApp: () => ({ name: '[DEFAULT]' }),
      getMessaging: (a) => ({ app: a }),
      getToken: async (_m, opts) => {
        assert.ok(opts.vapidKey.startsWith('BOo152LH'));
        return 'mock_fcm_token_abc';
      },
    });
    assert.equal(readyRes.status, 'ready');
    assert.equal(readyRes.token, 'mock_fcm_token_abc');
    assert.equal(firebaseMod.getSavedPushToken(tokenStorage), 'mock_fcm_token_abc');

    let serverUnsubToken = null;
    const unsubRes = await firebaseMod.unsubscribePushNotifications({
      forceBrowser: true,
      forceFresh: true,
      storage: tokenStorage,
      config: cfg,
      isMessagingSupported: async () => true,
      getApps: () => [{ name: '[DEFAULT]' }],
      getApp: () => ({ name: '[DEFAULT]' }),
      getMessaging: (a) => ({ app: a }),
      deleteToken: async () => true,
      onServerUnsubscribe: async (tok) => {
        serverUnsubToken = tok;
      },
    });
    assert.equal(unsubRes.status, 'unsubscribed');
    assert.equal(unsubRes.deletedLocal, true);
    assert.equal(serverUnsubToken, 'mock_fcm_token_abc');
    assert.equal(firebaseMod.getSavedPushToken(tokenStorage), '');

    // SSR rendering of consent & notification UI controls succeeds cleanly
    const toggleHtml = renderToStaticMarkup(React.createElement(AnalyticsPreferenceToggle));
    const pushHtml = renderToStaticMarkup(React.createElement(NotificationPermissionControl));
    assert.ok(toggleHtml.includes('Anonymous Travel Analytics'));
    assert.ok(pushHtml.includes('FCM HTTP v1'));
  });

  console.log(`\nFrontend tests completed: ${passed} passed.`);
} finally {
  await server.close();
}
