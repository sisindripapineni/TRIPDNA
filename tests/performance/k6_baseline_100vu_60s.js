import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate, Trend } from 'k6/metrics';

/**
 * TripDNA Authorized Baseline Load Test — Isolated Test Backend ONLY.
 * 100 Virtual Users sustained for 60 seconds hitting ONLY internal catalog,
 * autocomplete, budget calculator, recommendation, and health endpoints.
 * NEVER targets external API providers (Gemini, SerpApi, RailCore, OpenWeather,
 * Google Places, Unsplash, or Firebase Cloud Messaging).
 */
export const options = {
  vus: 100,
  duration: '60s',
  thresholds: {
    http_req_failed: ['rate<0.02'],
    http_req_duration: ['p(95)<750'],
  },
};

const BASE_URL = __ENV.TRIPDNA_PERF_BASE_URL || 'http://127.0.0.1:5001';
const errorRate = new Rate('tripdna_errors');
const apiDuration = new Trend('tripdna_api_ms');

export default function () {
  const routes = [
    http.get(`${BASE_URL}/api/health`),
    http.get(`${BASE_URL}/api/destinations?page=1&limit=12&scope=india_first`),
    http.get(`${BASE_URL}/api/destinations/autocomplete?q=Bengaluru&include_places=0`),
    http.get(`${BASE_URL}/api/live/airports/search?q=Delhi&limit=8`),
    http.get(`${BASE_URL}/api/live/rail/stations?q=Mumbai&limit=8`),
    http.post(
      `${BASE_URL}/api/budget/calculate`,
      JSON.stringify({
        budget: 2500,
        num_people: 2,
        num_days: 4,
        transport_mode: 'Train',
        hotel_category: 'Standard',
        food_pref: 'Mid-Range Diners',
        destination: 'Munnar',
      }),
      { headers: { 'Content-Type': 'application/json' } }
    ),
  ];

  for (const res of routes) {
    const ok = check(res, {
      'status is 200': (r) => r.status === 200,
    });
    errorRate.add(!ok);
    apiDuration.add(res.timings.duration);
  }

  sleep(0.5);
}

export function handleSummary(data) {
  const reqs = data.metrics.http_reqs?.values || {};
  const dur = data.metrics.http_req_duration?.values || {};
  const failed = data.metrics.http_req_failed?.values || {};

  const summary = {
    scenario: '100 VUs for 60s (Isolated Test Backend — No External Providers)',
    base_url: BASE_URL,
    total_requests: reqs.count || 0,
    requests_per_second: Number((reqs.rate || 0).toFixed(2)),
    min_ms: Number((dur.min || 0).toFixed(2)),
    avg_ms: Number((dur.avg || 0).toFixed(2)),
    max_ms: Number((dur.max || 0).toFixed(2)),
    p95_ms: Number((dur['p(95)'] || 0).toFixed(2)),
    error_rate_pct: Number(((failed.rate || 0) * 100).toFixed(3)),
    executed_at: new Date().toISOString(),
  };

  return {
    'reports/k6-performance-summary.json': JSON.stringify(summary, null, 2),
    stdout: `\n=== TripDNA k6 Baseline Summary ===\n${JSON.stringify(summary, null, 2)}\n`,
  };
}

