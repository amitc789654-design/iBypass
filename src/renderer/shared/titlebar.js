'use strict';

/**
 * Wire up standard desktop title bar controls.
 * @param {object} opts
 * @param {'setup'|'overlay'} opts.mode
 */
window.initTitlebar = function initTitlebar(opts = {}) {
  const api = window.iBypass;
  const mode = opts.mode || 'setup';

  const bind = (id, handler) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('click', handler);
  };

  bind('tb-minimize', () => api.minimize());
  bind('tb-maximize', () => api.maximize());
  bind('tb-close', () => (mode === 'overlay' ? api.hide() : api.quit()));

  bind('tb-always-top', async () => {
    const result = await api.toggleAlwaysOnTop();
    const btn = document.getElementById('tb-always-top');
    btn?.classList.toggle('active', result.alwaysOnTop);
  });

  bind('tb-pin', async () => {
    const result = await api.togglePin();
    const btn = document.getElementById('tb-pin');
    btn?.classList.toggle('active', result.pinned);
  });

  bind('tb-settings', () => api.openSetup());

  // Sync initial states
  api.getWindowState?.().then((state) => {
    if (!state) return;
    document.getElementById('tb-always-top')?.classList.toggle('active', state.alwaysOnTop);
    document.getElementById('tb-pin')?.classList.toggle('active', state.pinned);
  });
};

window.titlebarHTML = function titlebarHTML(mode = 'setup') {
  const closeTitle = mode === 'overlay' ? 'Hide' : 'Close';
  return `
    <header class="titlebar">
      <div class="titlebar__brand">
        <div class="titlebar__logo"></div>
        <span class="titlebar__name">iBypass</span>
      </div>
      <div class="titlebar__actions">
        <button class="titlebar__btn" id="tb-always-top" title="Always on top">
          <svg viewBox="0 0 24 24"><path d="M12 2l3 7h7l-5.5 4.5L18 21l-6-4-6 4 1.5-7.5L2 9h7z"/></svg>
        </button>
        <button class="titlebar__btn" id="tb-pin" title="Pin window">
          <svg viewBox="0 0 24 24"><path d="M12 17v5M9 3h6l1 7 4 2v3H4v-3l4-2 1-7z"/></svg>
        </button>
        <button class="titlebar__btn" id="tb-settings" title="Settings">
          <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/></svg>
        </button>
        <span class="titlebar__sep"></span>
        <button class="titlebar__btn" id="tb-minimize" title="Minimize">
          <svg viewBox="0 0 24 24"><line x1="5" y1="12" x2="19" y2="12"/></svg>
        </button>
        <button class="titlebar__btn" id="tb-maximize" title="Maximize">
          <svg viewBox="0 0 24 24"><rect x="5" y="5" width="14" height="14" rx="1"/></svg>
        </button>
        <button class="titlebar__btn titlebar__btn--close" id="tb-close" title="${closeTitle}">
          <svg viewBox="0 0 24 24"><line x1="6" y1="6" x2="18" y2="18"/><line x1="18" y1="6" x2="6" y2="18"/></svg>
        </button>
      </div>
    </header>
  `;
};
