/**
 * DSH's auto-review sends sampling temperature 0. pi-ai's openai-codex
 * Responses transport forwards that field even though a ChatGPT/Codex account
 * rejects it. Drop only that unsupported option for these recognition calls.
 */

/**
 * Make a request suitable for Codex auto-review without altering the caller's
 * frozen request or any other sampling controls.
 * @param {unknown} request - the request offered to the storage's stream waterfall.
 * @param {string} provider - the Codex route this compatibility instance targets.
 * @returns {object | null} a shallow copy without temperature, or null when unchanged.
 */
export function withoutCodexAutoReviewTemperature(request, provider = 'openai-codex') {
  if (request === null || typeof request !== 'object'
    || request.provider !== provider
    || request.purpose !== 'auto-review'
    || request.temperature === undefined) return null;
  const { temperature: _unsupported, ...options } = request;
  return options;
}

/**
 * Install an outermost LLM stream compatibility hook for Codex auto-review.
 *
 * Cordis waterfall listeners cannot replace the request arguments: `next()`
 * closes over the original options. A short-circuit re-entry through the LLM
 * service is therefore needed for the sanitized copy. The WeakSet identifies
 * only that copy so our hook steps aside on re-entry while every other
 * middleware runs once on the corrected request.
 * @param {object} ctx - the plugin context with the LLM service.
 * @param {string} provider - route to handle; must be openai-codex for the fix.
 * @returns {() => void} the effect disposer returned by ctx.on.
 */
export function installCodexAutoReviewCompat(ctx, provider = 'openai-codex') {
  const bypass = new WeakSet();
  return ctx.on('llm/stream', (request, next) => {
    if (bypass.has(request)) return next();
    const corrected = withoutCodexAutoReviewTemperature(request, provider);
    if (corrected === null) return next();
    const llm = ctx.get('llm');
    if (llm === undefined) return next();
    bypass.add(corrected);
    return llm.stream(corrected);
  }, { prepend: true });
}
