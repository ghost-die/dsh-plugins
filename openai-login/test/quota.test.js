import assert from 'node:assert/strict';
import test from 'node:test';
import { createQuota, parseUsage } from '../quota.js';

const NOW = 1_800_000_000_000;
const access = 'mock-access-only';
const accountId = 'mock-account-only';
const payload = () => ({
  plan_type: 'plus',
  rate_limit: {
    primary_window: { used_percent: 42, limit_window_seconds: 18000, reset_at: NOW / 1000 + 3600, reset_after_seconds: 3600 },
    secondary_window: { used_percent: 84, limit_window_seconds: 604800, reset_at: NOW / 1000 + 86400, reset_after_seconds: 86400 },
  },
  email: 'must-not-be-projected@example.invalid',
  credits: { balance: '12.34' },
});

function harness(record = { kind: 'grant', payload: { type: 'oauth', access, accountId, expires: NOW + 600_000, refresh: 'mock-refresh' } }) {
  const listeners = new Map();
  let cleanup;
  const ctx = {
    get(name) {
      assert.equal(name, 'credentials');
      return { readRecord: async (key) => { assert.equal(key, 'llm-pi-ai/openai-codex'); return record; } };
    },
    on(name, listener) { listeners.set(name, listener); },
    effect(fn) { cleanup = fn(); },
  };
  const snapshot = createQuota(ctx, { provider: 'openai-codex', flowKey: 'llm-pi-ai/openai-codex' });
  return {
    snapshot,
    update: () => listeners.get('credentials/record-updated')('llm-pi-ai/openai-codex'),
    dispose: () => cleanup(),
  };
}

async function settled() {
  // Reading a Response body is asynchronous; drain both microtasks and I/O turns.
  for (let i = 0; i < 2; i++) await new Promise((resolve) => setImmediate(resolve));
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });
}

test('parses both windows, percentage remaining, reset timestamps and plan only', () => {
  const parsed = parseUsage(payload(), NOW);
  assert.equal(parsed.plan, 'plus');
  assert.deepEqual(parsed.windows, [
    { slot: 'primary', seconds: 18000, remaining: 58, resetAt: NOW + 3600_000 },
    { slot: 'secondary', seconds: 604800, remaining: 16, resetAt: NOW + 86400_000 },
  ]);
  assert.equal(parsed.error, null);
  const text = JSON.stringify(parsed);
  assert.doesNotMatch(text, /email|must-not|balance|mock-refresh|mock-access/);
});

test('supports a single weekly window, zero and full usage, and fallback reset delay', () => {
  assert.deepEqual(parseUsage({ plan_type: 'pro', rate_limit: { primary_window: { used_percent: 0, limit_window_seconds: 604800, reset_at: 0, reset_after_seconds: 12 } } }, NOW).windows, [
    { slot: 'primary', seconds: 604800, remaining: 100, resetAt: NOW + 12_000 },
  ]);
  assert.equal(parseUsage({ rate_limit: { primary_window: { used_percent: 100, reset_after_seconds: 12 } } }, NOW).windows[0].remaining, 0);
});

test('invalid windows and unknown plans are not zero or raw display values', () => {
  for (const used_percent of [-1, 101, '50', null, Number.NaN]) {
    const result = parseUsage({ plan_type: 'unknown', rate_limit: { primary_window: { used_percent } } }, NOW);
    assert.equal(result.error, 'missing');
    assert.deepEqual(result.windows, []);
    assert.equal(result.plan, null);
  }
  const result = parseUsage({ plan_type: '<script>', rate_limit: { primary_window: { used_percent: 5 } } }, NOW);
  assert.equal(result.plan, null);
  assert.equal(result.windows[0].resetAt, null);
  assert.equal(parseUsage({ plan_type: 'pro' }, NOW).updatedAt, null);
});

test('missing, API key and expired grants never send a usage request', async () => {
  const originalFetch = globalThis.fetch;
  const originalNow = Date.now;
  Date.now = () => NOW;
  let calls = 0;
  globalThis.fetch = async () => { calls++; throw new Error('must not fetch'); };
  try {
    for (const record of [
      undefined,
      { kind: 'api-key', key: 'mock-key' },
      { kind: 'grant', payload: { type: 'api_key', key: 'mock-key' } },
      { kind: 'grant', payload: { type: 'oauth', access, accountId, expires: NOW - 1 } },
      { kind: 'grant', payload: { type: 'oauth', access, expires: NOW + 60_000 } },
    ]) {
      let cleanup;
      const ctx = { get: () => ({ readRecord: async () => record }), on() {}, effect(fn) { cleanup = fn(); } };
      const snapshot = createQuota(ctx, { provider: 'openai-codex', flowKey: 'llm-pi-ai/openai-codex' });
      assert.equal(snapshot(false).refreshing, true);
      await settled();
      assert.equal(snapshot(false).error, 'auth');
      cleanup();
    }
    assert.equal(calls, 0);
  } finally { globalThis.fetch = originalFetch; Date.now = originalNow; }
});

