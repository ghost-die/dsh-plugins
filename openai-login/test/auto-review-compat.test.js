import assert from 'node:assert/strict';
import test from 'node:test';
import { installCodexAutoReviewCompat, withoutCodexAutoReviewTemperature } from '../auto-review-compat.js';

const request = (overrides = {}) => Object.freeze({
  provider: 'openai-codex',
  model: 'gpt-6.3-astra',
  purpose: 'auto-review',
  temperature: 0,
  maxTokens: 4096,
  reasoningEffort: 'medium',
  system: 'fixed reviewer policy',
  messages: [{ role: 'user', content: [{ type: 'text', text: 'pending tool call' }] }],
  ...overrides,
});

function waterfall() {
  const hooks = [];
  const seen = [];
  const terminal = [];
  const ctx = {
    get(name) {
      assert.equal(name, 'llm');
      return this.llm;
    },
    on(name, listener, options = {}) {
      assert.equal(name, 'llm/stream');
      if (options.prepend) hooks.unshift(listener);
      else hooks.push(listener);
      return () => hooks.splice(hooks.indexOf(listener), 1);
    },
    llm: {
      stream(options) {
        let index = 0;
        const next = () => index < hooks.length ? hooks[index++](options, next) : sink(options);
        return next();
      },
    },
  };
  function sink(options) {
    seen.push(options);
    terminal.push(options);
    return [`attempt:${options.provider}:${options.model}`];
  }
  return { ctx, hooks, terminal, seen };
}

test('removes only Codex auto-review temperature and preserves all other request fields', () => {
  const options = request();
  const corrected = withoutCodexAutoReviewTemperature(options);
  assert.equal(corrected.temperature, undefined);
  assert.equal(Object.hasOwn(corrected, 'temperature'), false);
  assert.equal(corrected.provider, 'openai-codex');
  assert.equal(corrected.model, 'gpt-6.3-astra');
  assert.equal(corrected.purpose, 'auto-review');
  assert.equal(corrected.maxTokens, 4096);
  assert.equal(corrected.reasoningEffort, 'medium');
  assert.equal(corrected.system, 'fixed reviewer policy');
  assert.equal(corrected.messages, options.messages);
  assert.equal(Object.isFrozen(corrected), false);
  assert.equal(options.temperature, 0);
});

test('leaves unrelated providers, purposes, missing temperature, and custom targets unchanged', () => {
  for (const options of [
    request({ provider: 'deepseek-official' }),
    request({ purpose: 'conversation' }),
    request({ purpose: undefined }),
    request({ temperature: undefined }),
    request({ provider: 'another-route' }),
  ]) {
    const copy = { ...options };
    if (copy.temperature === undefined) delete copy.temperature;
    assert.equal(withoutCodexAutoReviewTemperature(copy), null);
  }
  assert.equal(withoutCodexAutoReviewTemperature(request(), 'another-route'), null);
  assert.equal(withoutCodexAutoReviewTemperature(null), null);
  assert.equal(withoutCodexAutoReviewTemperature('auto-review'), null);
});

test('keeps a caller explicitly setting a temperature on non-Codex providers', () => {
  const removed = withoutCodexAutoReviewTemperature(request({ provider: 'deepseek-official', temperature: 0.2 }));
  assert.equal(removed, null);
});

test('falls through unchanged when the optional LLM service is not mounted', () => {
  let listener;
  const ctx = {
    get: () => undefined,
    on(name, fn) { listener = fn; return () => {}; },
  };
  installCodexAutoReviewCompat(ctx);
  const original = request();
  const result = listener(original, () => ['unchanged']);
  assert.deepEqual(result, ['unchanged']);
  assert.equal(original.temperature, 0);
});

test('corrected requests run the downstream pipeline once and terminate at the sink', () => {
  const h = waterfall();
  const seenByObserver = [];
  h.ctx.on('llm/stream', (options, next) => {
    seenByObserver.push(options);
    return next();
  });
  const dispose = installCodexAutoReviewCompat(h.ctx);
  const original = request();
  const result = h.ctx.llm.stream(original);
  assert.deepEqual(result, ['attempt:openai-codex:gpt-6.3-astra']);
  assert.equal(h.hooks.length, 2);
  assert.equal(h.terminal.length, 1);
  assert.equal(h.terminal[0], h.seen[0]);
  assert.equal(Object.hasOwn(h.terminal[0], 'temperature'), false);
  assert.equal(seenByObserver.length, 1);
  assert.equal(seenByObserver[0], h.terminal[0]);
  assert.equal(original.temperature, 0);
  assert.equal(h.terminal[0].purpose, 'auto-review');
  // Run another call to ensure the re-entry guard does not suppress later reviews.
  h.ctx.llm.stream(original);
  assert.equal(h.terminal.length, 2);
  assert.equal(h.terminal.every((value) => !Object.hasOwn(value, 'temperature')), true);
  dispose();
  assert.equal(h.hooks.length, 1);
});

test('normal calls still go through next with their exact original request', () => {
  const h = waterfall();
  const seenByObserver = [];
  h.ctx.on('llm/stream', (options, next) => {
    seenByObserver.push(options);
    return next();
  });
  installCodexAutoReviewCompat(h.ctx);
  for (const normal of [request({ purpose: 'conversation', temperature: 0.2 }), request({ provider: 'other', purpose: 'auto-review' })]) {
    h.ctx.llm.stream(normal);
  }
  assert.equal(h.terminal.length, 2);
  assert.equal(h.terminal[0].temperature, 0.2);
  assert.equal(h.terminal[1].provider, 'other');
  assert.deepEqual(seenByObserver, h.terminal);
});

test('concurrent corrected calls keep distinct identities and do not suppress one another', async () => {
  const h = waterfall();
  const queue = [];
  h.ctx.on('llm/stream', (options, next) => {
    queue.push(next);
    return next();
  });
  installCodexAutoReviewCompat(h.ctx);
  const first = request({ model: 'first-model' });
  const second = request({ model: 'second-model' });
  // The hook is outermost; the downstream observer receives requests lazily.
  assert.deepEqual(h.ctx.llm.stream(first), ['attempt:openai-codex:first-model']);
  assert.deepEqual(h.ctx.llm.stream(second), ['attempt:openai-codex:second-model']);
  assert.equal(h.terminal.length, 2);
  assert.notEqual(h.terminal[0], h.terminal[1]);
  for (const options of h.terminal) assert.equal(Object.hasOwn(options, 'temperature'), false);
  assert.equal(first.temperature, 0);
  assert.equal(second.temperature, 0);
});
