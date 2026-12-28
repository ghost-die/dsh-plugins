/**
 * Client half of the OpenAI account sign-in bundle.
 *
 * Renders one compact card in Settings → Models. The card is a pure view over
 * the Host half's same-origin JSON endpoint: it starts and cancels the OpenAI
 * account login, supports browser and device-code methods, shows the
 * verification code, reports whether the OpenAI Codex route is installed and
 * signed in, and shows Codex subscription usage supplied by the Host. No
 * credentials ever travel through this module.
 *
 * Written as a plain browser module for `window.__ModuleLoader__`; React comes
 * from the page's module table, and every visible string follows the active
 * Harness locale.
 */
window.__ModuleLoader__.load({
  id: '@local/dsh-openai-login',
  factory(require) {
    const React = require('react');
    const h = React.createElement;

    /** Mount point of the Host half's endpoints. Must match `basePath`. */
    const BASE = '/plugin/openai';

    /** Card text, keyed by the two shipped UI locales. */
    const TEXT = {
      en: {
        title: 'OpenAI account',
        subtitle: 'Sign in with an OpenAI (ChatGPT) account, then pick OpenAI models from the model list. No API key is needed.',
        statusLoading: 'Reading status…',
        statusSignedIn: 'Signed in',
        statusSignedOut: 'Not signed in',
        statusRunning: 'Waiting for OpenAI',
        statusWaitingInput: 'More information needed',
        statusNoFlow: 'Sign-in unavailable',
        statusNoRoute: 'Provider not enabled',
        statusFailed: 'Sign-in failed',
        statusAuthorized: 'Authorized',
        statusCancelled: 'Sign-in cancelled',
        modelsAvailable: '{count} models available',
        login: 'Sign in with OpenAI',
        relogin: 'Sign in again',
        cancel: 'Cancel sign-in',
        logout: 'Sign out',
        enable: 'Enable OpenAI provider',
        submitAnswer: 'Continue',
        open: 'Open OpenAI verification page',
        copy: 'Copy code',
        copied: 'Copied',
        flowMissing: 'No sign-in flow is registered. Enable the llm-pi-ai plugin, then reload this page.',
        routeMissing: 'The OpenAI account provider is not enabled yet. Enable it to list OpenAI models, then sign in.',
        routeActivating: 'Enabling the provider…',
        noCredentials: 'The Host exposes no credential store, so a sign-in cannot be kept.',
        attemptFailed: 'Sign-in failed: {message}',
        requestFailed: 'Request failed: {message}',
        codeHint: 'Open the page above and enter this one-time code. This card updates by itself once OpenAI confirms.',
        browserHint: 'Complete sign-in in the browser tab that opens. If the callback cannot reach this machine, paste the final redirect URL below.',
        loginMethodMessage: 'Choose how to sign in with OpenAI',
        loginMethodBrowser: 'Browser login (opens OpenAI in a new tab)',
        loginMethodDevice: 'Device code login (best for remote or headless hosts)',
        manualCodeMessage: 'Complete sign-in in the browser, or paste the final redirect URL from the browser here:',
        quotaTitle: 'Codex usage',
        quotaPlan: 'Plan',
        quotaRefresh: 'Refresh',
        quotaRefreshing: 'Refreshing…',
        quotaLoading: 'Reading usage…',
        quotaUpdated: 'Last updated {time}',
        quotaAutomatic: 'Refresh automatically when this page is open',
        quotaRemaining: '{percent}% remaining',
        quotaResets: 'Resets {time}',
        quotaResetUnknown: 'Reset time unavailable',
        quotaWindow: '{period} limit',
        quotaWeekly: 'Weekly limit',
        quotaFiveHour: '5-hour limit',
        quotaGeneral: 'Usage limit',
        unitDay: 'd',
        unitHour: 'h',
        unitMinute: 'min',
        quotaErrorAuth: 'OpenAI sign-in has expired or is not authorized for usage. Use a model once to let the built-in transport refresh authorization, or sign in again, then refresh usage.',
        quotaErrorLimited: 'Usage is temporarily rate-limited. Try refreshing later.',
        quotaErrorUnavailable: 'Usage is temporarily unavailable.',
        quotaErrorMissing: 'OpenAI did not return a usage window for this account.',
        privacy: 'Credentials stay in the Harness credential store on this machine. Only the Host reads them to fetch usage; they never reach this card.',
      },
      zh: {
        title: 'OpenAI 账户',
        subtitle: '使用 OpenAI（ChatGPT）账号授权登录，之后即可在模型列表中选择 OpenAI 模型，无需 API Key。',
        statusLoading: '正在读取状态…',
        statusSignedIn: '已登录',
        statusSignedOut: '未登录',
        statusRunning: '等待 OpenAI 授权',
        statusWaitingInput: '需要补充信息',
        statusNoFlow: '登录流程不可用',
        statusNoRoute: '提供方未启用',
        statusFailed: '授权失败',
        statusAuthorized: '授权成功',
        statusCancelled: '授权已取消',
        modelsAvailable: '{count} 个模型可用',
        login: '使用 OpenAI 登录',
        relogin: '重新登录',
        cancel: '取消登录',
        logout: '退出登录',
        enable: '启用 OpenAI 提供方',
        submitAnswer: '继续',
        open: '打开 OpenAI 验证页',
        copy: '复制代码',
        copied: '已复制',
        flowMissing: '未找到登录流程。请确认已启用 llm-pi-ai 插件后刷新页面。',
        routeMissing: 'OpenAI 账户提供方尚未启用。启用后即可在模型列表中选择 OpenAI 模型，然后登录。',
        routeActivating: '正在启用提供方…',
        noCredentials: '当前运行环境没有凭证存储，登录结果无法保存。',
        attemptFailed: '授权失败：{message}',
        requestFailed: '请求失败：{message}',
        codeHint: '打开上方页面并输入这个一次性验证码。OpenAI 确认后此卡片会自动更新。',
        browserHint: '在打开的浏览器标签页中完成登录。如果回调无法到达本机，请把浏览器最终的跳转地址粘贴到下方。',
        loginMethodMessage: '选择 OpenAI 登录方式',
        loginMethodBrowser: '浏览器登录（在新标签页打开 OpenAI）',
        loginMethodDevice: '设备码登录（适合远程或无界面主机）',
        manualCodeMessage: '在浏览器中完成登录，或把浏览器最终跳转地址粘贴到这里：',
        quotaTitle: 'Codex 额度',
        quotaPlan: '套餐',
        quotaRefresh: '刷新',
        quotaRefreshing: '刷新中…',
        quotaLoading: '正在读取额度…',
        quotaUpdated: '更新于 {time}',
        quotaAutomatic: '页面打开时自动刷新',
        quotaRemaining: '剩余 {percent}%',
        quotaResets: '重置于 {time}',
        quotaResetUnknown: '重置时间未知',
        quotaWindow: '{period}额度',
        quotaWeekly: '每周额度',
        quotaFiveHour: '5 小时额度',
        quotaGeneral: '额度',
        unitDay: '天',
        unitHour: '小时',
        unitMinute: '分钟',
        quotaErrorAuth: 'OpenAI 登录已过期，或当前授权无法读取额度。使用一次模型让内置传输刷新授权，或重新登录，然后再刷新额度。',
        quotaErrorLimited: '额度服务暂时限流，请稍后刷新。',
        quotaErrorUnavailable: '暂时无法读取额度。',
        quotaErrorMissing: 'OpenAI 没有为这个账号返回可用的额度窗口。',
        privacy: '凭证保存在本机的 Harness 凭证服务中，仅由 Host 端读取以查询额度，不会传给此卡片。',
      },
    };

    /** Active UI locale id, refreshed from the Client locale service. */
    let activeLocale = 'en';
    /** Components listening for locale/text changes. */
    const listeners = new Set();

    /**
     * Notify mounted cards that shared view state changed.
     */
    function announce() {
      for (const listener of listeners) {
        try {
          listener();
        } catch {
          /* a crashed card must not stop the others */
        }
      }
    }

    /**
     * Subscribe one card to shared view state.
     * @param {() => void} listener - change callback.
     * @returns {() => void} unsubscribe.
     */
    function subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    }

    /**
     * Resolve the active locale from the Client locale service.
     * @param {object} ctx - the Client plugin context.
     * @returns {string} the active locale id, defaulting to English.
     */
    function readLocale(ctx) {
      try {
        return ctx.get('locale')?.getLocale?.().active ?? 'en';
      } catch {
        return 'en';
      }
    }

    /**
     * The dictionary for one locale id.
     * @param {string} locale - active locale id.
     * @returns {Record<string, string>} localized text.
     */
    function textFor(locale) {
      return String(locale).toLowerCase().startsWith('zh') ? TEXT.zh : TEXT.en;
    }

    /**
     * Interpolate `{name}` placeholders.
     * @param {string} template - text with placeholders.
     * @param {Record<string, unknown>} values - replacement values.
     * @returns {string} the filled text.
     */
    function fill(template, values) {
      return template.replace(/\{(\w+)\}/gu, (match, key) => String(values[key] ?? match));
    }

    /**
     * Locale used for numbers and local reset times.
     * @param {string} locale - active UI locale id.
     * @returns {string} an Intl locale tag.
     */
    function intlLocale(locale) {
      return String(locale).toLowerCase().startsWith('zh') ? 'zh-CN' : 'en';
    }

    /**
     * Name a quota window from its actual duration, not its position in the response.
     * @param {number | null} seconds - window length, if the Host could read it.
     * @param {Record<string, string>} t - localized text.
     * @returns {string} window title.
     */
    function windowTitle(seconds, t) {
      if (seconds === 604800) return t.quotaWeekly;
      if (seconds === 18000) return t.quotaFiveHour;
      if (!Number.isFinite(seconds) || seconds <= 0) return t.quotaGeneral;
      if (seconds % 86400 === 0) return fill(t.quotaWindow, { period: `${seconds / 86400} ${t.unitDay}` });
      if (seconds % 3600 === 0) return fill(t.quotaWindow, { period: `${seconds / 3600} ${t.unitHour}` });
      return fill(t.quotaWindow, { period: `${Math.round(seconds / 60)} ${t.unitMinute}` });
    }

    /**
     * Recognize the plan names the Codex service documents, with a readable fallback.
     * @param {string} plan - normalized plan id from the Host.
     * @returns {string} display label.
     */
    function planLabel(plan) {
      const known = {
        free: 'Free',
        go: 'Go',
        plus: 'Plus',
        pro: 'Pro',
        prolite: 'Pro Lite',
        promax: 'Pro Max',
        team: 'Team',
        business: 'Business',
        enterprise: 'Enterprise',
        education: 'Education',
        edu: 'Edu',
        edu_plus: 'Edu Plus',
        edu_pro: 'Edu Pro',
        free_workspace: 'Free Workspace',
        self_serve_business_prolite: 'Business Pro Lite',
        self_serve_business_usage_based: 'Business (usage-based)',
        ent26: 'Enterprise',
        enterprise_cbp_automation: 'Enterprise',
        enterprise_cbp_usage_based: 'Enterprise (usage-based)',
      };
      if (Object.hasOwn(known, plan)) return known[plan];
      return String(plan).split('_').map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(' ');
    }

    /**
     * Format a successful read and a reset as local date/time text.
     * @param {number} epoch - milliseconds since epoch.
     * @param {string} locale - Intl locale tag.
     * @param {boolean} withDate - include the calendar date.
     * @returns {string} local time.
     */
    function formatTime(epoch, locale, withDate) {
      try {
        return new Intl.DateTimeFormat(locale, withDate
          ? { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }
          : { hour: '2-digit', minute: '2-digit' }).format(new Date(epoch));
      } catch {
        return '—';
      }
    }

    /**
     * Localized, sanitized failure line for the quota area.
     * @param {string} code - stable code supplied by the Host.
     * @param {Record<string, string>} t - localized text.
     * @returns {string} status message.
     */
    function quotaErrorText(code, t) {
      if (code === 'auth') return t.quotaErrorAuth;
      if (code === 'limited') return t.quotaErrorLimited;
      if (code === 'missing') return t.quotaErrorMissing;
      return t.quotaErrorUnavailable;
    }

    /**
     * Call one Host endpoint.
     * @param {string} path - endpoint suffix (`/state`, `/login`, …).
     * @param {Record<string, unknown>} [body] - JSON body; omission sends GET.
     * @returns {Promise<Record<string, any>>} the decoded state.
     */
    async function request(path, body) {
      const response = await fetch(BASE + path, {
        method: body === undefined ? 'GET' : 'POST',
        headers: body === undefined ? undefined : { 'content-type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
        credentials: 'same-origin',
        cache: 'no-store',
      });
      let data = null;
      try {
        data = await response.json();
      } catch {
        data = null;
      }
      if (!response.ok) {
        const message = data && data.error && data.error.message ? data.error.message : `HTTP ${response.status}`;
        const error = new Error(message);
        error.code = data && data.error ? data.error.code : 'failed';
        throw error;
      }
      return data ?? {};
    }

    /**
     * Whether the card currently has a sign-in in flight.
     * @param {Record<string, any> | null} state - latest Host state.
     * @returns {boolean} true while the flow runs.
     */
    function isRunning(state) {
      return Boolean(state && state.attempt && state.attempt.phase === 'running');
    }

    /**
     * Human status line for one Host state.
     * @param {Record<string, any> | null} state - latest Host state.
     * @param {Record<string, string>} t - localized text.
     * @returns {{ label: string, tone: string }} status text and tone.
     */
    function describeState(state, t) {
      if (state === null) return { label: t.statusLoading, tone: 'idle' };
      if (state.flow === null) return { label: t.statusNoFlow, tone: 'error' };
      const attempt = state.attempt ?? { phase: 'idle' };
      if (attempt.phase === 'running') {
        return attempt.prompt === null
          ? { label: t.statusRunning, tone: 'warn' }
          : { label: t.statusWaitingInput, tone: 'warn' };
      }
      if (state.signedIn === false) return { label: t.statusSignedOut, tone: 'idle' };
      if (state.signedIn === null) return { label: t.statusNoFlow, tone: 'error' };
      if (!state.routeActive) return { label: t.statusNoRoute, tone: 'warn' };
      return { label: t.statusSignedIn, tone: 'ok' };
    }

    /**
     * The sign-in card.
     * @param {Record<string, unknown>} props - slot props (unused beyond standard hooks).
     * @returns {import('react').ReactElement} the card.
     */
    function OpenAICard() {
      const t = textFor(activeLocale);
      const [state, setState] = React.useState(null);
      const [busy, setBusy] = React.useState(false);
      const [failure, setFailure] = React.useState(null);
      const [pollError, setPollError] = React.useState(null);
      const [answer, setAnswer] = React.useState('');
      const [copied, setCopied] = React.useState(false);
      const [, refresh] = React.useState(0);

      React.useEffect(() => subscribe(() => refresh((value) => value + 1)), []);

      React.useEffect(() => {
        let live = true;
        let timer = null;
        const tick = async () => {
          try {
            const next = await request('/state');
            if (!live) return;
            setState(next);
            setPollError(null);
          } catch (error) {
            if (live) setPollError(fill(t.requestFailed, { message: String(error && error.message ? error.message : error) }));
          }
          if (live) timer = setTimeout(tick, 2000);
        };
        tick();
        return () => {
          live = false;
          if (timer !== null) clearTimeout(timer);
        };
        // The poller reads translated copy only through closure; restarting it
        // on a locale change would drop the in-flight request for no benefit.
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, []);

      const act = async (path, body) => {
        setBusy(true);
        setFailure(null);
        try {
          const next = await request(path, body ?? {});
          setState(next);
        } catch (error) {
          setFailure(fill(t.requestFailed, { message: String(error && error.message ? error.message : error) }));
        } finally {
          setBusy(false);
        }
      };

      const copy = async (code) => {
        try {
          await navigator.clipboard.writeText(code);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        } catch {
          setCopied(false);
        }
      };

      const running = isRunning(state);
      const attempt = state ? state.attempt : null;
      const notice = attempt && attempt.notice ? attempt.notice : null;
      const prompt = attempt && attempt.prompt ? attempt.prompt : null;
      const promptKey = prompt === null
        ? ''
        : `${prompt.kind}\u0000${prompt.message}\u0000${(prompt.options ?? []).map((option) => option.id).join('\u0000')}`;
      const status = describeState(state, t);
      const flowAvailable = Boolean(state && state.flow !== null);
      const signedIn = Boolean(state && state.signedIn === true);
      const routeActive = Boolean(state && state.routeActive === true);
      const quota = state && state.quota && typeof state.quota === 'object' ? state.quota : null;
      const localeTag = intlLocale(activeLocale);
      const percent = new Intl.NumberFormat(localeTag, { maximumFractionDigits: 1 });

      // A new question always starts from its first option (or an empty text
      // field); polling refreshes of the same question keep the draft intact.
      React.useEffect(() => {
        if (prompt === null) {
          setAnswer('');
          return;
        }
        if (prompt.kind === 'select') {
          setAnswer(Array.isArray(prompt.options) && prompt.options.length > 0 ? prompt.options[0].id : '');
          return;
        }
        setAnswer('');
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [promptKey]);

      const toneColor = {
        ok: 'var(--dsw-alias-state-success-primary)',
        warn: 'var(--dsw-alias-state-warn-primary)',
        error: 'var(--dsw-alias-state-error-primary)',
        idle: 'var(--dsw-alias-state-idle-primary)',
      }[status.tone] ?? 'var(--dsw-alias-state-idle-primary)';

      const button = (label, onClick, options = {}) => h('button', {
        type: 'button',
        className: options.primary ? 'oal-button oal-primary' : 'oal-button',
        disabled: busy || options.disabled === true,
        onClick,
        'aria-busy': busy ? 'true' : undefined,
      }, label);

      const lines = [h('p', { className: 'oal-subtitle', key: 'subtitle' }, t.subtitle)];

      if (failure !== null) lines.push(h('p', { className: 'oal-error', role: 'alert', key: 'failure' }, failure));
      if (pollError !== null) lines.push(h('p', { className: 'oal-error', role: 'alert', key: 'poll-error' }, pollError));
      if (attempt && attempt.phase === 'failed' && attempt.error) {
        lines.push(h('p', { className: 'oal-error', role: 'alert', key: 'attempt-failure' }, fill(t.attemptFailed, { message: attempt.error })));
      }
      if (state && state.signedIn === null) {
        lines.push(h('p', { className: 'oal-error', role: 'alert', key: 'no-credentials' }, t.noCredentials));
      }
      if (state && state.flow === null) {
        lines.push(h('p', { className: 'oal-hint', key: 'flow-missing' }, t.flowMissing));
      } else if (state && !routeActive) {
        lines.push(h('p', { className: 'oal-hint', key: 'route-missing' }, t.routeMissing));
      }

      if (running && notice && notice.url && notice.code) {
        lines.push(h('p', { className: 'oal-code-hint', key: 'code-hint' }, t.codeHint));
      } else if (running && notice && notice.url) {
        lines.push(h('p', { className: 'oal-code-hint', key: 'browser-hint' }, t.browserHint));
      } else if (running && notice && notice.message) {
        lines.push(h('p', { className: 'oal-hint', key: 'notice' }, notice.message));
      }

      if (running && prompt !== null) {
        const options = Array.isArray(prompt.options) ? prompt.options : [];
        const isLoginMethod = prompt.kind === 'select'
          && options.some((option) => option.id === 'browser')
          && options.some((option) => option.id === 'device_code');
        const promptLabel = isLoginMethod
          ? t.loginMethodMessage
          : prompt.kind === 'text' && /redirect url|authorization code/i.test(prompt.message)
            ? t.manualCodeMessage
            : prompt.message;
        const optionLabel = (option) => {
          if (isLoginMethod && option.id === 'browser') return t.loginMethodBrowser;
          if (isLoginMethod && option.id === 'device_code') return t.loginMethodDevice;
          return option.label;
        };
        const promptControl = prompt.kind === 'select'
          ? h('select', {
            id: 'oal-answer',
            className: 'oal-input',
            value: answer,
            disabled: busy,
            onChange: (event) => setAnswer(event.target.value),
          }, ...options.map((option) => h('option', { key: option.id, value: option.id }, optionLabel(option))))
          : h('input', {
            id: 'oal-answer',
            className: 'oal-input',
            type: prompt.kind === 'secret' ? 'password' : 'text',
            value: answer,
            placeholder: prompt.placeholder ?? '',
            disabled: busy,
            onChange: (event) => setAnswer(event.target.value),
            onKeyDown: (event) => {
              if (event.key === 'Enter' && !busy) act('/answer', { value: answer });
            },
          });
        lines.push(h('div', { className: 'oal-prompt', key: 'prompt' },
          h('label', { className: 'oal-label', htmlFor: 'oal-answer' }, promptLabel),
          h('div', { className: 'oal-inline' },
            promptControl,
            button(t.submitAnswer, () => {
              act('/answer', { value: answer });
            }, {
              primary: true,
              disabled: prompt.kind === 'select' && (prompt.options ?? []).length === 0,
            }),
          ),
        ));
      }

      const actions = [];
      if (running) {
        actions.push(button(t.cancel, () => act('/cancel'), { primary: true }));
      } else {
        if (!routeActive && flowAvailable) {
          actions.push(button(t.enable, () => act('/enable-route'), { primary: true }));
        }
        if (routeActive && flowAvailable) {
          actions.push(button(signedIn ? t.relogin : t.login, () => act('/login', {}), { primary: !signedIn }));
        }
        if (signedIn) actions.push(button(t.logout, () => act('/logout')));
      }

      const meta = [];
      if (typeof state?.modelCount === 'number' && routeActive) {
        meta.push(h('span', { className: 'oal-meta', key: 'models' }, fill(t.modelsAvailable, { count: state.modelCount })));
      }

      let quotaView = null;
      if (signedIn && quota !== null) {
        const windows = Array.isArray(quota.windows) ? quota.windows : [];
        const refreshing = quota.refreshing === true;
        const updatedAt = Number.isFinite(quota.updatedAt) ? quota.updatedAt : null;
        const quotaLines = [];
        if (quota.error) {
          quotaLines.push(h('p', { className: 'oal-error', role: 'alert', key: 'quota-error' }, quotaErrorText(quota.error, t)));
        }
        if (windows.length === 0 && refreshing) {
          quotaLines.push(h('p', { className: 'oal-hint', key: 'quota-loading' }, t.quotaLoading));
        }
        for (const window of windows) {
          const remaining = Number.isFinite(window.remaining) ? Math.max(0, Math.min(100, window.remaining)) : 0;
          const title = windowTitle(window.seconds, t);
          const percentText = fill(t.quotaRemaining, { percent: percent.format(remaining) });
          const low = remaining <= 20;
          quotaLines.push(h('div', { className: 'oal-window', key: `window-${window.slot}` },
            h('div', { className: 'oal-window-head' },
              h('span', { className: 'oal-window-name' }, title),
              h('span', { className: low ? 'oal-window-remaining oal-low' : 'oal-window-remaining' }, percentText),
            ),
            h('div', {
              className: 'oal-meter',
              role: 'progressbar',
              'aria-label': `${title}: ${percentText}`,
              'aria-valuemin': 0,
              'aria-valuemax': 100,
              'aria-valuenow': remaining,
            }, h('div', { className: low ? 'oal-meter-fill oal-low-fill' : 'oal-meter-fill', style: { width: `${remaining}%` } })),
            h('span', { className: 'oal-reset' }, Number.isFinite(window.resetAt)
              ? fill(t.quotaResets, { time: formatTime(window.resetAt, localeTag, true) })
              : t.quotaResetUnknown),
          ));
        }
        if (updatedAt !== null) {
          quotaLines.push(h('p', { className: 'oal-hint', key: 'quota-updated' },
            `${fill(t.quotaUpdated, { time: formatTime(updatedAt, localeTag, false) })} · ${t.quotaAutomatic}`));
        }
        quotaView = h('div', { className: 'oal-quota', key: 'quota' },
          h('div', { className: 'oal-quota-head' },
            h('div', { className: 'oal-quota-title-row' },
              h('h4', { className: 'oal-quota-title' }, t.quotaTitle),
              typeof quota.plan === 'string' && quota.plan.length > 0
                ? h('span', { className: 'oal-plan', title: t.quotaPlan }, planLabel(quota.plan))
                : null,
            ),
            h('button', {
              type: 'button',
              className: 'oal-button oal-small',
              // Keep keyboard focus on the button through automatic and manual refreshes.
              'aria-disabled': busy || refreshing ? 'true' : undefined,
              'aria-busy': refreshing ? 'true' : undefined,
              onClick: () => {
                if (!busy && !refreshing) act('/refresh-quota');
              },
            }, refreshing ? t.quotaRefreshing : t.quotaRefresh),
          ),
          ...quotaLines,
        );
      }

      return h('section', { className: 'oal-card', 'aria-label': t.title },
        h('style', {
          key: 'style',
          dangerouslySetInnerHTML: {
            __html: [
              '.oal-card{box-sizing:border-box;display:flex;flex-direction:column;gap:10px;padding:14px 16px;border:.5px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font-size:13px;line-height:20px}',
              '.oal-head{display:flex;align-items:center;justify-content:space-between;gap:12px}',
              '.oal-title-row{display:flex;align-items:center;gap:8px;min-width:0}',
              '.oal-dot{width:8px;height:8px;border-radius:50%;flex:none}',
              '.oal-title{margin:0;font-size:14px;font-weight:600;line-height:22px}',
              '.oal-status{color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px;white-space:nowrap}',
              '.oal-subtitle{margin:0;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px}',
              '.oal-hint{margin:0;color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:18px}',
              '.oal-code-hint{margin:0;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px}',
              '.oal-error{margin:0;color:var(--dsw-alias-state-error-primary);font-size:12px;line-height:18px}',
              '.oal-meta{color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:18px}',
              '.oal-actions{display:flex;flex-wrap:wrap;align-items:center;gap:8px}',
              '.oal-inline{display:flex;align-items:center;gap:8px}',
              '.oal-button{box-sizing:border-box;height:32px;display:inline-flex;align-items:center;justify-content:center;gap:4px;padding:0 12px;border:.5px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-md);background:0 0;color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:20px;cursor:pointer}',
              '.oal-button:hover:not(:disabled):not([aria-disabled="true"]){background:var(--dsw-alias-bg-layer-2)}',
              '.oal-button:disabled,.oal-button[aria-disabled="true"]{opacity:.55;cursor:default}',
              '.oal-primary{border-color:transparent;background:var(--dsw-alias-button-primary-fill);color:var(--dsw-alias-label-primary-foreground)}',
              '.oal-primary:hover:not(:disabled){background:var(--dsw-alias-button-primary-hover)}',
              '.oal-small{height:26px;font-size:12px;padding:0 8px}',
              '.oal-link{color:var(--dsw-alias-brand-primary);text-decoration:none;font-size:12px;line-height:18px}',
              '.oal-link:hover{text-decoration:underline}',
              '.oal-code-box{display:flex;flex-wrap:wrap;align-items:center;gap:10px;padding:8px 10px;border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-2)}',
              '.oal-code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:15px;letter-spacing:.08em;padding:2px 8px;border-radius:4px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary)}',
              '.oal-prompt{display:flex;flex-direction:column;gap:6px}',
              '.oal-label{color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px}',
              '.oal-input{box-sizing:border-box;flex:1;min-width:120px;height:32px;padding:0 10px;border:.5px solid var(--dsw-alias-border-l4);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:20px}',
              '.oal-footer{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px}',
              '.oal-privacy{margin:0;color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:16px}',
              '.oal-quota{display:flex;flex-direction:column;gap:10px;padding-top:10px;border-top:.5px solid var(--dsw-alias-border-l1)}',
              '.oal-quota-head{display:flex;align-items:center;justify-content:space-between;gap:8px}',
              '.oal-quota-title-row{display:flex;flex-wrap:wrap;align-items:center;gap:8px;min-width:0}',
              '.oal-quota-title{margin:0;font-size:13px;font-weight:600;line-height:20px}',
              '.oal-plan{padding:1px 7px;border:.5px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);font-size:11px;line-height:16px}',
              '.oal-window{display:flex;flex-direction:column;gap:5px}',
              '.oal-window-head{display:flex;justify-content:space-between;align-items:baseline;gap:8px;font-size:12px;line-height:18px}',
              '.oal-window-name{color:var(--dsw-alias-label-secondary)}',
              '.oal-window-remaining{font-variant-numeric:tabular-nums;font-weight:600;color:var(--dsw-alias-label-primary)}',
              '.oal-low{color:var(--dsw-alias-state-warn-primary)}',
              '.oal-meter{height:6px;overflow:hidden;border-radius:999px;background:var(--dsw-alias-bg-layer-2)}',
              '.oal-meter-fill{height:100%;border-radius:999px;background:var(--dsw-alias-brand-primary)}',
              '.oal-low-fill{background:var(--dsw-alias-state-warn-primary)}',
              '.oal-reset{color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:16px}',
            ].join(''),
          },
        }),
        h('div', { className: 'oal-head', key: 'head' },
          h('div', { className: 'oal-title-row' },
            h('span', { className: 'oal-dot', style: { background: toneColor }, 'aria-hidden': true }),
            h('h3', { className: 'oal-title' }, t.title),
          ),
          h('span', { className: 'oal-status', role: 'status', 'aria-live': 'polite' }, status.label),
        ),
        ...lines,
        quotaView,
        running && notice && (notice.code || notice.url) ? h('div', { className: 'oal-code-box', key: 'code-box' },
          notice.url ? h('a', { className: 'oal-link', href: notice.url, target: '_blank', rel: 'noreferrer noopener' }, t.open) : null,
          notice.code ? h('code', { className: 'oal-code' }, notice.code) : null,
          notice.code ? h('button', {
            type: 'button',
            className: 'oal-button oal-small',
            onClick: () => copy(notice.code),
          }, copied ? t.copied : t.copy) : null,
        ) : null,
        actions.length === 0 ? null : h('div', { className: 'oal-actions', key: 'actions' }, ...actions),
        h('div', { className: 'oal-footer', key: 'footer' },
          ...meta,
          h('p', { className: 'oal-privacy' }, t.privacy),
        ),
      );
    }

    return {
      inject: ['slots'],

      /**
       * Register the card in the Models settings page.
       * @param {object} ctx - the Client plugin context.
       */
      apply(ctx) {
        activeLocale = readLocale(ctx);
        const offLocale = typeof ctx.on === 'function'
          ? ctx.on('locale/change', (snapshot) => {
            activeLocale = snapshot && typeof snapshot.active === 'string' ? snapshot.active : readLocale(ctx);
            announce();
          })
          : undefined;
        ctx.effect(() => () => {
          if (typeof offLocale === 'function') offLocale();
          listeners.clear();
        }, 'openai-login: locale listener');

        ctx.slots.inject('settings.models.footer', () => ctx.slots.register({
          name: 'settings.models.footer',
          id: 'openai-login',
          order: 10,
          label: 'OpenAI account',
        }, OpenAICard));
      },
    };
  },
});
