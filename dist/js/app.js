/* ============================================================
   AceUTME — shared front-end runtime v2
   • same-origin API client with cookie sessions
   • theme engine (light / dark / system) with no flash
   • app shell: premium header, mobile menu, footer
   • toasts, helpers, auth guards
   ============================================================ */

var Ace = (() => {
  /* ------------------------------- theme ------------------------------ */
  const THEME_KEY = 'aceutme.theme';
  const applyTheme = (mode) => {
    const resolved =
      mode === 'system'
        ? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
        : mode;
    document.documentElement.setAttribute('data-theme', resolved);
    document.documentElement.style.colorScheme = resolved;
    try { localStorage.setItem(THEME_KEY, mode); } catch { /* private mode */ }
    return resolved;
  };
  const getTheme = () => { try { return localStorage.getItem(THEME_KEY) || 'system'; } catch { return 'system'; } };

  // apply immediately (before paint) to avoid a flash
  applyTheme(getTheme());
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => {
    if (getTheme() === 'system') applyTheme('system');
  });

  const toggleTheme = () => {
    const resolved = document.documentElement.getAttribute('data-theme');
    return applyTheme(resolved === 'dark' ? 'light' : 'dark');
  };

  /* ------------------------------- api -------------------------------- */
  async function api(path, { method = 'GET', body, headers = {} } = {}) {
    const res = await fetch(path, {
      method,
      headers: { 'Content-Type': 'application/json', ...headers },
      credentials: 'same-origin',
      body: body ? JSON.stringify(body) : undefined,
    });
    let json;
    try { json = await res.json(); } catch { json = { ok: false, error: 'Unexpected server response' }; }
    if (!res.ok) {
      const err = new Error(json.error || `Request failed (${res.status})`);
      err.status = res.status; err.payload = json;
      throw err;
    }
    return json;
  }

  /* ------------------------------- auth ------------------------------- */
  let me = null;
  let meLoaded = false;

  async function loadMe(force = false) {
    if (meLoaded && !force) return me;
    try { me = await api('/auth/me'); } catch { me = null; }
    meLoaded = true;
    return me;
  }
  const user = () => me?.user || null;
  const isLoggedIn = () => Boolean(me?.user);

  async function logout() {
    try { await api('/auth/logout', { method: 'POST' }); } catch { /* ignore */ }
    me = null; meLoaded = true;
    location.href = '/';
  }

  async function guard() {
    await loadMe();
    if (!isLoggedIn()) {
      location.href = `/login?next=${encodeURIComponent(location.pathname + location.search)}`;
      return false;
    }
    return true;
  }

  /* ------------------------------ helpers ----------------------------- */
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const qs = (sel, root = document) => root.querySelector(sel);
  const qsa = (sel, root = document) => [...root.querySelectorAll(sel)];
  const icon = (name, opts) => (window.Icons ? Icons.get(name, opts) : '');
  const logo = (size = 36) => (window.Icons ? Icons.logoSvg(size) : '');

  const greeting = () => {
    const h = new Date().getHours();
    return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  };
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const fmtDate = (iso) => {
    if (!iso) return '—';
    try { return new Date(iso).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' }); }
    catch { return iso; }
  };
  const fmtTime = (sec) => {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  function toast(message, ms = 2800) {
    let host = qs('.toast-host');
    if (!host) { host = document.createElement('div'); host.className = 'toast-host'; document.body.appendChild(host); }
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = message;
    host.appendChild(el);
    setTimeout(() => el.remove(), ms);
  }

  /* -------------------------------- shell ----------------------------- */
  const NAV = [
    { href: '/dashboard', label: 'Dashboard', icon: 'grid' },
    { href: '/practice', label: 'Practice', icon: 'target' },
    { href: '/offline', label: 'Offline', icon: 'download' },
    { href: '/mock', label: 'Mock Exam', icon: 'timer' },
    { href: '/leaderboard', label: 'Leaderboard', icon: 'trophy' },
    { href: '/upgrade', label: 'Premium', icon: 'star' },
  ];

  function renderChrome() {
    // favicon (data URI — no extra request)
    if (window.Icons) {
      const link = document.createElement('link');
      link.rel = 'icon'; link.type = 'image/svg+xml'; link.href = Icons.favicon();
      document.head.appendChild(link);
    }

    const path = location.pathname;
    const header = document.createElement('header');
    header.className = 'site-header';
    header.innerHTML = `
      <div class="wrap">
        <a class="brand" href="${isLoggedIn() ? '/dashboard' : '/'}" aria-label="AceUTME home">
          ${logo(36)}
          <span class="brand-word"><b>AceUTME</b><span>JAMB 2027</span></span>
        </a>
        <nav class="nav" id="mainNav">
          ${NAV.map((n) => `<a href="${n.href}" class="${path.startsWith(n.href) ? 'active' : ''}">${n.label}</a>`).join('')}
          ${isLoggedIn() ? `<a href="/settings" class="${path.startsWith('/settings') ? 'active' : ''}">Settings</a>` : ''}
        </nav>
        <div class="header-actions">
          <button class="icon-btn" id="themeBtn" title="Switch theme" aria-label="Switch theme">
            ${icon('moon')}
          </button>
          ${isLoggedIn() ? `
            <a class="btn btn-sm btn-ghost" href="/dashboard" title="Your points">
              <span class="num">⭐ ${user().score}</span>
            </a>
            <a class="btn btn-sm btn-white" href="/settings">${esc((user().name || 'Me').split(' ')[0])}</a>
          ` : `
            <a class="btn btn-sm btn-ghost" href="/login">Sign in</a>
            <a class="btn btn-sm btn-primary" href="/signup">Start free</a>
          `}
          <button class="icon-btn menu-toggle" id="menuToggle" aria-label="Open menu">${icon('menu')}</button>
        </div>
      </div>`;
    document.body.prepend(header);

    /* ------------------------------------------------------------------
       Bottom tab bar (phones only).
       A student on a bus holds the phone one-handed; the top nav needs a
       reach and a tap on a 9px label. This is the pattern Myschool and
       every Nigerian phone app use, and it is the single biggest thing
       missing from the mobile experience.
       ------------------------------------------------------------------ */
    const TAB_ITEMS = [
      { href: '/dashboard', label: 'Home', icon: 'grid' },
      { href: '/practice', label: 'Practice', icon: 'target' },
      { href: '/offline', label: 'Offline', icon: 'download' },
      { href: '/mock', label: 'Mock', icon: 'timer' },
      { href: '/leaderboard', label: 'Rank', icon: 'trophy' },
    ];
    const tabs = document.createElement('nav');
    tabs.className = 'tabbar';
    tabs.setAttribute('aria-label', 'Main navigation');
    tabs.innerHTML = TAB_ITEMS.map((t) => {
      const active = t.href === '/dashboard'
        ? path === '/dashboard'
        : path.startsWith(t.href);
      return `<a href="${t.href}" class="tab ${active ? 'on' : ''}">
        ${icon(t.icon)}<span>${t.label}</span>
      </a>`;
    }).join('');
    document.body.appendChild(tabs);
    document.body.classList.add('has-tabbar');

    // reflect current theme in the button
    const paintThemeBtn = () => {
      const btn = qs('#themeBtn');
      if (!btn) return;
      const mode = document.documentElement.getAttribute('data-theme');
      btn.innerHTML = icon(mode === 'dark' ? 'sun' : 'moon');
      btn.title = mode === 'dark' ? 'Light mode' : 'Dark mode';
    };
    paintThemeBtn();
    qs('#themeBtn')?.addEventListener('click', () => { toggleTheme(); paintThemeBtn(); });

    qs('#menuToggle')?.addEventListener('click', (e) => {
      e.stopPropagation();
      qs('#mainNav')?.classList.toggle('open');
    });
    document.addEventListener('click', (e) => {
      const nav = qs('#mainNav');
      if (nav?.classList.contains('open') && !e.target.closest('.nav') && !e.target.closest('#menuToggle')) {
        nav.classList.remove('open');
      }
    });

    const footer = document.createElement('footer');
    footer.className = 'site-footer';
    footer.innerHTML = `
      <div class="wrap">
        <div>
          <a class="brand" href="/" style="font-size:17px">${logo(32)}<span class="brand-word"><b>AceUTME</b><span>JAMB 2027</span></span></a>
          <p class="mt-1">Free JAMB UTME 2027 practice for Nigerian students. Real past questions, plain-English explanations, timed mocks.</p>
          <p class="tiny" style="color:var(--ink-3)">Not affiliated with JAMB. Built to help you prepare.</p>
        </div>
        <div class="row" style="align-items:flex-start;gap:56px">
          <div>
            <strong>Study</strong>
            <div class="mt-1"><a href="/practice">Practice</a><a href="/offline">Offline study</a><a href="/mock">Mock exam</a><a href="/leaderboard">Leaderboard</a></div>
          </div>
          <div>
            <strong>Account</strong>
            <div class="mt-1"><a href="/signup">Create account</a><a href="/login">Sign in</a><a href="/upgrade">Premium</a></div>
          </div>
        </div>
      </div>`;
    document.body.appendChild(footer);
  }

  /* -------------------------------- boot ------------------------------ */
  /**
   * Register the offline service worker, and make sure a stale one can never
   * pin an old build.
   *
   * The first version of our worker served HTML cache-first, which meant a
   * phone that had opened the site once kept that copy forever — new deploys
   * were invisible. The worker is fixed, but the broken one is still installed
   * on anyone who visited. So on every load we ask the browser to update, and
   * if the active worker has no reason to stay, we reload once to pick up the
   * new one.
   */
  const SW_RELOAD_KEY = 'aceutme.swReload';

  function registerOffline() {
    if (!('serviceWorker' in navigator)) return;
    window.addEventListener('load', async () => {
      try {
        const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });

        // ask the browser to check for a newer worker now
        reg.update?.().catch(() => {});

        // a worker waiting to take over on a page that loaded old HTML → reload
        if (reg.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' });

        navigator.serviceWorker.addEventListener('controllerchange', () => {
          if (sessionStorage.getItem(SW_RELOAD_KEY)) return;
          sessionStorage.setItem(SW_RELOAD_KEY, '1');
          location.reload();
        });
      } catch (e) {
        console.info('[offline] worker not registered:', e.message);
      }
    });
  }

  async function boot() {
    registerOffline();
    await loadMe();
    renderChrome();
    document.body.classList.add('js-ready');
  }

  return {
    api, boot, loadMe, user, isLoggedIn, logout, guard,
    toast, esc, qs, qsa, icon, logo, greeting, plural, fmtDate, fmtTime,
    toggleTheme, getTheme, applyTheme,
  };
})();