test('calls the official endpoint with bearer and account ID, and never follows redirects', async () => {
  const originalFetch = globalThis.fetch;
  const originalNow = Date.now;
  let options;
  Date.now = () => NOW;
  globalThis.fetch = async (url, init) => { options = { url, init }; return jsonResponse(payload()); };
  try {
    const { snapshot, dispose, update } = harness();
    const first = snapshot(false);
    assert.deepEqual(first, { refreshing: true });
    await settled();
    const ready = snapshot(false);
    assert.equal(ready.refreshing, false);
    assert.equal(ready.plan, 'plus');
    assert.equal(ready.windows[0].remaining, 58);
    assert.equal(options.url, 'https://chatgpt.com/backend-api/wham/usage');
    assert.equal(options.init.headers.Authorization, `Bearer ${access}`);
    assert.equal(options.init.headers['ChatGPT-Account-Id'], accountId);
    assert.equal(options.init.redirect, 'error');
    assert.equal(options.init.method, undefined);
    // The Host must not expose the actual credential value, even in a field outside its projection.
    assert.doesNotMatch(JSON.stringify(ready), /mock-access-only|mock-account-only|mock-refresh/);
    update(); dispose();
  } finally { globalThis.fetch = originalFetch; Date.now = originalNow; }
});

test('deduplicates automatic refresh, respects manual refresh, and reports HTTP failures', async () => {
  const originalFetch = globalThis.fetch;
  const originalNow = Date.now;
  let now = NOW;
  let calls = 0;
  let cancelled = false;
  let response = () => jsonResponse(payload());
  Date.now = () => now;
  globalThis.fetch = async () => { calls++; return response(); };
  try {
    const { snapshot, dispose } = harness();
    snapshot(false);
    snapshot(false);
    await settled();
    assert.equal(calls, 1);
    snapshot(false);
    assert.equal(calls, 1);
    snapshot(true);
    await settled();
    assert.equal(calls, 2);
    for (const [status, code] of [[401, 'auth'], [429, 'limited'], [503, 'unavailable']]) {
      response = () => jsonResponse({ secret: 'upstream body must stay hidden' }, status);
      snapshot(true);
      await settled();
      const result = snapshot(false);
      assert.equal(result.error, code);
      // A failed refresh keeps the last successful reading and its original timestamp.
      assert.equal(result.windows.length, 2);
      assert.equal(result.updatedAt, NOW);
      assert.doesNotMatch(JSON.stringify(result), /secret|upstream body/);
    }
    response = () => new Response('not json');
    snapshot(true);
    await settled();
    assert.equal(snapshot(false).error, 'unavailable');
    response = () => new Response(new ReadableStream({
      start(controller) { controller.enqueue(new TextEncoder().encode('x'.repeat(256 * 1024 + 1))); },
      cancel() { cancelled = true; },
    }));
    snapshot(true);
    await settled();
    assert.equal(snapshot(false).error, 'unavailable');
    assert.equal(cancelled, true);
    // A reply with no valid windows keeps the last valid reading, not its timestamp as a success.
    response = () => jsonResponse({ plan_type: 'pro' });
    snapshot(true);
    await settled();
    assert.equal(snapshot(false).error, 'missing');
    assert.equal(snapshot(false).plan, 'plus');
    assert.equal(snapshot(false).updatedAt, NOW);
    now += 60_000;
    response = () => jsonResponse(payload());
    snapshot(false);
    await settled();
    assert.equal(calls, 9);
    dispose();
  } finally { globalThis.fetch = originalFetch; Date.now = originalNow; }
});

test('credential update invalidates the in-flight result and the new account wins', async () => {
  const originalFetch = globalThis.fetch;
  const resolvers = [];
  globalThis.fetch = () => new Promise((resolve) => { resolvers.push(resolve); });
  try {
    const { snapshot, update, dispose } = harness();
    snapshot(false);
    await settled();
    assert.equal(resolvers.length, 1);
    update();
    const second = snapshot(false);
    assert.deepEqual(second, { refreshing: true });
    await settled();
    assert.equal(resolvers.length, 2);
    resolvers[1](jsonResponse({ plan_type: 'pro', rate_limit: { primary_window: { used_percent: 90, limit_window_seconds: 604800, reset_at: NOW / 1000 + 600 } } }));
    await settled();
    assert.equal(snapshot(false).plan, 'pro');
    // Resolving the older request must not restore old account data.
    resolvers[0](jsonResponse(payload()));
    await settled();
    assert.equal(snapshot(false).plan, 'pro');
    dispose();
    assert.equal(snapshot(false), null);
    const afterDispose = snapshot(true);
    assert.equal(afterDispose, null);
    assert.equal(resolvers.length, 2);
  } finally { globalThis.fetch = originalFetch; }
});

test('quota is disabled for a custom provider or credential key', () => {
  const ctx = { on() {}, effect() {} };
  assert.equal(createQuota(ctx, { provider: 'other', flowKey: 'llm-pi-ai/openai-codex' }), null);
  assert.equal(createQuota(ctx, { provider: 'openai-codex', flowKey: 'other' }), null);
});
