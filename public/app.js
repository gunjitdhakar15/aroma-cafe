/* =========================================================
   Eraya — QR table ordering frontend
   ========================================================= */
(() => {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = (n) => `${state.boot ? state.boot.config.currency : '₹'}${Number(n || 0).toLocaleString('en-IN')}`;
  const fmtTime = (iso) => new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
  const elapsed = (iso) => {
    const mins = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
    return mins < 1 ? 'just now' : `${mins} min ago`;
  };

  function readStorageJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function writeStorageJson(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (_) {}
  }

  const normalizeTable = (value) => {
    const code = String(value || '').trim().toUpperCase();
    return /^[A-Z0-9-]{1,12}$/.test(code) ? code : '';
  };

  function currentMenuTable() {
    if (location.pathname !== '/') return '';
    return normalizeTable(new URLSearchParams(location.search).get('table'));
  }

  function loadCartsMap() {
    const raw = readStorageJson('eraya_carts', null);
    const map = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    const legacy = readStorageJson('eraya_cart', null);
    if (Array.isArray(legacy) && legacy.length) {
      const target = normalizeTable(localStorage.getItem('eraya_table')) || 'T01';
      if (!Array.isArray(map[target]) || !map[target].length) map[target] = legacy;
      writeStorageJson('eraya_carts', map);
      localStorage.removeItem('eraya_cart');
    }
    return map;
  }

  function loadPrefsMap() {
    const raw = readStorageJson('eraya_table_prefs', null);
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  }

  function loadTableOrdersCache() {
    const raw = readStorageJson('eraya_table_orders', null);
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  }

  const initialTable = normalizeTable(new URLSearchParams(location.search).get('table'))
    || normalizeTable(localStorage.getItem('eraya_table'))
    || 'T01';
  const initialCarts = loadCartsMap();
  const initialPrefs = loadPrefsMap();
  const initialTableOrdersMap = loadTableOrdersCache();
  const initialMyOrders = readStorageJson('eraya_orders', []);

  const state = {
    boot: null,
    table: initialTable,
    cartsByTable: initialCarts,
    prefsByTable: initialPrefs,
    tableOrdersByTable: initialTableOrdersMap,
    cart: Array.isArray(initialCarts[initialTable]) ? initialCarts[initialTable] : [],
    tableOrders: Array.isArray(initialTableOrdersMap[initialTable]) ? initialTableOrdersMap[initialTable] : [],
    activeOrderId: localStorage.getItem('eraya_order') || null,
    myOrders: Array.isArray(initialMyOrders) ? initialMyOrders : [],
    activeOrder: null,
    expandedTicketIds: new Set(),
    orders: [],
    bells: [],
    category: 'all',
    filter: 'all',
    maxPrice: null,
    search: '',
    spotlightIndex: 0,
    modalTab: 'details',
    openGroups: new Set(['hot-beverages-group']),
    closedSubs: new Set(),
    boardTab: 'active',
    modalItem: null,
    modalSelections: {},
    modalQty: 1,
    modalNotes: '',
    fulfillment: (initialPrefs[initialTable] && initialPrefs[initialTable].fulfillment) === 'counter' ? 'counter' : 'table',
    paymentMethod: (initialPrefs[initialTable] && initialPrefs[initialTable].paymentMethod) === 'online' ? 'online' : 'counter',
    customerName: (initialPrefs[initialTable] && typeof initialPrefs[initialTable].customerName === 'string') ? initialPrefs[initialTable].customerName : '',
    soundOn: true,
    speechOn: false,
    live: false,
    organizer: false,
    tableLocked: false,
  };

  // ---------- API ----------
  async function api(url, opts = {}) {
    const res = await fetch(url, {
      headers: { 'Content-Type': 'application/json' },
      ...opts,
    });
    let data = {};
    try { data = await res.json(); } catch (_) {}
    if (!res.ok) throw new Error(data.error || 'Something went wrong. Please try again.');
    return data;
  }

  function toast(message, kind = '') {
    const root = $('#toast-root');
    const node = document.createElement('div');
    node.className = `toast ${kind}`;
    node.textContent = message;
    root.appendChild(node);
    setTimeout(() => {
      node.style.opacity = '0';
      node.style.transform = 'translateY(-6px)';
      node.style.transition = 'all .2s';
      setTimeout(() => node.remove(), 220);
    }, 3400);
  }

  function saveCart() {
    if (state.cart.length) state.cartsByTable[state.table] = state.cart;
    else delete state.cartsByTable[state.table];
    writeStorageJson('eraya_carts', state.cartsByTable);
    renderCartBar();
    syncMenuCartControls();
  }

  function saveTablePrefs() {
    const prefs = {
      fulfillment: state.fulfillment === 'counter' ? 'counter' : 'table',
      paymentMethod: state.paymentMethod === 'online' ? 'online' : 'counter',
      customerName: String(state.customerName || '').slice(0, 60),
    };
    if (prefs.fulfillment === 'table' && prefs.paymentMethod === 'counter' && !prefs.customerName) {
      delete state.prefsByTable[state.table];
    } else {
      state.prefsByTable[state.table] = prefs;
    }
    writeStorageJson('eraya_table_prefs', state.prefsByTable);
  }

  function saveTableOrdersCache(table, orders) {
    if (orders.length) state.tableOrdersByTable[table] = orders;
    else delete state.tableOrdersByTable[table];
    writeStorageJson('eraya_table_orders', state.tableOrdersByTable);
  }

  function tableCartCount(table) {
    const lines = state.cartsByTable[table];
    return Array.isArray(lines) ? lines.reduce((n, c) => n + (c.quantity || 0), 0) : 0;
  }

  function activateTable(rawTable) {
    const code = normalizeTable(rawTable) || (state.boot && state.boot.tables && state.boot.tables[0]) || 'T01';
    state.table = code;
    try { localStorage.setItem('eraya_table', code); } catch (_) {}
    state.cart = Array.isArray(state.cartsByTable[code]) ? state.cartsByTable[code] : [];
    const prefs = state.prefsByTable[code] || {};
    state.fulfillment = prefs.fulfillment === 'counter' ? 'counter' : 'table';
    const onlineEnabled = Boolean(state.boot && state.boot.payments && state.boot.payments.enabled);
    state.paymentMethod = prefs.paymentMethod === 'online' && onlineEnabled ? 'online' : 'counter';
    state.customerName = typeof prefs.customerName === 'string' ? prefs.customerName : '';
    state.tableOrders = Array.isArray(state.tableOrdersByTable[code]) ? state.tableOrdersByTable[code] : [];
    return code;
  }

  const CATEGORY_GROUPS = [
    { id: 'group:hot', name: 'Hot Drinks', icon: 'coffee', cats: ['hot-beverages', 'tea'] },
    { id: 'group:cold', name: 'Cold Drinks', icon: 'cold', cats: ['cold-beverages', 'refreshers', 'mocktails', 'shakes'] },
    { id: 'group:bites', name: 'Bites', icon: 'fries', cats: ['starters', 'garlic-bread', 'special-menu'] },
    { id: 'group:mains', name: 'Mains', icon: 'pizza', cats: ['pizza', 'sandwiches', 'burgers', 'pasta'] },
  ];

  function categoryMatches(itemCategory, selected) {
    if (!selected || selected === 'all') return true;
    const grp = CATEGORY_GROUPS.find((g) => g.id === selected);
    return grp ? grp.cats.includes(itemCategory) : itemCategory === selected;
  }

  function activeGroupTabId(selected) {
    if (!selected || selected === 'all') return 'all';
    if (selected.startsWith('group:')) return selected;
    const grp = CATEGORY_GROUPS.find((g) => g.cats.includes(selected));
    return grp ? grp.id : 'all';
  }

  function orderSortDesc(a, b) {
    return String(b.createdAt || b.at || '').localeCompare(String(a.createdAt || a.at || ''))
      || (b.tokenNumber || 0) - (a.tokenNumber || 0);
  }

  function currentHomeTickets() {
    const map = new Map();
    const tableList = Array.isArray(state.tableOrdersByTable[state.table]) ? state.tableOrdersByTable[state.table] : [];
    for (const o of tableList) {
      map.set(o.id, { id: o.id, tokenLabel: o.tokenLabel, table: o.table, status: o.status, createdAt: o.createdAt || '' });
    }
    for (const o of state.myOrders) {
      if (!map.has(o.id)) {
        map.set(o.id, { id: o.id, tokenLabel: o.tokenLabel, table: o.table, status: o.status || '', createdAt: o.at || '' });
      }
    }
    return [...map.values()].sort(orderSortDesc);
  }

  function activeOrderIdForCurrentContext() {
    if (currentMenuTable()) {
      const liveForTable = state.tableOrders.find((o) => !['served', 'cancelled'].includes(o.status)) || state.tableOrders[0];
      if (liveForTable) return liveForTable.id;
      const localForTable = state.myOrders.find((o) => o.table === state.table);
      return localForTable ? localForTable.id : null;
    }
    if (location.pathname.startsWith('/track/')) return state.activeOrderId;
    const homeList = currentHomeTickets();
    const activeHome = homeList.find((o) => o.status && !['served', 'cancelled'].includes(o.status)) || homeList[0];
    return activeHome ? activeHome.id : state.activeOrderId;
  }

  function currentTicketCountForContext() {
    if (currentMenuTable()) {
      const ids = new Set(state.tableOrders.map((o) => o.id));
      state.myOrders.filter((o) => o.table === state.table).forEach((o) => ids.add(o.id));
      return ids.size;
    }
    if (location.pathname.startsWith('/track/') && state.activeOrder) {
      const tableList = state.tableOrdersByTable[state.activeOrder.table] || [];
      const ids = new Set([state.activeOrder.id, ...tableList.map((o) => o.id)]);
      return ids.size;
    }
    const homeCount = currentHomeTickets().length;
    return homeCount || (state.activeOrderId ? 1 : 0);
  }

  function renderMenuTokenStrip() {
    const slot = $('#menu-token-strip');
    if (!slot) return;
    const list = state.tableOrders;
    const html = list.length ? `
      <div class="menu-token-strip">
        <span class="mts-label">${icon('token', 14)} ${esc(state.table)} ${list.length === 1 ? 'ticket' : 'tickets'}</span>
        <div class="mts-list">
          ${list.map((o) => `
            <a class="token-chip mts-chip" href="/track/${encodeURIComponent(o.id)}" data-link>
              <span class="mts-dot status-${esc(o.status)}"></span>
              ${esc(o.tokenLabel)} · ${esc(LABELS[o.status] || o.status)}
            </a>`).join('')}
        </div>
      </div>` : '';
    if (slot._html !== html) {
      slot.innerHTML = html;
      slot._html = html;
    }
  }

  function homeTicketsHtml() {
    const list = currentHomeTickets();
    const ticketId = activeOrderIdForCurrentContext();
    const btnHtml = ticketId
      ? `<a class="btn btn-dark btn-lg btn-block" id="home-ticket-btn" href="/track/${encodeURIComponent(ticketId)}" data-link>${icon('token', 18)} ${list.length > 1 ? `My tickets (${list.length})` : 'My ticket'}</a>`
      : '';
    const chipsHtml = list.length ? `
      <div class="home-tokens">
        <span class="th-label">Your tickets</span>
        <div class="th-list">
          ${list.slice(0, 6).map((o) => `
            <a class="token-chip" href="/track/${encodeURIComponent(o.id)}" data-link>
              ${o.status ? `<span class="mts-dot status-${esc(o.status)}"></span>` : ''}${esc(o.tokenLabel)} · ${esc(o.table)}
            </a>`).join('')}
        </div>
      </div>` : '';
    return { btnHtml, chipsHtml };
  }

  function syncHomeTicketUI() {
    const slot = $('#home-ticket-slot');
    const chipsSlot = $('#home-tokens-slot');
    if (!slot && !chipsSlot) return;
    const { btnHtml, chipsHtml } = homeTicketsHtml();
    if (slot && slot._html !== btnHtml) { slot.innerHTML = btnHtml; slot._html = btnHtml; }
    if (chipsSlot && chipsSlot._html !== chipsHtml) { chipsSlot.innerHTML = chipsHtml; chipsSlot._html = chipsHtml; }
  }

  function syncTokenLinks() {
    const targetId = activeOrderIdForCurrentContext();
    const topNav = $('#topbar .nav');
    if (topNav && !state.organizer) {
      const path = location.pathname;
      const existing = topNav.querySelector('.nav-token-link');
      if (targetId) {
        const href = `/track/${encodeURIComponent(targetId)}`;
        if (existing) {
          existing.setAttribute('href', href);
          existing.classList.toggle('active', path.startsWith('/track/'));
        } else {
          renderTopbar();
        }
      } else if (existing) {
        existing.remove();
      }
    }
    const badge = $('#bn-ticket-badge');
    if (badge) {
      const cnt = currentTicketCountForContext();
      badge.textContent = String(cnt);
      badge.classList.toggle('hidden', cnt === 0);
    }
  }

  async function loadTableOrders(rawTable = state.table) {
    const table = normalizeTable(rawTable);
    if (!table) return [];
    if (currentMenuTable() === table) renderMenuTokenStrip();
    try {
      const { orders } = await api(`/api/table-orders?table=${encodeURIComponent(table)}`);
      const list = Array.isArray(orders) ? orders : [];
      saveTableOrdersCache(table, list);
      if (state.table === table) state.tableOrders = list;
      if (currentMenuTable() === table) {
        renderMenuTokenStrip();
        syncTokenLinks();
      } else if (location.pathname === '/' && !currentMenuTable()) {
        syncHomeTicketUI();
        syncTokenLinks();
      } else if (location.pathname.startsWith('/track/') && state.activeOrder && state.activeOrder.table === table) {
        paintTicketStack();
        syncTokenLinks();
      }
      return list;
    } catch (_) {
      return Array.isArray(state.tableOrdersByTable[table]) ? state.tableOrdersByTable[table] : [];
    }
  }

  function cartCount() { return state.cart.reduce((n, c) => n + c.quantity, 0); }
  function cartTotal() { return state.cart.reduce((n, c) => n + c.unitPrice * c.quantity, 0); }

  function findItem(id) { return state.boot.items.find((i) => i.id === id); }

  function computeUnitPrice(item, selections) {
    let price = item.price;
    for (const group of item.options || []) {
      const raw = selections[group.id];
      const ids = Array.isArray(raw) ? raw : raw ? [raw] : [];
      for (const id of ids) {
        const opt = group.options.find((o) => o.id === id);
        if (opt) price += opt.price;
      }
    }
    return price;
  }

  function defaultSelections(item) {
    const sel = {};
    for (const group of item.options || []) {
      if (!group.required) continue;
      sel[group.id] = group.multiple ? [] : group.options[0].id;
    }
    return sel;
  }

  function selectionsSummary(cartLine) {
    return (cartLine.options || []).map((o) => o.label).join(' · ');
  }

  function addToCart(item, selections, quantity, notes) {
    const options = [];
    for (const group of item.options || []) {
      const raw = selections[group.id];
      const ids = Array.isArray(raw) ? raw : raw ? [raw] : [];
      for (const id of ids) {
        const opt = group.options.find((o) => o.id === id);
        if (opt) options.push({ group: group.name, label: opt.label, price: opt.price });
      }
    }
    const unitPrice = item.price + options.reduce((n, o) => n + o.price, 0);
    const signature = JSON.stringify({ itemId: item.id, options, notes });
    const existing = state.cart.find((c) => c.signature === signature);
    if (existing) existing.quantity = Math.min(20, existing.quantity + quantity);
    else state.cart.push({
      uid: Math.random().toString(36).slice(2, 9),
      signature, itemId: item.id, name: item.name, icon: item.icon, tint: item.tint,
      unitPrice, quantity, options, selections: structuredClone(selections), notes,
    });
    saveCart();
  }

  // ---------- Sound ----------
  let audioCtx = null;
  function playChime() {
    if (!state.soundOn) return;
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      [660, 880].forEach((freq, i) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        const start = audioCtx.currentTime + i * 0.16;
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.18, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.45);
        osc.connect(gain).connect(audioCtx.destination);
        osc.start(start);
        osc.stop(start + 0.5);
      });
    } catch (_) {}
  }

  function speak(text) {
    if (!state.speechOn || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.rate = 0.95;
      window.speechSynthesis.speak(u);
    } catch (_) {}
  }

  // ---------- Routing ----------
  function route() {
    const path = location.pathname;
    closeModal();
    closeDrawer();
    if (path.startsWith('/reception')) {
      return state.organizer ? renderReception() : renderLoginGate('/reception');
    }
    if (path.startsWith('/qrcodes')) {
      return state.organizer ? renderQrPage() : renderLoginGate('/qrcodes');
    }
    if (path.startsWith('/track/')) {
      state.activeOrderId = decodeURIComponent(path.slice('/track/'.length));
      localStorage.setItem('eraya_order', state.activeOrderId);
      return renderTicket();
    }
    const qTable = new URLSearchParams(location.search).get('table');
    if (qTable) {
      const code = normalizeTable(qTable);
      if (code) {
        activateTable(code);
        state.tableLocked = true;
        renderMenu();
        loadTableOrders(code);
        return;
      }
    }
    state.tableLocked = false;
    return renderHome();
  }

  function navigate(path, replace = false) {
    if (replace) history.replaceState({}, '', path);
    else history.pushState({}, '', path);
    window.scrollTo({ top: 0, behavior: 'instant' });
    route();
    renderTopbar();
    renderBottomNav();
    const tag = socketTag();
    if (state.socketTag !== tag) {
      state.socketTag = tag;
      connectEvents();
    }
  }

  function socketTag() {
    const path = location.pathname;
    if (state.organizer && (path.startsWith('/reception') || path.startsWith('/qrcodes'))) return 'organizer';
    if (path.startsWith('/track/')) {
      const tbl = state.activeOrder && state.activeOrder.table ? state.activeOrder.table : '';
      return `track:${state.activeOrderId || ''}:${tbl}`;
    }
    if (currentMenuTable()) return `table:${state.table}`;
    return `order:${state.activeOrderId || ''}`;
  }

  function renderTopbar() {
    const path = location.pathname;
    const isHome = path === '/' && !currentMenuTable();
    const tokenId = activeOrderIdForCurrentContext();
    const cfg = state.boot.config;
    $('#topbar').innerHTML = `
      <div class="container topbar-inner">
        <a class="brand" href="${isHome ? '/' : `/?table=${encodeURIComponent(state.table)}`}" data-link>
          <div class="brand-mark"><img src="/eraya-logo.png" alt="${esc(cfg.cafeName)} logo" /></div>
          <div>
            <div class="brand-name">${esc(cfg.cafeName)}</div>
            <div class="brand-tag">${esc(cfg.cafeSubtitle || cfg.tagline)}</div>
          </div>
        </a>
        ${(tokenId && !state.organizer) || (state.organizer && !isHome) ? `
        <nav class="nav">
          ${tokenId && !state.organizer ? `<a class="nav-link nav-token-link ${path.startsWith('/track/') ? 'active' : ''}" href="/track/${encodeURIComponent(tokenId)}" data-link>${icon('token', 16)} <span class="nav-text">My ticket</span></a>` : ''}
          ${state.organizer ? `
            <a class="nav-link ${path.startsWith('/reception') ? 'active' : ''}" href="/reception" data-link>${icon('reception', 16)} <span class="nav-text">Reception</span></a>
            <a class="nav-link ${path.startsWith('/qrcodes') ? 'active' : ''}" href="/qrcodes" data-link>${icon('qr', 16)} <span class="nav-text">Table QR</span></a>
            <button class="nav-link" id="signout-btn" type="button" title="Sign out" aria-label="Sign out">${icon('logout', 16)}</button>` : ''}
        </nav>` : ''}
      </div>`;
    const out = $('#signout-btn');
    if (out) out.addEventListener('click', async () => {
      await api('/api/auth/logout', { method: 'POST', body: '{}' }).catch(() => {});
      state.organizer = false;
      navigate('/');
      toast('Signed out');
    });
  }

  // ---------- Home & organizer login ----------
  function loginFormHtml(redirectTo, showBack = false) {
    return `
      <form class="login-form" id="login-form" data-redirect="${esc(redirectTo)}">
        <label class="field-label" for="login-email">Email</label>
        <input class="text-input" id="login-email" type="email" autocomplete="username" required placeholder="organizer@eraya.cafe" />
        <label class="field-label" for="login-pass" style="margin-top:12px">Password</label>
        <input class="text-input" id="login-pass" type="password" autocomplete="current-password" required placeholder="••••••••" />
        <p class="login-error" id="login-error"></p>
        <button class="btn btn-dark btn-lg btn-block" type="submit" style="margin-top:12px">${icon('arrow', 16)} Sign in</button>
        ${state.boot.demoLogin ? `<button class="btn btn-ghost btn-block" id="quick-login" type="button" style="margin-top:8px">${icon('sparkle', 15)} Quick demo login</button>` : ''}
        ${showBack ? '<button class="btn btn-ghost btn-block" id="login-back" type="button" style="margin-top:8px">Back</button>' : ''}
      </form>`;
  }

  function bindLoginForm(redirectTo, onBack) {
    const form = $('#login-form');
    if (!form) return;
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const err = $('#login-error');
      err.textContent = '';
      const btn = form.querySelector('[type="submit"]');
      btn.disabled = true;
      try {
        await api('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email: $('#login-email').value, password: $('#login-pass').value }),
        });
        state.organizer = true;
        navigate(redirectTo);
        toast('Signed in', 'success');
      } catch (ex) {
        err.textContent = ex.message;
        btn.disabled = false;
      }
    });
    const back = $('#login-back');
    if (back && onBack) back.addEventListener('click', onBack);
    const quick = $('#quick-login');
    if (quick) quick.addEventListener('click', () => {
      $('#login-email').value = state.boot.demoLogin.email;
      $('#login-pass').value = state.boot.demoLogin.password;
      setTimeout(() => form.requestSubmit(), 180);
    });
  }

  function renderHome() {
    $('#cart-bar').innerHTML = '';
    const cfg = state.boot.config;
    const title = cfg.cafeSubtitle ? `${esc(cfg.cafeName)} ${esc(cfg.cafeSubtitle)}` : esc(cfg.cafeName);
    const savedCartQty = tableCartCount(state.table);
    const { btnHtml, chipsHtml } = homeTicketsHtml();
    $('#view').innerHTML = `
      <div class="home-wrap">
        <div class="home-card" id="home-card">
          <div class="home-logo"><img src="/eraya-logo.png" alt="${title}" /></div>
          <span class="eyebrow" style="margin-top:16px">${icon('bamboo', 14)} ${esc(cfg.greeting)}</span>
          <h1 class="home-title">${esc(cfg.cafeName)}</h1>
          <p class="home-tag">${esc(cfg.tagline)}${cfg.address ? ` · ${esc(cfg.address)}` : ''}</p>
          <div class="home-actions">
            <button class="btn btn-primary btn-lg btn-block" id="home-customer" type="button">${icon('menu', 18)} Continue as customer</button>
            <div id="home-ticket-slot">${btnHtml}</div>
            <button class="btn btn-ghost btn-lg btn-block" id="home-organizer" type="button">${icon('reception', 18)} Staff login</button>
            ${state.organizer ? '<a class="btn btn-dark btn-block" href="/reception" data-link>Open reception</a>' : ''}
          </div>
          ${savedCartQty > 0 ? `<p class="home-table-note">Saved cart on <b>${esc(state.table)}</b> (${savedCartQty} item${savedCartQty > 1 ? 's' : ''})</p>` : ''}
          <div id="home-tokens-slot" style="width:100%">${chipsHtml}</div>
          ${cfg.instagram ? `<a class="ig-link" href="${esc(cfg.instagram)}" target="_blank" rel="noopener noreferrer">${icon('instagram', 15)} ${esc(cfg.instagramHandle || 'Instagram')}</a>` : ''}
        </div>
      </div>`;
    const tSlot = $('#home-ticket-slot');
    if (tSlot) tSlot._html = btnHtml;
    const cSlot = $('#home-tokens-slot');
    if (cSlot) cSlot._html = chipsHtml;
    loadTableOrders(state.table);
    $('#home-customer').addEventListener('click', () => {
      state.pickedTable = state.boot.tables.includes(state.table) ? state.table : (state.boot.tables[0] || 'T01');
      $('#home-card').innerHTML = `
        <div class="home-logo sm"><img src="/eraya-logo.png" alt="${title}" /></div>
        <h1 class="home-title" style="font-size:36px">Your table</h1>
        <p class="home-tag">Choose where you're seated</p>
        <div class="table-picker" id="table-picker">
          ${state.boot.tables.map((t) => {
            const qty = tableCartCount(t);
            return `<button class="table-choice ${t === state.pickedTable ? 'selected' : ''}" data-table="${esc(t)}" type="button">${esc(t)}${qty > 0 ? `<span class="tc-badge" aria-label="${qty} saved items">${qty}</span>` : ''}</button>`;
          }).join('')}
        </div>
        <button class="btn btn-primary btn-lg btn-block" id="table-next" type="button" style="margin-top:18px">Next ${icon('arrow', 16)}</button>
        <button class="btn btn-ghost btn-block" id="home-back" type="button" style="margin-top:8px">Back</button>`;
      $('#table-picker').querySelectorAll('[data-table]').forEach((b) => b.addEventListener('click', () => {
        state.pickedTable = b.dataset.table;
        $('#table-picker').querySelectorAll('[data-table]').forEach((x) => x.classList.toggle('selected', x === b));
      }));
      $('#table-next').addEventListener('click', () => navigate(`/?table=${encodeURIComponent(state.pickedTable)}`));
      $('#home-back').addEventListener('click', renderHome);
    });
    $('#home-organizer').addEventListener('click', () => {
      $('#home-card').innerHTML = `
        <div class="home-logo sm"><img src="/eraya-logo.png" alt="${title}" /></div>
        <h1 class="home-title" style="font-size:36px">${esc(cfg.cafeName)}</h1>
        <p class="home-tag">Staff login</p>
        ${loginFormHtml('/reception', true)}`;
      bindLoginForm('/reception', renderHome);
      renderBottomNav();
    });
    renderBottomNav();
  }

  function renderLoginGate(redirectTo) {
    $('#cart-bar').innerHTML = '';
    const cfg = state.boot.config;
    $('#view').innerHTML = `
      <div class="home-wrap">
        <div class="home-card">
          <div class="home-logo sm"><img src="/eraya-logo.png" alt="${esc(cfg.cafeName)}" /></div>
          <h1 class="home-title" style="font-size:36px">${esc(cfg.cafeName)}</h1>
          <p class="home-tag">Staff login</p>
          ${loginFormHtml(redirectTo)}
        </div>
      </div>`;
    bindLoginForm(redirectTo);
  }

  // ---------- Featured / Category-based Spotlight helpers ----------
  let spotlightSwapTimer = null;

  function spotlightItems() {
    if (!state.boot) return [];
    const allItems = state.boot.items || [];
    if (state.category === 'all') {
      return allItems.filter((i) => i.featured && i.image);
    }
    const catItems = allItems
      .filter((i) => categoryMatches(i.category, state.category))
      .slice()
      .sort((a, b) => (b.featured ? 1 : 0) - (a.featured ? 1 : 0) || (b.image ? 1 : 0) - (a.image ? 1 : 0));
    if (catItems.length) return catItems;
    const askItems = ((state.boot.config && state.boot.config.askAtCounter) || [])
      .filter((i) => categoryMatches(i.category, state.category))
      .map((i) => ({ ...i, _ask: true, tags: ['Pasta'] }));
    return askItems;
  }

  function spotlightKickerText() {
    if (state.category === 'all') return "Chef's Spotlight";
    const name = categoryNameFor(state.category);
    return name ? `${name} Spotlight` : "Chef's Spotlight";
  }

  function shortSpotlightName(item) {
    if (item.id === 'eraya-special-garden-harvest') return 'Garden Harvest';
    if (item.id === 'special-kesar-chai') return 'Kesar Chai';
    return item.name
      .replace(/\s+Pizza$/i, '')
      .replace(/\s+Mojito$/i, '')
      .replace(/\s+Sandwich$/i, '')
      .replace(/\s+Burger$/i, '')
      .replace(/\s+Pasta$/i, '')
      .replace(/^Special Cup Of\s+/i, '');
  }

  function spotlightArcDotX(idx, total) {
    if (total <= 1) return 300;
    return 80 + (idx / (total - 1)) * 440;
  }

  function spotlightArcDotY(idx, total) {
    if (total <= 1) return 18;
    const t = idx / (total - 1);
    return (1 - t) * (1 - t) * 40 + 2 * (1 - t) * t * -4 + t * t * 40;
  }

  function categoryNameFor(id) {
    const grp = CATEGORY_GROUPS.find((g) => g.id === id);
    if (grp) return grp.name;
    const c = (state.boot && state.boot.categories || []).find((x) => x.id === id);
    return c ? c.name : '';
  }

  function spotlightMediaHtml(item) {
    return item.image
      ? `<img class="sp-photo" src="${esc(item.image)}" alt="${esc(item.name)}" />`
      : `<div class="sp-icon-ring tint-${esc(item.tint || 'bamboo')}">${icon(item.icon, 92)}</div>`;
  }

  function spotlightTagsHtml(item) {
    const cat = categoryNameFor(item.category);
    if (item._ask) {
      return `
        <span class="sp-tag accent">${icon('leaf', 12)} Order at counter</span>
        ${cat ? `<span class="sp-tag">${esc(cat)}</span>` : ''}`;
    }
    const special = (item.tags || []).some((t) => /special|bestseller/i.test(t));
    const hotCold = (item.tags || []).find((t) => /hot|cold/i.test(t));
    return `
      ${special ? `<span class="sp-tag accent">${icon('star', 12)} Signature</span>` : ''}
      ${hotCold ? `<span class="sp-tag">${icon(/cold/i.test(hotCold) ? 'snow' : 'flame', 12)} ${esc(hotCold)}</span>` : ''}
      ${cat ? `<span class="sp-tag">${esc(cat)}</span>` : ''}`;
  }

  function spotlightSideMediaHtml(item) {
    return item.image
      ? `<img src="${esc(item.image)}" alt="${esc(item.name)}" />`
      : `<div class="sp-icon-ring tint-${esc(item.tint || 'bamboo')}">${icon(item.icon, 42)}</div>`;
  }

  function applySpotlightContent(item, list) {
    const hasOpts = !item._ask && (item.options || []).length > 0;
    const prevItem = list[(state.spotlightIndex - 1 + list.length) % list.length];
    const nextItem = list[(state.spotlightIndex + 1) % list.length];
    const hasMultiple = list.length > 1;

    const prevSide = $('#sp-side-prev');
    const nextSide = $('#sp-side-next');
    if (prevSide) {
      prevSide.classList.toggle('hidden', !hasMultiple);
      prevSide.setAttribute('aria-label', `Previous: ${prevItem.name}`);
      const pm = prevSide.querySelector('.sp-side-media');
      if (pm) pm.innerHTML = spotlightSideMediaHtml(prevItem);
    }
    if (nextSide) {
      nextSide.classList.toggle('hidden', !hasMultiple);
      nextSide.setAttribute('aria-label', `Next: ${nextItem.name}`);
      const nm = nextSide.querySelector('.sp-side-media');
      if (nm) nm.innerHTML = spotlightSideMediaHtml(nextItem);
    }

    const dot = $('#sp-arc-dot');
    if (dot) {
      const dx = spotlightArcDotX(state.spotlightIndex, list.length);
      const dy = spotlightArcDotY(state.spotlightIndex, list.length);
      dot.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
    }
    const counter = $('#sp-counter');
    if (counter) counter.textContent = `${state.spotlightIndex + 1} / ${list.length}`;
    const kicker = $('#sp-kicker-text');
    if (kicker) kicker.textContent = spotlightKickerText();
    const tags = $('#sp-tags');
    if (tags) tags.innerHTML = spotlightTagsHtml(item);
    const title = $('#sp-title');
    if (title) title.textContent = item.name;
    const desc = $('#sp-desc');
    if (desc) desc.textContent = item.description;
    const price = $('#sp-price');
    if (price) price.textContent = item._ask ? 'Ask price' : money(item.price);
    const hint = $('#sp-price-hint');
    if (hint) hint.textContent = item._ask ? 'Ask our staff at the counter' : (hasOpts ? 'Customizable sizes & add-ons' : 'Ready to order');

    const addBtn = $('#sp-add');
    if (addBtn) {
      addBtn.dataset.spAdd = item._ask ? '' : item.id;
      addBtn.dataset.spAsk = item._ask ? item.name : '';
      addBtn.innerHTML = item._ask
        ? `${icon('bell', 16)} Ask staff`
        : `${icon('plus', 16)} ${hasOpts ? 'Choose & Add' : 'Add to order'}`;
    }
    const openBtn = $('#sp-open');
    if (openBtn) {
      openBtn.classList.toggle('hidden', Boolean(item._ask));
      if (!item._ask) {
        openBtn.dataset.spOpen = item.id;
        openBtn.textContent = hasOpts ? 'Customize' : 'View details';
      }
    }
    const card = $('#spotlight-card');
    if (card) {
      card.querySelectorAll('[data-sp-idx]').forEach((b) => {
        const active = Number(b.dataset.spIdx) === state.spotlightIndex;
        b.classList.toggle('active', active);
        if (active) b.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
      });
    }
  }

  function renderSpotlightSection() {
    const list = spotlightItems();
    if (!list.length) return '';
    if (state.spotlightIndex >= list.length) state.spotlightIndex = 0;
    const item = list[state.spotlightIndex];
    const prevItem = list[(state.spotlightIndex - 1 + list.length) % list.length];
    const nextItem = list[(state.spotlightIndex + 1) % list.length];
    const hasMultiple = list.length > 1;
    const dotX = spotlightArcDotX(state.spotlightIndex, list.length);
    const dotY = spotlightArcDotY(state.spotlightIndex, list.length);
    const hasOpts = !item._ask && (item.options || []).length > 0;
    return `
      <section class="container spotlight-wrap">
        <div class="spotlight-card" id="spotlight-card">
          <svg class="sp-arc" viewBox="0 0 600 48" fill="none" aria-hidden="true">
            <path d="M 80 40 Q 300 -4 520 40" stroke="rgba(231,195,141,0.34)" stroke-width="1.5" stroke-dasharray="4 5"/>
            <g id="sp-arc-dot" class="sp-arc-dot" style="transform: translate(${dotX.toFixed(1)}px, ${dotY.toFixed(1)}px)">
              <circle cx="0" cy="0" r="5" fill="#F2CC92"/>
            </g>
          </svg>
          <div class="sp-top">
            <span class="sp-kicker">${icon('sparkle', 13)} <span id="sp-kicker-text">${esc(spotlightKickerText())}</span></span>
            <div class="sp-controls">
              <span class="sp-counter" id="sp-counter">${state.spotlightIndex + 1} / ${list.length}</span>
            </div>
          </div>
          <div class="sp-body">
            <div class="sp-info" id="sp-info">
              <div class="sp-tags" id="sp-tags">${spotlightTagsHtml(item)}</div>
              <h2 class="sp-title" id="sp-title">${esc(item.name)}</h2>
              <p class="sp-desc" id="sp-desc">${esc(item.description)}</p>
              <div class="sp-price-row">
                <span class="sp-price" id="sp-price">${item._ask ? 'Ask price' : money(item.price)}</span>
                <span class="sp-price-hint" id="sp-price-hint">${item._ask ? 'Ask our staff at the counter' : (hasOpts ? 'Customizable sizes & add-ons' : 'Ready to order')}</span>
              </div>
              <div class="sp-actions">
                <button class="btn btn-primary" id="sp-add" type="button" data-sp-add="${item._ask ? '' : esc(item.id)}" data-sp-ask="${item._ask ? esc(item.name) : ''}">${item._ask ? `${icon('bell', 16)} Ask staff` : `${icon('plus', 16)} ${hasOpts ? 'Choose & Add' : 'Add to order'}`}</button>
                <button class="btn sp-ghost-btn ${item._ask ? 'hidden' : ''}" id="sp-open" type="button" data-sp-open="${item._ask ? '' : esc(item.id)}">${hasOpts ? 'Customize' : 'View details'}</button>
              </div>
            </div>
            <div class="sp-visual">
              <div class="sp-stage">
                <button class="sp-side prev ${hasMultiple ? '' : 'hidden'}" id="sp-side-prev" type="button" aria-label="Previous: ${esc(prevItem.name)}">
                  <span class="sp-side-media">${spotlightSideMediaHtml(prevItem)}</span>
                </button>
                <div class="sp-plate" id="sp-plate">
                  <div class="sp-media-slot" id="sp-media-slot">${spotlightMediaHtml(item)}</div>
                </div>
                <button class="sp-side next ${hasMultiple ? '' : 'hidden'}" id="sp-side-next" type="button" aria-label="Next: ${esc(nextItem.name)}">
                  <span class="sp-side-media">${spotlightSideMediaHtml(nextItem)}</span>
                </button>
              </div>
            </div>
          </div>
          <div class="sp-pills" id="sp-pills">
            ${list.map((it, idx) => `<button class="sp-pill ${idx === state.spotlightIndex ? 'active' : ''}" type="button" data-sp-idx="${idx}">${esc(shortSpotlightName(it))}</button>`).join('')}
          </div>
        </div>
      </section>`;
  }

  function updateSpotlight(nextIdx, explicitDir = null) {
    const list = spotlightItems();
    const card = $('#spotlight-card');
    if (!list.length || !card) return;
    const prevIdx = state.spotlightIndex;
    const targetIdx = (nextIdx + list.length) % list.length;
    const dir = explicitDir !== null ? explicitDir : (targetIdx >= prevIdx ? 1 : -1);
    state.spotlightIndex = targetIdx;
    const item = list[targetIdx];

    if (spotlightSwapTimer) clearTimeout(spotlightSwapTimer);
    const slot = $('#sp-media-slot');
    const plate = $('#sp-plate');
    const info = $('#sp-info');

    if (plate) {
      plate.classList.remove('glow-pulse');
      void plate.offsetWidth;
      plate.classList.add('glow-pulse');
    }
    if (slot) {
      slot.classList.remove('exit-next', 'exit-prev', 'enter-next', 'enter-prev');
      void slot.offsetWidth;
      slot.classList.add(dir >= 0 ? 'exit-next' : 'exit-prev');
      spotlightSwapTimer = setTimeout(() => {
        slot.innerHTML = spotlightMediaHtml(item);
        slot.classList.remove('exit-next', 'exit-prev');
        void slot.offsetWidth;
        slot.classList.add(dir >= 0 ? 'enter-next' : 'enter-prev');
      }, 150);
    }
    if (info) {
      info.classList.remove('sp-text-in');
      void info.offsetWidth;
      info.classList.add('sp-text-in');
    }
    applySpotlightContent(item, list);
  }

  function syncSpotlightForCategory() {
    const list = spotlightItems();
    const card = $('#spotlight-card');
    const pills = $('#sp-pills');
    if (!list.length || !card || !pills) return;
    const sig = list.map((it) => it.id).join('|');
    if (state.spotlightSig === sig && state.spotlightIndex === 0) return;
    state.spotlightSig = sig;
    state.spotlightIndex = 0;
    pills.innerHTML = list.map((it, idx) => `<button class="sp-pill ${idx === 0 ? 'active' : ''}" type="button" data-sp-idx="${idx}">${esc(shortSpotlightName(it))}</button>`).join('');
    updateSpotlight(0, 1);
  }

  function bindSpotlight() {
    const card = $('#spotlight-card');
    if (!card) return;
    $('#sp-side-prev').addEventListener('click', () => updateSpotlight(state.spotlightIndex - 1, -1));
    $('#sp-side-next').addEventListener('click', () => updateSpotlight(state.spotlightIndex + 1, 1));
    $('#sp-add').addEventListener('click', (e) => {
      const askName = e.currentTarget.dataset.spAsk;
      if (askName) return toast(`Ask our staff for ${askName} price`);
      quickChange(e.currentTarget.dataset.spAdd, 1);
    });
    $('#sp-open').addEventListener('click', (e) => {
      if (e.currentTarget.dataset.spOpen) openItemModal(e.currentTarget.dataset.spOpen);
    });
    $('#sp-pills').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-sp-idx]');
      if (!btn) return;
      const idx = Number(btn.dataset.spIdx);
      if (idx !== state.spotlightIndex) updateSpotlight(idx, idx > state.spotlightIndex ? 1 : -1);
    });
    let touchStartX = null;
    card.addEventListener('touchstart', (e) => {
      if (e.touches.length === 1) touchStartX = e.touches[0].clientX;
    }, { passive: true });
    card.addEventListener('touchend', (e) => {
      if (touchStartX === null || !e.changedTouches.length) return;
      const dx = e.changedTouches[0].clientX - touchStartX;
      touchStartX = null;
      if (Math.abs(dx) > 48) updateSpotlight(state.spotlightIndex + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
    }, { passive: true });
  }

  // ---------- Menu view ----------
  function renderMenu() {
    const cfg = state.boot.config;
    $('#view').innerHTML = `
      <div class="hero-band">
        <section class="hero container">
          <div class="hero-copy">
            <span class="eyebrow">${icon('bamboo', 14)} ${esc(cfg.cafeName)}${cfg.cafeSubtitle ? ` ${esc(cfg.cafeSubtitle)}` : ''} · Jaipur</span>
            <h1>Brewed slow, <em>served calmly.</em></h1>
            <p>Order from your table — we'll call your token.</p>
          </div>
          <div class="hero-card">
            <div class="hc-top">
              <div>
                <div class="hc-label">Table</div>
                <div class="hc-table">${esc(state.table)}</div>
              </div>
              <div class="hc-pill">${icon('leaf', 14)} Dine-in</div>
            </div>
            <div class="hc-bottom">
              <span>${icon('pin', 14)} ${esc(cfg.address)}${cfg.hours ? ` · ${esc(cfg.hours)}` : ''}</span>
              ${cfg.instagram ? `<a class="hc-ig" href="${esc(cfg.instagram)}" target="_blank" rel="noopener noreferrer">${icon('instagram', 14)} ${esc(cfg.instagramHandle || 'Instagram')}</a>` : ''}
            </div>
          </div>
        </section>
      </div>

      ${renderSpotlightSection()}

      <section class="container">
        <div class="menu-controls">
          <div class="search-row">
            <label class="search-box"><span>${icon('search', 17)}</span><input id="dish-search" type="search" placeholder="Search menu" value="${esc(state.search)}" /></label>
            <div class="filter-wrap" id="filter-wrap">
              <button class="btn btn-ghost filter-btn" id="filter-btn" type="button" aria-expanded="false" aria-controls="filter-popover">
                ${icon('filter', 16)} <span class="fb-label">Filter</span><span class="filter-badge hidden" id="filter-badge">0</span>
              </button>
              <div class="filter-popover hidden" id="filter-popover" role="dialog" aria-label="Menu filters">
                <div class="fp-head">
                  <strong>Filter &amp; category</strong>
                  <button class="fp-clear" id="filter-clear" type="button">Clear all</button>
                </div>
                <div>
                  <div class="fp-section-label">Type</div>
                  <div class="filter-group" id="filter-type-group">
                    ${[['all', 'sparkle', 'All'], ['special', 'star', 'Special'], ['hot', 'flame', 'Hot'], ['cold', 'snow', 'Cold']].map(([id, ico, label]) => `
                      <button class="filter-chip ${state.filter === id ? 'active' : ''}" data-filter="${id}" type="button">${icon(ico, 14)} ${label}</button>
                    `).join('')}
                  </div>
                </div>
                <div>
                  <div class="fp-section-label">Price</div>
                  <div class="filter-group" id="filter-price-group">
                    ${[[null, 'Any price'], [150, 'Under ₹150'], [250, 'Under ₹250'], [350, 'Under ₹350'], [450, 'Under ₹450']].map(([val, label]) => `
                      <button class="filter-chip ${state.maxPrice === val ? 'active' : ''}" data-max-price="${val === null ? '' : val}" type="button">${icon('tag', 13)} ${label}</button>
                    `).join('')}
                  </div>
                </div>
                <div>
                  <div class="fp-section-label">Category</div>
                  <div class="filter-group" id="filter-cat-group">
                    <button class="filter-chip ${state.category === 'all' ? 'active' : ''}" data-filter-cat="all" type="button">All</button>
                    ${state.boot.categories.map((c) => `
                      <button class="filter-chip ${state.category === c.id ? 'active' : ''}" data-filter-cat="${esc(c.id)}" type="button">${icon(c.icon, 13)} ${esc(c.name)}</button>
                    `).join('')}
                  </div>
                </div>
                <div class="fp-foot">
                  <button class="btn btn-dark btn-sm" id="filter-done" type="button">Done</button>
                </div>
              </div>
            </div>
          </div>
          <div class="category-rail compact-rail" id="category-rail">
            <button class="cat-chip ${activeGroupTabId(state.category) === 'all' ? 'active' : ''}" data-cat="all" type="button">${icon('bamboo', 16)} All</button>
            ${CATEGORY_GROUPS.map((g) => `
              <button class="cat-chip ${activeGroupTabId(state.category) === g.id ? 'active' : ''}" data-cat="${esc(g.id)}" type="button">
                ${icon(g.icon, 16)} ${esc(g.name)}
              </button>`).join('')}
          </div>
          <div class="active-filters hidden" id="active-filters"></div>
        </div>
        <div id="menu-token-strip"></div>

        <div class="section-head">
          <h2 id="section-title">${icon('menu', 20)} Menu</h2>
          <div class="section-head-meta">
            <small id="section-count"></small>
            <button class="toggle-all-btn" id="toggle-all-groups" type="button">Expand all</button>
          </div>
        </div>
        <div class="menu-accordion-list" id="menu-grid"></div>
      </section>`;

    $('#dish-search').addEventListener('input', (e) => {
      state.search = e.target.value;
      renderMenuCards();
    });
    $('#toggle-all-groups').addEventListener('click', () => {
      const groups = [...$('#menu-grid').querySelectorAll('.menu-group')];
      if (!groups.length) return;
      const allOpen = groups.every((g) => g.classList.contains('open'));
      groups.forEach((g) => {
        const gid = g.dataset.groupId;
        if (allOpen) state.openGroups.delete(gid);
        else state.openGroups.add(gid);
        g.classList.toggle('open', !allOpen);
        const btn = g.querySelector('.menu-group-head');
        if (btn) btn.setAttribute('aria-expanded', !allOpen ? 'true' : 'false');
      });
      syncToggleAllLabel();
    });
    $('#menu-grid').addEventListener('click', (e) => {
      const subHead = e.target.closest('[data-sub-toggle]');
      if (subHead) {
        const subEl = subHead.closest('.menu-sub');
        const subId = subHead.dataset.subToggle;
        const willOpen = !subEl.classList.contains('open');
        subEl.classList.toggle('open', willOpen);
        subHead.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
        if (willOpen) state.closedSubs.delete(subId);
        else state.closedSubs.add(subId);
        return;
      }
      const groupHead = e.target.closest('[data-group-toggle]');
      if (groupHead) {
        const groupEl = groupHead.closest('.menu-group');
        const gid = groupHead.dataset.groupToggle;
        const willOpen = !groupEl.classList.contains('open');
        groupEl.classList.toggle('open', willOpen);
        groupHead.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
        if (willOpen) state.openGroups.add(gid);
        else state.openGroups.delete(gid);
        syncToggleAllLabel();
      }
    });
    $('#category-rail').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-cat]');
      if (!btn || state.category === btn.dataset.cat) return;
      state.category = btn.dataset.cat;
      syncFilterUI();
      btn.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
      syncSpotlightForCategory();
      renderMenuCards();
    });
    $('#filter-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      const pop = $('#filter-popover');
      const controls = pop.closest('.menu-controls');
      const willOpen = pop.classList.contains('hidden');
      pop.classList.toggle('hidden', !willOpen);
      if (controls) controls.classList.toggle('filter-open', willOpen);
      $('#filter-btn').setAttribute('aria-expanded', willOpen ? 'true' : 'false');
    });
    $('#filter-done').addEventListener('click', closeFilterPopover);
    $('#filter-clear').addEventListener('click', () => {
      state.filter = 'all';
      state.maxPrice = null;
      state.category = 'all';
      syncFilterUI();
      syncSpotlightForCategory();
      renderMenuCards();
    });
    $('#filter-type-group').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-filter]');
      if (!btn || state.filter === btn.dataset.filter) return;
      state.filter = btn.dataset.filter;
      syncFilterUI();
      renderMenuCards();
    });
    $('#filter-price-group').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-max-price]');
      if (!btn) return;
      const next = btn.dataset.maxPrice ? Number(btn.dataset.maxPrice) : null;
      if (state.maxPrice === next) return;
      state.maxPrice = next;
      syncFilterUI();
      renderMenuCards();
    });
    $('#filter-cat-group').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-filter-cat]');
      if (!btn || state.category === btn.dataset.filterCat) return;
      state.category = btn.dataset.filterCat;
      syncFilterUI();
      syncSpotlightForCategory();
      renderMenuCards();
    });
    $('#active-filters').addEventListener('click', (e) => {
      const rm = e.target.closest('[data-clear-filter]');
      if (!rm) return;
      const key = rm.dataset.clearFilter;
      if (key === 'type') state.filter = 'all';
      else if (key === 'price') state.maxPrice = null;
      else if (key === 'cat') state.category = 'all';
      else if (key === 'all') { state.filter = 'all'; state.maxPrice = null; state.category = 'all'; }
      syncFilterUI();
      syncSpotlightForCategory();
      renderMenuCards();
    });
    syncFilterUI();
    bindSpotlight();
    renderMenuCards();
    renderCartBar();
    renderBottomNav();
  }

  function closeFilterPopover() {
    const pop = $('#filter-popover');
    const btn = $('#filter-btn');
    const controls = pop && pop.closest('.menu-controls');
    if (pop) pop.classList.add('hidden');
    if (controls) controls.classList.remove('filter-open');
    if (btn) btn.setAttribute('aria-expanded', 'false');
  }

  function syncFilterUI() {
    const tabId = activeGroupTabId(state.category);
    const rail = $('#category-rail');
    if (rail) {
      rail.querySelectorAll('[data-cat]').forEach((el) => {
        el.classList.toggle('active', el.dataset.cat === tabId);
      });
    }
    const typeGroup = $('#filter-type-group');
    if (typeGroup) {
      typeGroup.querySelectorAll('[data-filter]').forEach((el) => {
        el.classList.toggle('active', el.dataset.filter === state.filter);
      });
    }
    const priceGroup = $('#filter-price-group');
    if (priceGroup) {
      priceGroup.querySelectorAll('[data-max-price]').forEach((el) => {
        const val = el.dataset.maxPrice ? Number(el.dataset.maxPrice) : null;
        el.classList.toggle('active', val === state.maxPrice);
      });
    }
    const catGroup = $('#filter-cat-group');
    if (catGroup) {
      catGroup.querySelectorAll('[data-filter-cat]').forEach((el) => {
        el.classList.toggle('active', el.dataset.filterCat === state.category);
      });
    }
    const hasSpecificCat = state.category !== 'all' && !state.category.startsWith('group:');
    const activeCount = (state.filter !== 'all' ? 1 : 0) + (state.maxPrice !== null ? 1 : 0) + (hasSpecificCat ? 1 : 0);
    const btn = $('#filter-btn');
    if (btn) btn.classList.toggle('has-active', activeCount > 0);
    const badge = $('#filter-badge');
    if (badge) {
      badge.textContent = String(activeCount);
      badge.classList.toggle('hidden', activeCount === 0);
    }
    const clear = $('#filter-clear');
    if (clear) clear.disabled = activeCount === 0 && state.category === 'all';
    const af = $('#active-filters');
    if (af) {
      const pills = [];
      if (state.filter !== 'all') {
        const lbl = { special: 'Special', hot: 'Hot', cold: 'Cold' }[state.filter] || state.filter;
        pills.push(`<button class="af-chip" type="button" data-clear-filter="type">${esc(lbl)} ${icon('close', 12)}</button>`);
      }
      if (state.maxPrice !== null) {
        pills.push(`<button class="af-chip" type="button" data-clear-filter="price">Under ₹${state.maxPrice} ${icon('close', 12)}</button>`);
      }
      if (hasSpecificCat) {
        pills.push(`<button class="af-chip" type="button" data-clear-filter="cat">${esc(categoryNameFor(state.category))} ${icon('close', 12)}</button>`);
      }
      af.classList.toggle('hidden', !pills.length);
      af.innerHTML = pills.length
        ? `${pills.join('')}${pills.length > 1 ? '<button class="af-clear" type="button" data-clear-filter="all">Clear</button>' : ''}`
        : '';
    }
  }

  function filteredItems() {
    const q = state.search.trim().toLowerCase();
    return state.boot.items.filter((item) => {
      if (!categoryMatches(item.category, state.category)) return false;
      if (state.filter === 'special' && !item.tags.some((t) => /special|bestseller/i.test(t))) return false;
      if (state.filter === 'hot' && !item.tags.some((t) => /hot/i.test(t))) return false;
      if (state.filter === 'cold' && !item.tags.some((t) => /cold|iced/i.test(t))) return false;
      if (state.maxPrice !== null && item.price >= state.maxPrice) return false;
      if (q && !`${item.name} ${item.description} ${item.tags.join(' ')}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }

  function filteredAskItems() {
    const ask = (state.boot.config && state.boot.config.askAtCounter) || [];
    if (!ask.length || state.filter !== 'all' || state.maxPrice !== null) return [];
    const q = state.search.trim().toLowerCase();
    return ask.filter((item) => {
      if (!categoryMatches(item.category, state.category)) return false;
      if (q && !`${item.name} ${item.description}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }

  function itemCartQty(itemId) {
    return state.cart.filter((c) => c.itemId === itemId).reduce((n, c) => n + c.quantity, 0);
  }

  function dishActionHtml(item, inCart) {
    return inCart
      ? `<div class="qty-in-card"><button type="button" data-dec="${esc(item.id)}" aria-label="Remove one">${icon('minus', 14)}</button><span class="qty-val">${inCart}</span><button type="button" data-inc="${esc(item.id)}" aria-label="Add one">${icon('plus', 14)}</button></div>`
      : `<button class="add-btn" data-add="${esc(item.id)}" type="button" aria-label="Add ${esc(item.name)}">${icon('plus', 18)}</button>`;
  }

  function syncMenuCartControls() {
    const ctrlCount = $('#ctrl-cart-count');
    if (ctrlCount) ctrlCount.textContent = cartCount();
    const grid = $('#menu-grid');
    if (!grid) return;
    grid.querySelectorAll('.dish-card[data-item]').forEach((card) => {
      const id = card.dataset.item;
      const item = findItem(id);
      if (!item) return;
      const inCart = itemCartQty(id);
      const slot = card.querySelector('.dish-action');
      if (!slot) return;
      const qtyEl = slot.querySelector('.qty-val');
      if (inCart > 0 && qtyEl) {
        if (qtyEl.textContent !== String(inCart)) qtyEl.textContent = String(inCart);
      } else if (inCart === 0 && slot.querySelector('.add-btn')) {
        // Keep existing add button node intact
      } else {
        slot.innerHTML = dishActionHtml(item, inCart);
      }
    });
  }

  const MENU_GROUPS = [
    { id: 'hot-beverages-group', name: 'Hot Beverages', icon: 'coffee', cats: ['hot-beverages', 'tea'] },
    { id: 'cold-beverages-group', name: 'Cold Beverages', icon: 'cold', cats: ['cold-beverages', 'refreshers', 'mocktails', 'shakes'] },
    { id: 'starters-group', name: 'Starters & Garlic Bread', icon: 'fries', cats: ['starters', 'garlic-bread'] },
    { id: 'special-group', name: 'Special Menu', icon: 'sparkle', cats: ['special-menu'] },
    { id: 'pizza-group', name: 'Pizza', icon: 'pizza', cats: ['pizza'] },
    { id: 'sandwiches-burgers-group', name: 'Sandwiches & Burgers', icon: 'burger', cats: ['sandwiches', 'burgers'] },
    { id: 'pasta-group', name: 'Pasta', icon: 'pasta', cats: ['pasta'] },
  ];

  function dishCardHtml(item) {
    const inCart = itemCartQty(item.id);
    const special = item.tags.some((t) => /special|bestseller/i.test(t));
    const visualInner = item.image
      ? `<img class="dish-photo" src="${esc(item.image)}" alt="${esc(item.name)}" loading="lazy" />`
      : icon(item.icon, 68);
    return `
      <article class="dish-card" data-item="${esc(item.id)}">
        <div class="dish-visual ${item.image ? 'has-photo' : `tint-${esc(item.tint)}`}">
          ${special ? `<span class="badge">${icon('star', 12)} Special</span>` : ''}
          ${visualInner}
        </div>
        <div class="dish-body">
          <div class="dish-title-row">
            <h3 class="dish-name">${esc(item.name)}</h3>
            <span class="dish-price">${money(item.price)}</span>
          </div>
          <p class="dish-desc">${esc(item.description)}</p>
          <div class="dish-foot">
            <div class="tags">${item.tags.filter((t) => !/special|bestseller/i.test(t)).slice(0, 2).map((t) => `<span class="tag ${esc(t.toLowerCase())}">${esc(t)}</span>`).join('')}</div>
            <div class="dish-action" style="flex:0 0 auto;display:flex">${dishActionHtml(item, inCart)}</div>
          </div>
        </div>
      </article>`;
  }

  function askCardHtml(item) {
    return `
      <article class="dish-card ask-only" data-ask="${esc(item.name)}">
        <div class="dish-visual ${item.image ? 'has-photo' : `tint-${esc(item.tint)}`}">
          <span class="badge">${icon('leaf', 12)} Pasta</span>
          ${item.image ? `<img class="dish-photo" src="${esc(item.image)}" alt="${esc(item.name)}" loading="lazy" />` : icon(item.icon, 68)}
        </div>
        <div class="dish-body">
          <div class="dish-title-row">
            <h3 class="dish-name">${esc(item.name)}</h3>
            <span class="dish-price ask">Ask price</span>
          </div>
          <p class="dish-desc">${esc(item.description)}</p>
          <div class="dish-foot">
            <div class="tags"><span class="tag ask">Order at counter</span></div>
            <span class="ask-pill">Ask staff</span>
          </div>
        </div>
      </article>`;
  }

  function syncToggleAllLabel() {
    const btn = $('#toggle-all-groups');
    if (!btn) return;
    const groups = [...document.querySelectorAll('#menu-grid .menu-group')];
    if (groups.length <= 1) { btn.classList.add('hidden'); return; }
    btn.classList.remove('hidden');
    const allOpen = groups.every((g) => g.classList.contains('open'));
    btn.textContent = allOpen ? 'Collapse all' : 'Expand all';
  }

  function renderMenuCards() {
    const grid = $('#menu-grid');
    if (!grid) return;
    const list = filteredItems();
    const askList = filteredAskItems();
    const totalShown = list.length + askList.length;
    const grp = CATEGORY_GROUPS.find((g) => g.id === state.category);
    const cat = state.boot.categories.find((c) => c.id === state.category);
    const filtering = state.category !== 'all' || state.filter !== 'all' || state.maxPrice !== null || state.search.trim().length > 0;
    $('#section-title').innerHTML = cat
      ? `${icon(cat.icon, 21)} ${esc(cat.name)}`
      : grp
        ? `${icon(grp.icon, 21)} ${esc(grp.name)}`
        : `${icon('bamboo', 21)} Menu`;
    $('#section-count').textContent = `${totalShown} item${totalShown === 1 ? '' : 's'}`;
    const ctrlCount = $('#ctrl-cart-count');
    if (ctrlCount) ctrlCount.textContent = cartCount();

    if (!totalShown) {
      grid.innerHTML = `<div class="empty-state"><div class="big">${icon('empty', 48)}</div><h3>No items found</h3></div>`;
      syncToggleAllLabel();
      return;
    }

    const catMap = new Map(state.boot.categories.map((c) => [c.id, c]));
    const byCat = new Map();
    for (const item of list) {
      if (!byCat.has(item.category)) byCat.set(item.category, []);
      byCat.get(item.category).push({ kind: 'priced', item });
    }
    for (const item of askList) {
      if (!byCat.has(item.category)) byCat.set(item.category, []);
      byCat.get(item.category).push({ kind: 'ask', item });
    }

    const sections = [];
    for (const group of MENU_GROUPS) {
      const subSections = group.cats
        .map((cid) => ({ cat: catMap.get(cid), entries: byCat.get(cid) || [] }))
        .filter((s) => s.entries.length > 0);
      if (!subSections.length) continue;
      const count = subSections.reduce((n, s) => n + s.entries.length, 0);
      const isOpen = filtering || state.openGroups.has(group.id);
      const subSummary = subSections.length > 1 ? subSections.map((s) => s.cat ? s.cat.name : '').filter(Boolean).join(' · ') : '';

      const innerHtml = subSections.length > 1
        ? subSections.map((s) => {
            const subId = s.cat ? s.cat.id : '';
            const subOpen = filtering || !state.closedSubs.has(subId);
            return `
              <div class="menu-sub ${subOpen ? 'open' : ''}">
                <button class="menu-sub-head" type="button" data-sub-toggle="${esc(subId)}" aria-expanded="${subOpen ? 'true' : 'false'}">
                  <span class="ms-left">${s.cat ? icon(s.cat.icon, 16) : ''}${esc(s.cat ? s.cat.name : '')}</span>
                  <span class="ms-right"><span>${s.entries.length}</span><span class="ms-chev">${icon('chevron', 16)}</span></span>
                </button>
                <div class="accordion-body">
                  <div class="accordion-inner">
                    <div class="menu-sub-content">
                      <div class="menu-grid">${s.entries.map((e) => (e.kind === 'ask' ? askCardHtml(e.item) : dishCardHtml(e.item))).join('')}</div>
                    </div>
                  </div>
                </div>
              </div>`;
          }).join('')
        : `<div class="menu-grid">${subSections[0].entries.map((e) => (e.kind === 'ask' ? askCardHtml(e.item) : dishCardHtml(e.item))).join('')}</div>`;

      sections.push(`
        <section class="menu-group ${isOpen ? 'open' : ''}" data-group-id="${esc(group.id)}">
          <button class="menu-group-head" type="button" data-group-toggle="${esc(group.id)}" aria-expanded="${isOpen ? 'true' : 'false'}">
            <span class="mg-left">
              <span class="mg-icon">${icon(group.icon, 20)}</span>
              <span>
                <span class="mg-title">${esc(group.name)}</span>
                ${subSummary ? `<span class="mg-sub">${esc(subSummary)}</span>` : ''}
              </span>
            </span>
            <span class="mg-right">
              <span class="mg-count">${count} item${count === 1 ? '' : 's'}</span>
              <span class="mg-chev">${icon('chevron', 18)}</span>
            </span>
          </button>
          <div class="accordion-body">
            <div class="accordion-inner">
              <div class="menu-group-content">${innerHtml}</div>
            </div>
          </div>
        </section>`);
    }

    grid.innerHTML = sections.join('');
    syncToggleAllLabel();
  }

  // Quick increment / decrement for an item with no required options
  function quickChange(itemId, delta) {
    const item = findItem(itemId);
    if (!item) return;
    const required = (item.options || []).some((g) => g.required);
    if (required && delta > 0) return openItemModal(itemId);
    const sel = defaultSelections(item);
    if (delta > 0) {
      addToCart(item, sel, 1, '');
      toast('Added', 'success');
    } else {
      const idx = state.cart.findIndex((c) => c.itemId === itemId);
      if (idx === -1) return;
      state.cart[idx].quantity -= 1;
      if (state.cart[idx].quantity <= 0) state.cart.splice(idx, 1);
      saveCart();
    }
  }

  // ---------- Item detail modal (Spotlight & Customization) ----------
  function openItemModal(itemId) {
    const item = findItem(itemId);
    if (!item) return;
    state.modalItem = item;
    state.modalSelections = defaultSelections(item);
    state.modalQty = 1;
    state.modalNotes = '';
    state.modalTab = 'details';
    renderItemModal();
  }

  function modalTagIcon(t) {
    if (/special|bestseller/i.test(t)) return 'star';
    if (/cold|iced/i.test(t)) return 'snow';
    if (/hot/i.test(t)) return 'flame';
    return 'leaf';
  }

  function updateItemModal() {
    const item = state.modalItem;
    if (!item) return;
    const modal = $('#modal-root').querySelector('.modal');
    if (!modal) return renderItemModal();
    const unit = computeUnitPrice(item, state.modalSelections);
    modal.querySelectorAll('.opt-badge-card').forEach((pill) => {
      const cur = state.modalSelections[pill.dataset.group];
      const selected = Array.isArray(cur) ? cur.includes(pill.dataset.opt) : cur === pill.dataset.opt;
      pill.classList.toggle('selected', selected);
      pill.setAttribute('aria-pressed', selected ? 'true' : 'false');
      const ind = pill.querySelector('.opt-badge-ind');
      if (ind) ind.innerHTML = icon(selected ? 'check' : 'plus', 11);
    });
    modal.querySelectorAll('.modal-tab').forEach((tab) => {
      const active = tab.dataset.modalTab === state.modalTab;
      tab.classList.toggle('active', active);
      tab.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    const detailsPanel = $('#modal-panel-details');
    const customPanel = $('#modal-panel-customize');
    if (detailsPanel && customPanel) {
      detailsPanel.classList.toggle('hidden', state.modalTab !== 'details');
      customPanel.classList.toggle('hidden', state.modalTab !== 'customize');
    }
    const bigPrice = $('#modal-big-price');
    if (bigPrice) bigPrice.textContent = money(unit);
    const qtyEl = $('#modal-qty');
    if (qtyEl) qtyEl.textContent = state.modalQty;
    const addBtn = $('#modal-add');
    if (addBtn) addBtn.textContent = `Add · ${money(unit * state.modalQty)}`;
  }

  function renderItemModal() {
    const item = state.modalItem;
    if (!item) return;
    const unit = computeUnitPrice(item, state.modalSelections);
    const hasOpts = (item.options || []).length > 0;
    const catName = categoryNameFor(item.category);
    const visualHtml = item.image
      ? `<img src="${esc(item.image)}" alt="${esc(item.name)}" />`
      : `<div class="modal-sp-icon-ring tint-${esc(item.tint)}">${icon(item.icon, 74)}</div>`;

    $('#modal-root').innerHTML = `
      <div class="overlay" id="item-overlay">
        <div class="modal modal-spotlight ${hasOpts ? '' : 'no-tabs'}" role="dialog" aria-modal="true">
          <button class="modal-close dark" id="close-modal" type="button" aria-label="Close">${icon('close', 18)}</button>
          <div class="modal-scroll">
            <div class="modal-sp-hero">
              <svg class="modal-sp-arc" viewBox="0 0 360 34" fill="none" aria-hidden="true">
                <path d="M 36 30 Q 180 -6 324 30" stroke="rgba(242,204,146,0.45)" stroke-width="1.5" stroke-dasharray="4 4"/>
                <circle cx="180" cy="12" r="4" fill="#F2CC92"/>
              </svg>
              <div class="modal-sp-plate">${visualHtml}</div>
            </div>
            ${hasOpts ? `
              <div class="modal-tabs" role="tablist">
                <button class="modal-tab active" type="button" role="tab" data-modal-tab="details" aria-selected="true">Details</button>
                <button class="modal-tab" type="button" role="tab" data-modal-tab="customize" aria-selected="false">Customize</button>
              </div>` : ''}
            <div class="modal-content">
              <div id="modal-panel-details">
                <div class="modal-tag-stack">
                  ${item.tags.map((t) => `<span class="modal-tag-pill ${esc(t.toLowerCase())}">${icon(modalTagIcon(t), 12)} ${esc(t)}</span>`).join('')}
                  ${catName ? `<span class="modal-tag-pill">${esc(catName)}</span>` : ''}
                </div>
                <div class="modal-head-row">
                  <h2>${esc(item.name)}</h2>
                  <span class="modal-big-price" id="modal-big-price">${money(unit)}</span>
                </div>
                <p class="modal-desc">${esc(item.description)}</p>
                ${hasOpts ? `
                  <div class="modal-quick-custom">
                    <span>Choose size &amp; add-ons</span>
                    <button type="button" id="modal-go-custom">Customize ${icon('arrow', 13)}</button>
                  </div>` : ''}
                <div class="option-group">
                  <div class="option-group-label">Note</div>
                  <textarea class="notes-input" id="item-notes" maxlength="200" placeholder="Any notes?">${esc(state.modalNotes)}</textarea>
                </div>
              </div>
              ${hasOpts ? `
                <div id="modal-panel-customize" class="hidden">
                  ${(item.options || []).map((group) => `
                    <div class="option-group" data-group="${esc(group.id)}">
                      <div class="option-group-label">${esc(group.name)} <span>${group.multiple ? 'Pick any' : 'Choose one'}</span></div>
                      <div class="opt-badge-grid">
                        ${group.options.map((opt) => {
                          const cur = state.modalSelections[group.id];
                          const selected = Array.isArray(cur) ? cur.includes(opt.id) : cur === opt.id;
                          return `<button type="button" class="opt-badge-card ${selected ? 'selected' : ''}" aria-pressed="${selected ? 'true' : 'false'}" data-group="${esc(group.id)}" data-opt="${esc(opt.id)}" data-multi="${group.multiple ? '1' : '0'}">
                            <span class="opt-badge-label">${esc(opt.label)}</span>
                            <span class="opt-badge-price">${opt.price ? `+${money(opt.price)}` : 'Included'}</span>
                            <span class="opt-badge-ind">${icon(selected ? 'check' : 'plus', 11)}</span>
                          </button>`;
                        }).join('')}
                      </div>
                    </div>`).join('')}
                </div>` : ''}
            </div>
          </div>
          <div class="modal-actions">
            <div class="stepper">
              <button type="button" id="modal-dec" aria-label="Decrease quantity">${icon('minus', 16)}</button>
              <b id="modal-qty">${state.modalQty}</b>
              <button type="button" id="modal-inc" aria-label="Increase quantity">${icon('plus', 16)}</button>
            </div>
            <button class="btn btn-primary btn-lg" id="modal-add" type="button" style="flex:1">
              Add · ${money(unit * state.modalQty)}
            </button>
          </div>
        </div>
      </div>`;

    $('#item-overlay').addEventListener('click', (e) => { if (e.target.id === 'item-overlay') closeModal(); });
    $('#close-modal').addEventListener('click', closeModal);
    $('#modal-dec').addEventListener('click', () => { state.modalQty = Math.max(1, state.modalQty - 1); updateItemModal(); });
    $('#modal-inc').addEventListener('click', () => { state.modalQty = Math.min(20, state.modalQty + 1); updateItemModal(); });
    $('#item-notes').addEventListener('input', (e) => { state.modalNotes = e.target.value; });
    $('#modal-add').addEventListener('click', () => {
      addToCart(item, state.modalSelections, state.modalQty, state.modalNotes.trim());
      closeModal();
      toast('Added', 'success');
    });
    const goCustom = $('#modal-go-custom');
    if (goCustom) goCustom.addEventListener('click', () => { state.modalTab = 'customize'; updateItemModal(); });
    $('#modal-root').querySelectorAll('.modal-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        if (state.modalTab === tab.dataset.modalTab) return;
        state.modalTab = tab.dataset.modalTab;
        updateItemModal();
      });
    });
    $('#modal-root').querySelectorAll('.opt-badge-card').forEach((pill) => {
      pill.addEventListener('click', () => {
        const g = pill.dataset.group;
        const o = pill.dataset.opt;
        const multi = pill.dataset.multi === '1';
        if (multi) {
          const cur = Array.isArray(state.modalSelections[g]) ? [...state.modalSelections[g]] : [];
          const i = cur.indexOf(o);
          if (i >= 0) cur.splice(i, 1); else cur.push(o);
          state.modalSelections[g] = cur;
        } else {
          state.modalSelections[g] = o;
        }
        updateItemModal();
      });
    });
  }

  function closeModal() { state.modalItem = null; $('#modal-root').innerHTML = ''; }

  // ---------- Cart bar, mobile bottom nav & drawer ----------
  function renderBottomNav() {
    const root = $('#bottom-nav');
    if (!root) return;
    const path = location.pathname;
    const showingLogin = Boolean($('#view .login-form'));
    const hide = showingLogin || path.startsWith('/reception') || path.startsWith('/qrcodes');
    if (hide) { root.innerHTML = ''; return; }

    const count = cartCount();
    const totalText = count ? money(cartTotal()) : '';
    const onTrack = path.startsWith('/track/');
    const onMenu = Boolean(currentMenuTable());
    const ticketCount = currentTicketCountForContext();

    let nav = root.querySelector('.bottom-nav');
    if (!nav) {
      root.innerHTML = `
        <nav class="bottom-nav" aria-label="Quick navigation">
          <button class="bn-tab" id="bn-menu" type="button">${icon('menu', 20)}<span>Menu</span></button>
          <div class="bn-center">
            <button class="bn-fab" id="bn-cart" type="button" aria-label="Open order">
              ${icon('cart', 22)}
              <span class="bn-badge hidden" id="bn-badge">0</span>
            </button>
            <span class="bn-total" id="bn-total"></span>
          </div>
          <button class="bn-tab" id="bn-token" type="button">
            <span class="bn-icon-wrap">${icon('token', 20)}<span class="bn-ticket-badge hidden" id="bn-ticket-badge">0</span></span>
            <span>My ticket</span>
          </button>
        </nav>`;
      nav = root.querySelector('.bottom-nav');
      $('#bn-menu', nav).addEventListener('click', () => {
        if (currentMenuTable()) {
          window.scrollTo({ top: 0, behavior: 'smooth' });
          return;
        }
        const targetTable = location.pathname.startsWith('/track/') && state.activeOrder
          ? state.activeOrder.table
          : state.table;
        navigate(`/?table=${encodeURIComponent(targetTable)}`);
      });
      $('#bn-cart', nav).addEventListener('click', openCartDrawer);
      $('#bn-token', nav).addEventListener('click', () => {
        if (location.pathname.startsWith('/track/')) {
          window.scrollTo({ top: 0, behavior: 'smooth' });
          return;
        }
        const targetId = activeOrderIdForCurrentContext();
        if (targetId) navigate(`/track/${encodeURIComponent(targetId)}`);
        else toast('Place an order to view your ticket');
      });
    }

    const menuBtn = $('#bn-menu', nav);
    if (menuBtn) menuBtn.classList.toggle('active', onMenu);
    const tokenBtn = $('#bn-token', nav);
    if (tokenBtn) tokenBtn.classList.toggle('active', onTrack);
    const badge = $('#bn-badge', nav);
    if (badge) {
      badge.textContent = String(count);
      badge.classList.toggle('hidden', count === 0);
    }
    const ticketBadge = $('#bn-ticket-badge', nav);
    if (ticketBadge) {
      ticketBadge.textContent = String(ticketCount);
      ticketBadge.classList.toggle('hidden', ticketCount === 0);
    }
    const totEl = $('#bn-total', nav);
    if (totEl && totEl.textContent !== totalText) totEl.textContent = totalText;
  }

  function renderCartBar() {
    renderBottomNav();
    const wrap = $('#cart-bar');
    if (wrap) wrap.innerHTML = '';
  }

  function openCartDrawer() {
    if (!cartCount()) { toast('Order is empty'); return; }
    if ($('#drawer-overlay')) { updateCartDrawer(); return; }
    renderCartDrawer();
  }

  function closeDrawer() { $('#drawer-root').innerHTML = ''; }

  function updateCartDrawer() {
    const overlay = $('#drawer-overlay');
    if (!overlay) return renderCartDrawer();
    if (!cartCount()) { closeDrawer(); return; }
    const cfg = state.boot.config;
    const subtotal = cartTotal();
    const tax = Math.round(subtotal * cfg.taxRate);

    const itemsBox = $('#drawer-items');
    if (itemsBox) {
      const byUid = new Map(state.cart.map((line) => [line.uid, line]));
      itemsBox.querySelectorAll('[data-cart-line]').forEach((row) => {
        const line = byUid.get(row.dataset.cartLine);
        if (!line) { row.remove(); return; }
        const qtyEl = row.querySelector('.ci-qty');
        if (qtyEl && qtyEl.textContent !== String(line.quantity)) qtyEl.textContent = line.quantity;
        const totEl = row.querySelector('.ci-total');
        const nextTotal = money(line.unitPrice * line.quantity);
        if (totEl && totEl.textContent !== nextTotal) totEl.textContent = nextTotal;
      });
    }

    overlay.querySelectorAll('[data-fulfill]').forEach((c) => {
      c.classList.toggle('selected', c.dataset.fulfill === state.fulfillment);
    });
    overlay.querySelectorAll('[data-pay]').forEach((c) => {
      c.classList.toggle('selected', c.dataset.pay === state.paymentMethod);
    });

    const subEl = $('#bill-subtotal');
    if (subEl) subEl.textContent = money(subtotal);
    const taxEl = $('#bill-tax');
    if (taxEl) taxEl.textContent = money(tax);
    const totalEl = $('#bill-total');
    if (totalEl) totalEl.textContent = money(subtotal + tax);
    const placeBtn = $('#place-order');
    if (placeBtn && !placeBtn.disabled) placeBtn.textContent = `Place order · ${money(subtotal + tax)}`;
  }

  function renderCartDrawer() {
    if (!cartCount()) { closeDrawer(); return; }
    const cfg = state.boot.config;
    const subtotal = cartTotal();
    const tax = Math.round(subtotal * cfg.taxRate);
    $('#drawer-root').innerHTML = `
      <div class="drawer-overlay" id="drawer-overlay">
        <aside class="drawer" role="dialog" aria-modal="true">
          <div class="drawer-head">
            <div><h2>Your order</h2><small style="color:var(--muted);font-size:12px">Table ${esc(state.table)}</small></div>
            <button class="btn-icon" id="close-drawer" type="button" aria-label="Close">${icon('close', 18)}</button>
          </div>
          <div class="drawer-body">
            <div id="drawer-items">
            ${state.cart.map((line) => `
              <div class="cart-item" data-cart-line="${esc(line.uid)}">
                <div class="ci-emoji tint-${esc(line.tint)}">${icon(line.icon, 26)}</div>
                <div class="ci-main">
                  <div class="ci-name">${esc(line.name)}</div>
                  ${selectionsSummary(line) ? `<div class="ci-opts">${esc(selectionsSummary(line))}</div>` : ''}
                  ${line.notes ? `<div class="ci-notes">“${esc(line.notes)}”</div>` : ''}
                  <div class="ci-bottom">
                    <div class="mini-stepper">
                      <button type="button" data-ci-dec="${esc(line.uid)}">${icon('minus', 13)}</button><span class="ci-qty">${line.quantity}</span>
                      <button type="button" data-ci-inc="${esc(line.uid)}">${icon('plus', 13)}</button>
                    </div>
                    <b class="ci-total">${money(line.unitPrice * line.quantity)}</b>
                  </div>
                </div>
              </div>`).join('')}
            </div>

            <div style="margin-top:20px">
              <span class="field-label">Service</span>
              <div class="fulfillment-choice">
                <div class="choice-card ${state.fulfillment === 'table' ? 'selected' : ''}" data-fulfill="table">
                  <div class="cc-title">${icon('tray', 15)} Table</div>
                  <div class="cc-sub">${esc(state.table)}</div>
                </div>
                <div class="choice-card ${state.fulfillment === 'counter' ? 'selected' : ''}" data-fulfill="counter">
                  <div class="cc-title">${icon('cart', 15)} Counter</div>
                  <div class="cc-sub">Pick up</div>
                </div>
              </div>
            </div>
            ${state.boot.payments ? `
            <div style="margin-top:16px">
              <span class="field-label">Payment</span>
              <div class="fulfillment-choice">
                <div class="choice-card ${state.paymentMethod === 'counter' ? 'selected' : ''}" data-pay="counter">
                  <div class="cc-title">${icon('tray', 15)} Counter</div>
                  <div class="cc-sub">Pay when served</div>
                </div>
                <div class="choice-card ${state.paymentMethod === 'online' ? 'selected' : ''} ${state.boot.payments.enabled ? '' : 'disabled'}" data-pay="online">
                  <div class="cc-title">${icon('card', 15)} Online</div>
                  <div class="cc-sub">${state.boot.payments.enabled ? 'UPI · Card' : 'Add keys to enable'}</div>
                </div>
              </div>
            </div>` : ''}
            <div style="margin-top:16px">
              <label class="field-label" for="customer-name">Name <span style="text-transform:none;letter-spacing:0">(optional)</span></label>
              <input class="text-input" id="customer-name" maxlength="60" placeholder="Your name" value="${esc(state.customerName)}" />
            </div>
          </div>
          <div class="drawer-foot">
            <div class="bill-row"><span>Subtotal</span><span id="bill-subtotal">${money(subtotal)}</span></div>
            <div class="bill-row"><span>Taxes (${Math.round(cfg.taxRate * 100)}%)</span><span id="bill-tax">${money(tax)}</span></div>
            <div class="bill-row total"><span>Total</span><span id="bill-total">${money(subtotal + tax)}</span></div>
            <button class="btn btn-primary btn-lg btn-block" id="place-order" type="button" style="margin-top:14px">
              Place order · ${money(subtotal + tax)}
            </button>
          </div>
        </aside>
      </div>`;

    $('#drawer-overlay').addEventListener('click', (e) => { if (e.target.id === 'drawer-overlay') closeDrawer(); });
    $('#close-drawer').addEventListener('click', closeDrawer);
    $('#customer-name').addEventListener('input', (e) => {
      state.customerName = e.target.value;
      saveTablePrefs();
    });
    $('#drawer-items').addEventListener('click', (e) => {
      const inc = e.target.closest('[data-ci-inc]');
      if (inc) { changeCartLine(inc.dataset.ciInc, 1); return; }
      const dec = e.target.closest('[data-ci-dec]');
      if (dec) { changeCartLine(dec.dataset.ciDec, -1); }
    });
    $('#drawer-root').querySelectorAll('[data-fulfill]').forEach((c) => c.addEventListener('click', () => {
      if (state.fulfillment === c.dataset.fulfill) return;
      state.fulfillment = c.dataset.fulfill;
      saveTablePrefs();
      updateCartDrawer();
    }));
    $('#drawer-root').querySelectorAll('[data-pay]').forEach((c) => c.addEventListener('click', () => {
      if (c.dataset.pay === 'online' && !state.boot.payments.enabled) return;
      if (state.paymentMethod === c.dataset.pay) return;
      state.paymentMethod = c.dataset.pay;
      saveTablePrefs();
      updateCartDrawer();
    }));
    $('#place-order').addEventListener('click', placeOrder);
  }

  function changeCartLine(uid, delta) {
    const idx = state.cart.findIndex((c) => c.uid === uid);
    if (idx === -1) return;
    state.cart[idx].quantity += delta;
    if (state.cart[idx].quantity <= 0) state.cart.splice(idx, 1);
    saveCart();
    updateCartDrawer();
  }

  function loadRazorpayCheckout() {
    if (window.Razorpay) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.onload = resolve;
      script.onerror = () => reject(new Error('Could not load payment checkout.'));
      document.head.appendChild(script);
    });
  }

  function finishOrder(order) {
    delete state.cartsByTable[order.table];
    writeStorageJson('eraya_carts', state.cartsByTable);
    localStorage.removeItem('eraya_cart');
    if (order.table === state.table) {
      state.cart = [];
      state.customerName = '';
      saveTablePrefs();
    } else if (state.prefsByTable[order.table]) {
      state.prefsByTable[order.table].customerName = '';
      writeStorageJson('eraya_table_prefs', state.prefsByTable);
    }
    state.activeOrderId = order.id;
    try { localStorage.setItem('eraya_order', order.id); } catch (_) {}
    state.myOrders = [
      { id: order.id, tokenLabel: order.tokenLabel, table: order.table, at: order.createdAt },
      ...state.myOrders.filter((o) => o.id !== order.id),
    ].slice(0, 30);
    writeStorageJson('eraya_orders', state.myOrders);
    const cached = Array.isArray(state.tableOrdersByTable[order.table]) ? state.tableOrdersByTable[order.table] : [];
    const nextTableOrders = [order, ...cached.filter((o) => o.id !== order.id)].slice(0, 12);
    saveTableOrdersCache(order.table, nextTableOrders);
    if (order.table === state.table) state.tableOrders = nextTableOrders;
    state.activeOrder = order;
    closeDrawer();
    renderCartBar();
    playChime();
    navigate(`/track/${order.id}`);
    toast(`Token ${order.tokenLabel}`, 'success');
  }

  function resetPlaceButton(label) {
    const btn = $('#place-order');
    if (btn) { btn.disabled = false; btn.textContent = label; }
  }

  async function placeOrder() {
    const label = `Place order · ${money(cartTotal() + Math.round(cartTotal() * state.boot.config.taxRate))}`;
    const btn = $('#place-order');
    if (btn) { btn.disabled = true; btn.textContent = 'Placing your order…'; }
    try {
      const payload = {
        table: state.table,
        fulfillment: state.fulfillment,
        customerName: state.customerName,
        items: state.cart.map((c) => ({
          itemId: c.itemId,
          quantity: c.quantity,
          selections: c.selections || {},
          notes: c.notes,
        })),
      };

      if (state.paymentMethod !== 'online') {
        const { order } = await api('/api/orders', { method: 'POST', body: JSON.stringify(payload) });
        finishOrder(order);
        return;
      }

      const session = await api('/api/payments/create', { method: 'POST', body: JSON.stringify(payload) });
      await loadRazorpayCheckout();
      resetPlaceButton('Complete payment…');
      const rzp = new window.Razorpay({
        key: session.keyId,
        amount: session.amount,
        currency: session.currency,
        name: state.boot.config.cafeName,
        description: `Table ${state.table}`,
        order_id: session.razorpayOrderId,
        theme: { color: '#C26235' },
        handler: async (response) => {
          try {
            const { order } = await api('/api/payments/verify', {
              method: 'POST',
              body: JSON.stringify({ draftId: session.draftId, ...response }),
            });
            finishOrder(order);
          } catch (err) {
            toast(err.message, 'error');
            resetPlaceButton(label);
          }
        },
        modal: { ondismiss: () => { toast('Payment cancelled'); resetPlaceButton(label); } },
      });
      rzp.open();
    } catch (err) {
      toast(err.message, 'error');
      resetPlaceButton(label);
    }
  }

  // ---------- Ticket view ----------
  const STATUS_INFO = {
    new: { icon: 'token', title: 'Received', sub: 'Sent to the kitchen.', cls: '' },
    preparing: { icon: 'coffee', title: 'Preparing', sub: 'Made fresh now.', cls: '' },
    ready: { icon: 'check', title: 'Ready', sub: 'Calling shortly.', cls: 'ready' },
    called: { icon: 'bell', title: 'Now calling', sub: '', cls: 'called' },
    served: { icon: 'sparkle', title: 'Enjoy!', sub: '', cls: 'served' },
    cancelled: { icon: 'close', title: 'Cancelled', sub: '', cls: 'cancelled' },
  };

  const TIMELINE = [
    ['new', 'Placed', 'token'],
    ['preparing', 'Preparing', 'coffee'],
    ['ready', 'Ready', 'check'],
    ['called', 'Called', 'bell'],
    ['served', 'Served', 'sparkle'],
  ];

  function ticketStackOrders(primary) {
    if (!primary) return [];
    const map = new Map();
    const cached = Array.isArray(state.tableOrdersByTable[primary.table]) ? state.tableOrdersByTable[primary.table] : [];
    for (const o of cached) map.set(o.id, o);
    map.set(primary.id, primary);
    const others = [...map.values()]
      .filter((o) => o.id !== primary.id)
      .sort(orderSortDesc);
    return [primary, ...others];
  }

  function expandedTicketCardHtml(order, isPrimary = false) {
    const info = { ...(STATUS_INFO[order.status] || STATUS_INFO.new) };
    if (order.status === 'called') {
      info.sub = order.fulfillment === 'counter'
        ? 'Collect at the counter.'
        : `On the way to Table ${order.table}.`;
    }
    const stepIndex = TIMELINE.findIndex(([s]) => s === order.status);
    const msg = `Table ${esc(order.table)}${order.customerName ? ` · ${esc(order.customerName)}` : ''} · ${order.fulfillment === 'counter' ? 'Show this token at the counter.' : 'We will serve you at your table.'}`;
    const items = Array.isArray(order.items) ? order.items : [];
    const est = order.estimatedMinutes || state.boot.config.estimatedPrepMinutes || 12;
    return `
      <article class="ticket-card ${isPrimary ? 'primary' : 'stacked-expanded'}" data-ticket-id="${esc(order.id)}">
        <div class="ticket-top">
          ${!isPrimary ? `<button class="ticket-collapse-btn" type="button" data-ticket-toggle="${esc(order.id)}" aria-label="Collapse ticket">${icon('chevron', 16)}</button>` : ''}
          <div class="ticket-kicker">${esc(state.boot.config.cafeName)} · Token</div>
          <div class="ticket-token">${esc(order.tokenLabel)}</div>
          <div class="ticket-sub">${msg}</div>
        </div>
        <div class="ticket-status-banner ${info.cls}">
          <span class="tsb-icon">${icon(info.icon, 22)}</span>
          <div><strong>${info.title}</strong><small>${info.sub}</small></div>
        </div>
        <div class="timeline">
          ${TIMELINE.map(([s, label, ic], i) => `
            <div class="tl-step ${i < stepIndex ? 'done' : i === stepIndex ? 'current' : ''}">
              <div class="tl-dot">${i <= stepIndex ? icon(ic, 15) : '·'}</div>
              <div class="tl-label">${label}</div>
            </div>`).join('')}
        </div>
        <div class="ticket-body">
          <div class="ticket-meta">
            <div class="meta-box"><small>Table</small><b>${esc(order.table)}</b></div>
            <div class="meta-box"><small>Service</small><b>${order.fulfillment === 'counter' ? 'Counter' : 'Table'}</b></div>
            <div class="meta-box"><small>Time</small><b>~${est} min</b></div>
          </div>
          <div class="ticket-items">
            ${items.map((it) => `
              <div class="ticket-item">
                <div><b>${it.quantity} × ${esc(it.name)}</b>
                  ${it.options && it.options.length ? `<small>${esc(it.options.map((o) => o.label).join(' · '))}</small>` : ''}
                  ${it.notes ? `<small>Note: ${esc(it.notes)}</small>` : ''}
                </div>
                <b>${money(it.lineTotal)}</b>
              </div>`).join('')}
            <div class="ticket-item" style="border-top:1px dashed var(--line);margin-top:8px;padding-top:11px">
              <b>Total <span class="status-pill ${order.payment && order.payment.status === 'paid' ? 'status-ready' : 'status-preparing'}" style="margin-left:6px">${order.payment && order.payment.status === 'paid' ? `${icon('check', 11)} Paid` : 'Pay at counter'}</span></b>
              <b>${money(order.total)}</b>
            </div>
          </div>
          <div class="ticket-actions">
            <button class="btn btn-ghost" data-bell-order="${esc(order.id)}" type="button" ${['served', 'cancelled'].includes(order.status) ? 'disabled' : ''}>${icon('bell', 16)} Bell</button>
            <button class="btn btn-ghost" data-print-order="${esc(order.id)}" type="button">${icon('print', 16)} Print</button>
            <a class="btn btn-dark" href="/?table=${encodeURIComponent(order.table)}" data-link style="margin-left:auto">${icon('plus', 16)} Order</a>
          </div>
        </div>
      </article>`;
  }

  function compactTicketCardHtml(order) {
    const items = Array.isArray(order.items) ? order.items : [];
    const summary = items.slice(0, 3).map((it) => `${it.quantity} × ${it.name}`).join(' · ')
      + (items.length > 3 ? ` +${items.length - 3} more` : '');
    const isPaid = order.payment && order.payment.status === 'paid';
    return `
      <article class="ticket-card stacked status-${esc(order.status)}" data-ticket-id="${esc(order.id)}">
        <button class="tc-compact-head" type="button" data-ticket-toggle="${esc(order.id)}" aria-expanded="false">
          <div class="tc-compact-left">
            <span class="tc-token">${esc(order.tokenLabel)}</span>
            <div class="tc-meta">
              <div class="tc-meta-top">
                <span class="status-pill status-${esc(order.status)}">${esc(LABELS[order.status] || order.status)}</span>
                <span class="chip ${isPaid ? 'paid' : 'due'}">${isPaid ? `${icon('check', 11)} Paid` : 'Pay at counter'}</span>
              </div>
              <small class="tc-summary">${summary ? esc(summary) : 'Order items'}</small>
            </div>
          </div>
          <div class="tc-compact-right">
            <b class="tc-total">${money(order.total)}</b>
            <small class="tc-time">${order.createdAt ? fmtTime(order.createdAt) : ''}</small>
            <span class="tc-expand">${icon('chevron', 16)}</span>
          </div>
        </button>
      </article>`;
  }

  async function renderTicket() {
    $('#cart-bar').innerHTML = '';
    const id = state.activeOrderId;
    $('#view').innerHTML = `<div class="container ticket-page"><div class="ticket-wrap"><div class="empty-state"><div class="big">${icon('clock', 48)}</div><h3>Loading…</h3></div></div></div>`;
    try {
      const { order } = await api(`/api/orders/${encodeURIComponent(id)}`);
      state.activeOrder = order;
      const existingCached = Array.isArray(state.tableOrdersByTable[order.table]) ? state.tableOrdersByTable[order.table] : [];
      const merged = [order, ...existingCached.filter((o) => o.id !== order.id)].sort(orderSortDesc).slice(0, 12);
      saveTableOrdersCache(order.table, merged);
      if (state.table === order.table) state.tableOrders = merged;
      paintTicket(order);
      syncTokenLinks();
      renderBottomNav();
      const tag = socketTag();
      if (state.socketTag !== tag) {
        state.socketTag = tag;
        connectEvents();
      }
      loadTableOrders(order.table);
    } catch (err) {
      $('#view').innerHTML = `
        <div class="container ticket-page"><div class="ticket-wrap">
          <div class="ticket-card"><div class="ticket-body empty-state">
            <div class="big">${icon('ticketEmpty', 48)}</div><h3>Token not found</h3>
            <div style="margin-top:18px"><a class="btn btn-primary" href="/" data-link>Home</a></div>
          </div></div>
        </div></div>`;
    }
  }

  function paintTicketStack() {
    if (state.activeOrder) paintTicket(state.activeOrder);
  }

  function paintTicket(order) {
    const stack = ticketStackOrders(order);
    const otherTables = state.myOrders.filter((o) => o.table !== order.table);
    const expandedKey = [...state.expandedTicketIds].sort().join(',');
    const sig = JSON.stringify(stack) + '|' + expandedKey + '|' + otherTables.map((o) => o.id).join(',');
    const existingWrap = $('#view').querySelector('.ticket-wrap');
    if (existingWrap && existingWrap._sig === sig) return;

    const activeCount = stack.filter((o) => !['served', 'cancelled'].includes(o.status)).length;
    const html = `
      <div class="ticket-topbar">
        <a class="btn btn-ghost btn-sm" href="/" data-link>${icon('back', 15)} Home</a>
        <span class="tt-count">${esc(order.table)} · ${stack.length} ${stack.length === 1 ? 'ticket' : 'tickets'}${activeCount > 1 ? ` (${activeCount} active)` : ''}</span>
        <a class="btn btn-primary btn-sm" href="/?table=${encodeURIComponent(order.table)}" data-link>${icon('plus', 14)} Order</a>
      </div>
      <div class="ticket-stack-list">
        ${stack.map((o, idx) => {
          const isPrimary = idx === 0;
          const isExpanded = isPrimary || state.expandedTicketIds.has(o.id);
          return isExpanded ? expandedTicketCardHtml(o, isPrimary) : compactTicketCardHtml(o);
        }).join('')}
      </div>
      ${otherTables.length ? `
        <div class="token-history">
          <span class="th-label">Other tables</span>
          <div class="th-list">
            ${otherTables.slice(0, 8).map((o) => `<a class="token-chip" href="/track/${encodeURIComponent(o.id)}" data-link>${esc(o.tokenLabel)} · ${esc(o.table)}</a>`).join('')}
          </div>
        </div>` : ''}`;

    let wrap = existingWrap;
    if (wrap) {
      wrap.innerHTML = html;
    } else {
      $('#view').innerHTML = `<div class="container ticket-page"><div class="ticket-wrap">${html}</div></div>`;
      wrap = $('#view').querySelector('.ticket-wrap');
    }
    if (wrap) {
      wrap._sig = sig;
      if (!wrap._bound) {
        wrap._bound = true;
        wrap.addEventListener('click', async (e) => {
          const toggle = e.target.closest('[data-ticket-toggle]');
          if (toggle) {
            const tid = toggle.dataset.ticketToggle;
            if (state.expandedTicketIds.has(tid)) state.expandedTicketIds.delete(tid);
            else state.expandedTicketIds.add(tid);
            paintTicketStack();
            return;
          }
          const bellBtn = e.target.closest('[data-bell-order]');
          if (bellBtn) {
            const oid = bellBtn.dataset.bellOrder;
            try {
              await api(`/api/orders/${encodeURIComponent(oid)}/bell`, { method: 'POST', body: '{}' });
              toast('Notified', 'success');
            } catch (err) { toast(err.message, 'error'); }
            return;
          }
          if (e.target.closest('[data-print-order]')) {
            window.print();
          }
        });
      }
    }
    syncTokenLinks();
  }

  // ---------- Reception dashboard ----------
  const LABELS = {
    new: 'New', preparing: 'Preparing', ready: 'Ready', called: 'Calling', served: 'Served', cancelled: 'Cancelled',
  };

  async function renderReception() {
    $('#cart-bar').innerHTML = '';
    $('#view').innerHTML = `<div class="container" style="padding-top:40px"><div class="empty-state"><div class="big">${icon('reception', 48)}</div><h3>Loading…</h3></div></div>`;
    try {
      const data = await api('/api/orders');
      state.orders = data.orders;
      state.bells = data.bells;
      paintReception();
    } catch (err) { toast(err.message, 'error'); }
  }

  function callingBannerHtml(calling) {
    if (!calling) return '';
    return `
        <div class="calling-banner">
          <div>
            <div class="cb-kicker">${icon('bell', 13)} Now calling</div>
            <div class="cb-token">${esc(calling.tokenLabel)}</div>
            <div class="cb-msg">${calling.fulfillment === 'counter' ? 'Collect at counter' : `Table ${esc(calling.table)} · Serving`}${calling.customerName ? ` · ${esc(calling.customerName)}` : ''}</div>
          </div>
          <div class="head-actions">
            <button class="btn btn-ghost" id="reannounce" type="button">${icon('sound', 16)} Repeat</button>
            <button class="btn btn-green" id="finish-calling" type="button">${icon('check', 16)} Served</button>
          </div>
        </div>`;
  }

  function bellStripHtml(bells) {
    return bells.length ? `
          <div class="bell-strip">
            ${bells.map((b) => `
              <div class="bell-alert">${icon('bell', 15)} <span>${esc(b.table)} · ${esc(b.tokenLabel)} · ${elapsed(b.at)}</span>
                <button type="button" data-dismiss-bell="${esc(b.id)}">Dismiss</button>
              </div>`).join('')}
          </div>` : '';
  }

  function paintReception() {
    const orders = state.orders;
    const active = orders.filter((o) => !['served', 'cancelled'].includes(o.status));
    const counts = {
      new: orders.filter((o) => o.status === 'new').length,
      preparing: orders.filter((o) => o.status === 'preparing').length,
      ready: orders.filter((o) => o.status === 'ready').length,
      called: orders.filter((o) => o.status === 'called').length,
      served: orders.filter((o) => o.status === 'served').length,
    };
    const calling = orders.find((o) => o.status === 'called');
    const tabs = [
      ['active', 'Active', active.length],
      ['ready', 'Ready', counts.ready + counts.called],
      ['completed', 'Done', counts.served + orders.filter((o) => o.status === 'cancelled').length],
      ['all', 'All', orders.length],
    ];
    let shown;
    if (state.boardTab === 'active') shown = active;
    else if (state.boardTab === 'ready') shown = orders.filter((o) => ['ready', 'called'].includes(o.status));
    else if (state.boardTab === 'completed') shown = orders.filter((o) => ['served', 'cancelled'].includes(o.status));
    else shown = orders;

    let page = $('#view').querySelector('.reception-page');
    if (!page) {
      $('#view').innerHTML = `
      <div class="container reception-page">
        <div class="page-head">
          <div>
            <span class="eyebrow">${icon('tray', 14)} Live</span>
            <h1 style="margin-top:8px">Reception</h1>
          </div>
          <div class="head-actions">
            <button class="toggle-btn" id="sound-toggle" type="button">${icon('sound', 16)} Chime</button>
            <button class="toggle-btn" id="speech-toggle" type="button">${icon('voice', 16)} Voice</button>
            <button class="btn btn-primary" id="call-next" type="button">${icon('bell', 16)} Call next</button>
            <a class="btn btn-ghost" href="/qrcodes" data-link>${icon('qr', 16)} QR</a>
          </div>
        </div>

        <div class="stats-grid">
          <div class="stat-card"><small>New</small><b id="stat-new">0</b></div>
          <div class="stat-card amber"><small>Preparing</small><b id="stat-preparing">0</b></div>
          <div class="stat-card accent"><small>Ready</small><b id="stat-ready">0</b></div>
          <div class="stat-card green"><small>Served</small><b id="stat-served">0</b></div>
        </div>

        <div id="calling-banner-slot"></div>
        <div id="bell-strip-slot"></div>

        <div class="board-tabs">
          ${tabs.map(([id, label, n]) => `<button class="board-tab" data-tab="${id}" type="button">${label}<span class="count">${n}</span></button>`).join('')}
        </div>

        <div class="order-grid" id="order-grid"></div>
      </div>`;

      page = $('#view').querySelector('.reception-page');
      page.addEventListener('click', async (e) => {
        if (e.target.closest('#sound-toggle')) {
          state.soundOn = !state.soundOn;
          paintReception();
          return;
        }
        if (e.target.closest('#speech-toggle')) {
          state.speechOn = !state.speechOn;
          paintReception();
          if (state.speechOn) speak('Voice announcements enabled');
          return;
        }
        if (e.target.closest('#call-next')) {
          const next = [...state.orders].reverse().find((o) => o.status === 'ready');
          if (next) changeStatus(next.id, 'called');
          return;
        }
        if (e.target.closest('#reannounce')) {
          const cur = state.orders.find((o) => o.status === 'called');
          if (cur) {
            playChime();
            speak(`Token ${cur.tokenLabel}. ${cur.fulfillment === 'counter' ? 'Please collect your order at the counter.' : `Table ${cur.table}, your order is being served.`}`);
          }
          return;
        }
        if (e.target.closest('#finish-calling')) {
          const cur = state.orders.find((o) => o.status === 'called');
          if (cur) changeStatus(cur.id, 'served');
          return;
        }
        const tab = e.target.closest('[data-tab]');
        if (tab) {
          if (state.boardTab === tab.dataset.tab) return;
          state.boardTab = tab.dataset.tab;
          paintReception();
          return;
        }
        const bell = e.target.closest('[data-dismiss-bell]');
        if (bell) {
          try { await api(`/api/bells/${encodeURIComponent(bell.dataset.dismissBell)}`, { method: 'DELETE' }); } catch (_) {}
          return;
        }
        const statusBtn = e.target.closest('[data-status-btn]');
        if (statusBtn) changeStatus(statusBtn.dataset.orderId, statusBtn.dataset.statusBtn);
      });
    }

    $('#sound-toggle').classList.toggle('on', state.soundOn);
    $('#speech-toggle').classList.toggle('on', state.speechOn);
    $('#call-next').disabled = !counts.ready;

    const setText = (sel, val) => {
      const el = $(sel, page);
      const s = String(val);
      if (el && el.textContent !== s) el.textContent = s;
    };
    setText('#stat-new', counts.new);
    setText('#stat-preparing', counts.preparing);
    setText('#stat-ready', counts.ready + counts.called);
    setText('#stat-served', counts.served);

    const bannerSlot = $('#calling-banner-slot', page);
    const nextBanner = callingBannerHtml(calling);
    if (bannerSlot._html !== nextBanner) {
      bannerSlot.innerHTML = nextBanner;
      bannerSlot._html = nextBanner;
    }

    const bellSlot = $('#bell-strip-slot', page);
    const nextBells = bellStripHtml(state.bells);
    if (bellSlot._html !== nextBells) {
      bellSlot.innerHTML = nextBells;
      bellSlot._html = nextBells;
    }

    tabs.forEach(([id, , n]) => {
      const btn = page.querySelector(`[data-tab="${id}"]`);
      if (!btn) return;
      btn.classList.toggle('active', state.boardTab === id);
      const cnt = btn.querySelector('.count');
      if (cnt && cnt.textContent !== String(n)) cnt.textContent = n;
    });

    const grid = $('#order-grid', page);
    grid.innerHTML = shown.length
      ? groupedTableStacksHtml(shown)
      : `<div class="empty-state" style="grid-column:1/-1"><div class="big">${icon('coffee', 48)}</div><h3>No orders</h3></div>`;
  }

  const STATUS_LABELS = { new: 'New', preparing: 'Preparing', ready: 'Ready', called: 'Calling', served: 'Served', cancelled: 'Cancelled' };

  function groupedTableStacksHtml(orders) {
    const byTable = new Map();
    for (const o of orders) {
      if (!byTable.has(o.table)) byTable.set(o.table, []);
      byTable.get(o.table).push(o);
    }
    const latest = (list) => Math.max(...list.map((o) => new Date(o.createdAt).getTime()));
    return [...byTable.entries()]
      .sort((a, b) => latest(b[1]) - latest(a[1]))
      .map(([table, list]) => {
        const sorted = [...list].sort((a, b) => b.tokenNumber - a.tokenNumber);
        const counts = new Map();
        for (const o of sorted) counts.set(o.status, (counts.get(o.status) || 0) + 1);
        const pills = [...counts.entries()].map(([s, n]) =>
          `<span class="status-pill status-${s}">${STATUS_LABELS[s] || s}${n > 1 ? ` ×${n}` : ''}</span>`
        ).join('');
        return `
          <section class="table-stack" data-table="${esc(table)}">
            <div class="ts-head">
              <span class="ts-table">${icon('pin', 15)} ${esc(table)}</span>
              <span class="ts-count">${list.length} order${list.length > 1 ? 's' : ''}</span>
              <span class="ts-statuses">${pills}</span>
            </div>
            <div class="ts-cards">${sorted.map((o) => orderCardHtml(o, true)).join('')}</div>
          </section>`;
      }).join('');
  }

  function orderCardHtml(o, stacked = false) {
    const actions = {
      new: `<button class="btn btn-amber" data-status-btn="preparing" data-order-id="${o.id}" type="button">Start ${icon('arrow', 14)}</button>
            <button class="btn btn-ghost btn-sm" data-status-btn="cancelled" data-order-id="${o.id}" type="button">Cancel</button>`,
      preparing: `<button class="btn btn-green" data-status-btn="ready" data-order-id="${o.id}" type="button">${icon('check', 14)} Ready</button>
                  <button class="btn btn-ghost btn-sm" data-status-btn="cancelled" data-order-id="${o.id}" type="button">Cancel</button>`,
      ready: `<button class="btn btn-primary" data-status-btn="called" data-order-id="${o.id}" type="button">${icon('bell', 14)} Call</button>
              <button class="btn btn-ghost btn-sm" data-status-btn="served" data-order-id="${o.id}" type="button">Served</button>`,
      called: `<button class="btn btn-green" data-status-btn="served" data-order-id="${o.id}" type="button">${icon('check', 14)} Served</button>`,
      served: `<span style="font-size:12px;color:var(--muted);font-weight:600">${fmtTime(o.updatedAt)}</span>`,
      cancelled: `<span style="font-size:12px;color:var(--red);font-weight:600">Cancelled</span>`,
    }[o.status] || '';

    return `
      <article class="order-card status-${o.status} ${stacked ? 'stacked' : ''}" data-order-id="${esc(o.id)}">
        <div class="oc-top">
          <div>
            <div class="oc-token">${esc(o.tokenLabel)}</div>
            <div class="oc-time">${fmtTime(o.createdAt)} · ${elapsed(o.createdAt)}</div>
          </div>
          <span class="status-pill status-${o.status}">${LABELS[o.status] || o.status}</span>
        </div>
        <div class="oc-chips">
          <span class="chip table">${icon('pin', 12)} ${esc(o.table)}</span>
          <span class="chip ${o.fulfillment === 'counter' ? 'counter' : ''}">${o.fulfillment === 'counter' ? `${icon('cart', 12)} Counter` : `${icon('tray', 12)} Table`}</span>
          <span class="chip ${o.payment && o.payment.status === 'paid' ? 'paid' : 'due'}">${o.payment && o.payment.status === 'paid' ? `${icon('check', 12)} Paid` : `${icon('clock', 12)} Due`}</span>
          ${o.customerName ? `<span class="chip">${icon('user', 12)} ${esc(o.customerName)}</span>` : ''}
        </div>
        <div class="oc-items">
          ${o.items.map((it) => `<div><span>${it.quantity} × ${esc(it.name)}${it.options && it.options.length ? `<small>${esc(it.options.map((x) => x.label).join(', '))}</small>` : ''}${it.notes ? `<small style="color:var(--accent-dark)">Note: ${esc(it.notes)}</small>` : ''}</span><b>${money(it.lineTotal)}</b></div>`).join('')}
        </div>
        <div class="oc-foot">
          <span class="oc-total">${money(o.total)}</span>
          <div class="oc-actions">${actions}</div>
        </div>
      </article>`;
  }

  async function changeStatus(orderId, status) {
    try {
      const { order } = await api(`/api/orders/${encodeURIComponent(orderId)}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      state.orders = state.orders.map((o) => (o.id === order.id ? order : o));
      paintReception();
      if (status === 'ready' || status === 'called') playChime();
      if (status === 'called') {
        speak(`Token ${order.tokenLabel}. ${order.fulfillment === 'counter' ? 'Please collect your order at the counter.' : `Table ${order.table}, your order is being served.`}`);
      }
      await refreshReception();
    } catch (err) { toast(err.message, 'error'); }
  }

  async function refreshReception() {
    if (!location.pathname.startsWith('/reception')) return;
    try {
      const data = await api('/api/orders');
      state.orders = data.orders;
      state.bells = data.bells;
      paintReception();
    } catch (_) {}
  }

  // ---------- Printable QR codes ----------
  async function renderQrPage() {
    $('#cart-bar').innerHTML = '';
    $('#view').innerHTML = `<div class="container" style="padding-top:40px"><div class="empty-state"><div class="big">${icon('qr', 48)}</div><h3>Loading…</h3></div></div>`;
    try {
      const { tables } = await api('/api/tables');
      state.boot.tables = tables;
      paintQrPage();
    } catch (err) { toast(err.message, 'error'); }
  }

  function qrCardHtml(t) {
    return `
            <div class="qr-card" data-table-code="${esc(t)}">
              <div class="qrc-label">${esc(state.boot.config.cafeName)}</div>
              <div class="qrc-table">${esc(t)}</div>
              <img src="/api/tables/${encodeURIComponent(t)}/qr.svg" alt="QR for ${esc(t)}" />
              <div class="qrc-hint">Scan to order</div>
              <div class="qrc-actions no-print">
                <button class="btn btn-ghost btn-sm" data-png="${esc(t)}" type="button">${icon('download', 14)} PNG</button>
                <button class="btn btn-ghost btn-sm" data-remove-table="${esc(t)}" type="button" title="Remove table">${icon('close', 14)}</button>
              </div>
            </div>`;
  }

  function paintQrPage() {
    const tables = state.boot.tables;
    let grid = $('#view').querySelector('.qr-grid');
    if (!grid) {
      $('#view').innerHTML = `
      <div class="container qr-page">
        <div class="page-head">
          <div>
            <span class="eyebrow">${icon('qr', 14)} Table codes</span>
            <h1 style="margin-top:8px">Table QR</h1>
            <p>Scan to open the menu for that table.</p>
          </div>
          <div class="head-actions no-print">
            <button class="btn btn-primary" id="print-qr" type="button">${icon('print', 16)} Print all</button>
          </div>
        </div>
        <div class="qr-toolbar no-print">
          <input class="text-input" id="new-table" maxlength="12" placeholder="e.g. T13" />
          <button class="btn btn-dark btn-sm" id="add-table" type="button">${icon('plus', 14)} Add</button>
          <button class="btn btn-ghost btn-sm" id="bulk-tables" type="button">T01–T20</button>
          <span class="qr-url">${esc(location.origin)}/</span>
        </div>
        <div class="qr-grid"></div>
      </div>`;

      grid = $('#view').querySelector('.qr-grid');
      $('#print-qr').addEventListener('click', () => window.print());
      $('#add-table').addEventListener('click', async () => {
        const input = $('#new-table');
        const code = input.value.trim().toUpperCase();
        if (!/^[A-Z0-9-]{1,12}$/.test(code)) return toast('Use a code like T13', 'error');
        const ok = await saveTables([...state.boot.tables, code]);
        if (ok) input.value = '';
      });
      $('#new-table').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#add-table').click(); });
      $('#bulk-tables').addEventListener('click', () => {
        const bulk = Array.from({ length: 20 }, (_, i) => `T${String(i + 1).padStart(2, '0')}`);
        saveTables([...new Set([...state.boot.tables, ...bulk])]);
      });
      grid.addEventListener('click', async (e) => {
        const png = e.target.closest('[data-png]');
        if (png) { downloadQrPng(png.dataset.png); return; }
        const rem = e.target.closest('[data-remove-table]');
        if (rem) {
          const code = rem.dataset.removeTable;
          if (!confirm(`Remove table ${code}?`)) return;
          await saveTables(state.boot.tables.filter((t) => t !== code));
        }
      });
    }

    const existing = new Map();
    grid.querySelectorAll('.qr-card[data-table-code]').forEach((el) => existing.set(el.dataset.tableCode, el));
    const tableSet = new Set(tables);
    existing.forEach((el, code) => { if (!tableSet.has(code)) el.remove(); });

    let cursor = grid.firstElementChild;
    for (const t of tables) {
      const el = existing.get(t);
      if (el) {
        if (el !== cursor) grid.insertBefore(el, cursor);
        else cursor = cursor.nextElementSibling;
      } else {
        const tmp = document.createElement('div');
        tmp.innerHTML = qrCardHtml(t).trim();
        grid.insertBefore(tmp.firstElementChild, cursor);
      }
    }
  }

  async function downloadQrPng(code) {
    try {
      const svg = await fetch(`/api/tables/${encodeURIComponent(code)}/qr.svg`).then((r) => r.text());
      const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
      const img = new Image();
      await new Promise((resolve, reject) => { img.onload = resolve; img.onerror = reject; img.src = url; });
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 600;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, 600, 600);
      ctx.drawImage(img, 0, 0, 600, 600);
      URL.revokeObjectURL(url);
      const a = document.createElement('a');
      a.href = canvas.toDataURL('image/png');
      a.download = `QR-${code}.png`;
      a.click();
    } catch (_) { toast('Could not download QR', 'error'); }
  }

  async function saveTables(tables) {
    try {
      const data = await api('/api/tables', { method: 'POST', body: JSON.stringify({ tables }) });
      state.boot.tables = data.tables;
      paintQrPage();
      toast('Updated', 'success');
      return true;
    } catch (err) {
      toast(err.message, 'error');
      return false;
    }
  }

  function syncTableOrderEvent(order) {
    if (!order || !order.table) return;
    const prev = Array.isArray(state.tableOrdersByTable[order.table]) ? state.tableOrdersByTable[order.table] : [];
    const next = [order, ...prev.filter((o) => o.id !== order.id)]
      .sort(orderSortDesc)
      .slice(0, 12);
    saveTableOrdersCache(order.table, next);
    if (order.table === state.table) {
      state.tableOrders = next;
      if (currentMenuTable() === order.table) {
        renderMenuTokenStrip();
        syncTokenLinks();
      } else if (location.pathname === '/' && !currentMenuTable()) {
        syncHomeTicketUI();
        syncTokenLinks();
      }
    }
    if (location.pathname.startsWith('/track/') && state.activeOrder && state.activeOrder.table === order.table) {
      if (state.activeOrder.id === order.id) state.activeOrder = order;
      paintTicketStack();
      syncTokenLinks();
    }
  }

  // ---------- Real-time events (WebSocket) ----------
  function handleEvent(event, data) {
    if (event === 'order:new') {
      const { order } = data;
      state.orders = [order, ...state.orders.filter((o) => o.id !== order.id)];
      syncTableOrderEvent(order);
      if (location.pathname.startsWith('/reception')) {
        paintReception();
        playChime();
      }
    } else if (event === 'order:updated') {
      const { order } = data;
      state.orders = state.orders.map((o) => (o.id === order.id ? order : o));
      syncTableOrderEvent(order);
      if (location.pathname.startsWith('/reception')) {
        paintReception();
        if (order.status === 'called') playChime();
      }
      if (state.activeOrderId === order.id && location.pathname.startsWith('/track/')) {
        if (order.status === 'called') playChime();
        state.activeOrder = order;
        paintTicket(order);
        if (order.status === 'called') toast(`Calling ${order.tokenLabel}`, 'success');
      }
    } else if (event === 'announcement') {
      if (location.pathname.startsWith('/reception')) speak(data.text);
    } else if (event === 'bell:new') {
      state.bells = [...state.bells, data.bell];
      if (location.pathname.startsWith('/reception')) { paintReception(); playChime(); }
    } else if (event === 'bell:cleared') {
      state.bells = state.bells.filter((b) => b.id !== data.id);
      if (location.pathname.startsWith('/reception')) paintReception();
    } else if (event === 'tables:updated') {
      state.boot.tables = data.tables;
      if (!state.tableLocked && !data.tables.includes(state.table) && data.tables.length) {
        activateTable(data.tables[0]);
      }
      if (location.pathname.startsWith('/qrcodes')) paintQrPage();
    }
  }

  let eventSocket = null;
  function connectEvents() {
    if (eventSocket) {
      const old = eventSocket;
      eventSocket = null;
      try { old.close(); } catch (_) {}
    }
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const tag = socketTag();
    let qs;
    if (tag === 'organizer') qs = 'organizer=1';
    else if (tag.startsWith('track:')) {
      const tbl = state.activeOrder && state.activeOrder.table ? state.activeOrder.table : '';
      qs = `order=${encodeURIComponent(state.activeOrderId || '')}${tbl ? `&table=${encodeURIComponent(tbl)}` : ''}`;
    } else if (tag.startsWith('table:')) qs = `table=${encodeURIComponent(state.table)}`;
    else qs = `order=${encodeURIComponent(state.activeOrderId || '')}`;
    const ws = new WebSocket(`${proto}//${location.host}/api/events?${qs}`);
    eventSocket = ws;
    ws.addEventListener('open', () => { state.live = true; });
    ws.addEventListener('close', () => {
      state.live = false;
      if (eventSocket === ws) setTimeout(connectEvents, 2500);
    });
    ws.addEventListener('message', (e) => {
      try {
        const msg = JSON.parse(e.data);
        handleEvent(msg.event, msg.data);
      } catch (_) {}
    });
  }

  // ---------- Global click delegation ----------
  document.addEventListener('click', (e) => {
    if (!e.target.closest('#filter-wrap')) closeFilterPopover();
    const link = e.target.closest('[data-link]');
    if (link && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
      e.preventDefault();
      navigate(link.getAttribute('href'));
      return;
    }
    const add = e.target.closest('[data-add]');
    if (add) { e.stopPropagation(); quickChange(add.dataset.add, 1); return; }
    const inc = e.target.closest('[data-inc]');
    if (inc) { e.stopPropagation(); quickChange(inc.dataset.inc, 1); return; }
    const dec = e.target.closest('[data-dec]');
    if (dec) { e.stopPropagation(); quickChange(dec.dataset.dec, -1); return; }
    const ask = e.target.closest('[data-ask]');
    if (ask) { toast(`Ask our staff for ${ask.dataset.ask} price`); return; }
    const card = e.target.closest('[data-item]');
    if (card) openItemModal(card.dataset.item);
  });

  window.addEventListener('popstate', () => {
    route();
    renderTopbar();
    renderBottomNav();
    const tag = socketTag();
    if (state.socketTag !== tag) {
      state.socketTag = tag;
      connectEvents();
    }
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeModal(); closeDrawer(); closeFilterPopover(); } });

  // Fallback polling when WebSocket is unavailable
  setInterval(() => {
    if (!state.live) {
      if (location.pathname.startsWith('/reception')) refreshReception();
      else if (location.pathname.startsWith('/track/') && state.activeOrderId) {
        api(`/api/orders/${encodeURIComponent(state.activeOrderId)}`).then(({ order }) => {
          state.activeOrder = order;
          syncTableOrderEvent(order);
          if ($('#view').querySelector('.ticket-wrap')) paintTicketStack();
        }).catch(() => {});
        if (state.activeOrder && state.activeOrder.table) loadTableOrders(state.activeOrder.table);
      } else if (currentMenuTable()) {
        loadTableOrders(state.table);
      }
    }
  }, 8000);

  // ---------- Boot ----------
  async function init() {
    try {
      state.boot = await api('/api/bootstrap');
      try { state.organizer = (await api('/api/auth/session')).authenticated; } catch (_) {}
      const qTable = normalizeTable(new URLSearchParams(location.search).get('table'));
      if (!qTable && !state.boot.tables.includes(state.table) && state.boot.tables.length) {
        activateTable(state.boot.tables[0]);
      } else {
        activateTable(qTable || state.table);
      }
      state.socketTag = socketTag();
      route();
      renderTopbar();
      renderBottomNav();
      connectEvents();
    } catch (err) {
      $('#view').innerHTML = `<div class="container" style="padding-top:60px"><div class="empty-state"><div class="big">${icon('warning', 48)}</div><h3>Server unavailable</h3><p>${esc(err.message)}</p></div></div>`;
    }
  }

  init();
})();
