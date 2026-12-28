/** Codex subscription usage, not an OpenAI API billing balance. */
const KEY = 'llm-pi-ai/openai-codex';
const USAGE_URL = 'https://chatgpt.com/backend-api/wham/usage';
const REFRESH_MS = 60_000;
const MAX_RESPONSE_BYTES = 256 * 1024;

/** Only project display fields. The usage response can also contain personal information. */
export function parseUsage(data, now = Date.now()) {
  const plan = typeof data?.plan_type === 'string' && /^[a-z][a-z0-9_]{0,47}$/u.test(data.plan_type)
    && data.plan_type !== 'unknown' ? data.plan_type : null;
  const windows = [];
  for (const slot of ['primary', 'secondary']) {
    const item = data?.rate_limit?.[`${slot}_window`];
    const used = item?.used_percent;
    if (!Number.isFinite(used) || used < 0 || used > 100) continue;

    const seconds = item.limit_window_seconds;
    const reset = item.reset_at * 1000;
    const delay = item.reset_after_seconds;
    const resetAt = Number.isSafeInteger(item.reset_at) && reset > now && reset <= 8.64e15
      ? reset
      : Number.isSafeInteger(delay) && delay > 0 && now + delay * 1000 <= 8.64e15
        ? now + delay * 1000 : null;
    windows.push({
      slot,
      seconds: Number.isSafeInteger(seconds) && seconds > 0 ? seconds : null,
      remaining: Number((100 - used).toFixed(2)),
      resetAt,
    });
  }
  return { plan, windows, updatedAt: windows.length ? now : null, error: windows.length ? null : 'missing' };
}

/** Read at most the declared limit without buffering an unbounded upstream response. */
async function readBoundedText(response) {
  const declared = Number(response.headers.get('content-length'));
  if ((Number.isFinite(declared) && declared > MAX_RESPONSE_BYTES) || response.body === null) {
    await response.body?.cancel();
    return null;
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let total = 0;
  let text = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_RESPONSE_BYTES) {
        await reader.cancel();
        return null;
      }
      text += decoder.decode(value, { stream: true });
    }
    return text + decoder.decode();
  } finally {
    reader.releaseLock();
  }
}

async function readUsage(ctx, signal) {
  const record = await ctx.get('credentials')?.readRecord(KEY);
  signal.throwIfAborted();
  const grant = record?.kind === 'grant' ? record.payload : null;
  // pi-ai owns token rotation. Never send an API key, refresh token, or another provider's grant.
  if (grant?.type !== 'oauth' || typeof grant.access !== 'string' || !grant.access.trim()
    || typeof grant.accountId !== 'string' || !grant.accountId.trim()
    || !Number.isFinite(grant.expires) || grant.expires <= Date.now()) return { error: 'auth' };

  const response = await fetch(USAGE_URL, {
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${grant.access}`,
      'ChatGPT-Account-Id': grant.accountId,
    },
    redirect: 'error',
    signal,
  });
  if (!response.ok) {
    await response.body?.cancel();
    if (response.status === 401) return { error: 'auth' };
    if (response.status === 429) return { error: 'limited' };
    return { error: 'unavailable' };
  }
  const raw = await readBoundedText(response);
  if (raw === null) return { error: 'unavailable' };
  return parseUsage(JSON.parse(raw));
}

/** Share one non-blocking refresh across all cards. No background work between page visits. */
export function createQuota(ctx, options) {
  if (options.provider !== 'openai-codex' || options.flowKey !== KEY) return null;
  let cached = null;
  let pending = null;
  let nextRefresh = 0;
  let disposed = false;

  function clear() {
    pending?.abort();
    pending = null;
    cached = null;
    nextRefresh = 0;
  }

  ctx.on('credentials/record-updated', (key) => {
    if (key === KEY) clear();
  });
  ctx.effect(() => () => {
    disposed = true;
    clear();
  }, 'openai-login: quota cache');

  async function refresh(controller) {
    let result;
    try {
      result = await readUsage(ctx, AbortSignal.any([controller.signal, AbortSignal.timeout(10_000)]));
    } catch {
      // Neither credential errors nor upstream error bodies belong in the Web response.
      result = { error: 'unavailable' };
    }
    if (pending !== controller) return; // A sign-out, account change or unload won the race.
    pending = null;
    cached = result.error && cached?.updatedAt
      ? { ...cached, error: result.error }
      : result;
    const now = Date.now();
    nextRefresh = now + REFRESH_MS;
    for (const window of result.windows ?? []) {
      if (window.resetAt > now) nextRefresh = Math.min(nextRefresh, window.resetAt);
    }
  }

  return function snapshot(force) {
    if (disposed) return null;
    if (!pending && (force || Date.now() >= nextRefresh)) {
      pending = new AbortController();
      void refresh(pending);
    }
    return { ...cached, refreshing: pending !== null };
  };
}
