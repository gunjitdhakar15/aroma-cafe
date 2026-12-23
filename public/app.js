/* =========================================================
   Aroma — QR table ordering frontend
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

  const state = {
    boot: null,
    table: localStorage.getItem('aroma_table') || 'T01',
    cart: JSON.parse(localStorage.getItem('aroma_cart') || '[]'),
    activeOrderId: localStorage.getItem('aroma_order') || null,
    activeOrder: null,
    orders: [],
    bells: [],
    category: 'all',
    filter: 'all',
    search: '',
    boardTab: 'active',
    modalItem: null,
    modalSelections: {},
    modalQty: 1,
    modalNotes: '',
    fulfillment: 'table',
    paymentMethod: 'counter',
    customerName: '',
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
    localStorage.setItem('aroma_cart', JSON.stringify(state.cart));
    renderCartBar();
    renderMenuCards();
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
      localStorage.setItem('aroma_order', state.activeOrderId);
      return renderTicket();
    }
    const qTable = new URLSearchParams(location.search).get('table');
    if (qTable) {
      state.table = qTable.toUpperCase();
      state.tableLocked = true;
      localStorage.setItem('aroma_table', state.table);
      return renderMenu();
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
    const tag = socketTag();
    if (state.socketTag !== tag) {
      state.socketTag = tag;
      connectEvents();
    }
  }

  function socketTag() {
    const path = location.pathname;
    return state.organizer && (path.startsWith('/reception') || path.startsWith('/qrcodes'))
      ? 'organizer'
      : `order:${state.activeOrderId || ''}`;
  }

  function renderTopbar() {
    const path = location.pathname;
    const isHome = path === '/' && !location.search.includes('table=');
    const isMenu = path.startsWith('/track/') || (path === '/' && !isHome);
    const isOrganizerView = state.organizer && (path.startsWith('/reception') || path.startsWith('/qrcodes'));
    const cfg = state.boot.config;
    $('#topbar').innerHTML = `
      <div class="container topbar-inner">
        <a class="brand" href="${isHome ? '/' : `/?table=${encodeURIComponent(state.table)}`}" data-link>
          <div class="brand-mark">${icon('brand', 28)}</div>
          <div>
            <div class="brand-name">${esc(cfg.cafeName)}</div>
            <div class="brand-tag">${esc(cfg.tagline)}</div>
          </div>
        </a>
        ${isHome ? '' : `
        <nav class="nav">
          ${isMenu ? (state.tableLocked
            ? `<span class="table-pill" title="Table locked from your QR">${icon('pin', 15)} Table <b>${esc(state.table)}</b></span>`
            : `<label class="table-pill" title="Table number">${icon('pin', 15)} Table
                <select id="table-select" aria-label="Select table">
                  ${[...new Set([state.table, ...state.boot.tables])].map((t) =>
                    `<option value="${esc(t)}" ${t === state.table ? 'selected' : ''}>${esc(t)}</option>`
                  ).join('')}
                </select>
              </label>`) : ''}
          <a class="nav-link ${isMenu ? 'active' : ''}" href="/?table=${encodeURIComponent(state.table)}" data-link>${icon('menu', 16)} <span class="nav-text">Menu</span></a>
          ${state.activeOrderId && !state.organizer ? `<a class="nav-link ${path.startsWith('/track/') ? 'active' : ''}" href="/track/${encodeURIComponent(state.activeOrderId)}" data-link>${icon('token', 16)} <span class="nav-text">My token</span></a>` : ''}
          ${state.organizer ? `
            <a class="nav-link ${path.startsWith('/reception') ? 'active' : ''}" href="/reception" data-link>${icon('reception', 16)} <span class="nav-text">Reception</span></a>
            <a class="nav-link ${path.startsWith('/qrcodes') ? 'active' : ''}" href="/qrcodes" data-link>${icon('qr', 16)} <span class="nav-text">Table QR</span></a>
            <button class="nav-link" id="signout-btn" type="button" title="Sign out">${icon('close', 16)}</button>` : ''}
        </nav>`}
      </div>`;

    const sel = $('#table-select');
    if (sel) sel.addEventListener('change', (e) => {
      state.table = e.target.value;
      localStorage.setItem('aroma_table', state.table);
      navigate(`/?table=${encodeURIComponent(state.table)}`);
    });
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
        <input class="text-input" id="login-email" type="email" autocomplete="username" required placeholder="organizer@aroma.cafe" />
        <label class="field-label" for="login-pass" style="margin-top:12px">Password</label>
        <input class="text-input" id="login-pass" type="password" autocomplete="current-password" required placeholder="••••••••" />
        <p class="login-error" id="login-error"></p>
        <button class="btn btn-dark btn-lg btn-block" type="submit" style="margin-top:12px">${icon('arrow', 16)} Sign in</button>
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
  }

  function renderHome() {
    $('#cart-bar').innerHTML = '';
    $('#view').innerHTML = `
      <div class="home-wrap">
        <div class="home-card" id="home-card">
          <div class="home-mark">${icon('brand', 52)}</div>
          <span class="eyebrow" style="margin-top:14px">${icon('sparkle', 14)} ${esc(state.boot.config.greeting)}</span>
          <h1 class="home-title">${esc(state.boot.config.cafeName)}</h1>
          <p class="home-tag">${esc(state.boot.config.tagline)}</p>
          <div class="home-actions">
            <button class="btn btn-primary btn-lg btn-block" id="home-customer" type="button">${icon('menu', 18)} Continue as customer</button>
            <button class="btn btn-ghost btn-lg btn-block" id="home-organizer" type="button">${icon('reception', 18)} Organizer login</button>
            ${state.organizer ? '<a class="btn btn-dark btn-block" href="/reception" data-link>Open reception</a>' : ''}
          </div>
        </div>
      </div>`;
    $('#home-customer').addEventListener('click', () => {
      $('#home-card').innerHTML = `
        <div class="home-mark">${icon('brand', 52)}</div>
        <h1 class="home-title" style="font-size:32px">Your table</h1>
        <p class="home-tag">Choose where you're seated</p>
        <div class="table-picker" id="table-picker">
          ${state.boot.tables.map((t) => `<button class="table-choice ${t === state.table ? 'selected' : ''}" data-table="${esc(t)}" type="button">${esc(t)}</button>`).join('')}
        </div>
        <button class="btn btn-ghost btn-block" id="home-back" type="button" style="margin-top:16px">Back</button>`;
      $('#table-picker').querySelectorAll('[data-table]').forEach((b) => b.addEventListener('click', () => {
        navigate(`/?table=${encodeURIComponent(b.dataset.table)}`);
      }));
      $('#home-back').addEventListener('click', renderHome);
    });
    $('#home-organizer').addEventListener('click', () => {
      $('#home-card').innerHTML = `
        <div class="home-mark">${icon('brand', 52)}</div>
        <h1 class="home-title" style="font-size:32px">${esc(state.boot.config.cafeName)}</h1>
        <p class="home-tag">Organizer sign in</p>
        ${loginFormHtml('/reception', true)}`;
      bindLoginForm('/reception', renderHome);
    });
  }

  function renderLoginGate(redirectTo) {
    $('#cart-bar').innerHTML = '';
    $('#view').innerHTML = `
      <div class="home-wrap">
        <div class="home-card">
          <div class="home-mark">${icon('brand', 52)}</div>
          <h1 class="home-title" style="font-size:32px">${esc(state.boot.config.cafeName)}</h1>
          <p class="home-tag">Organizer sign in</p>
          ${loginFormHtml(redirectTo)}
        </div>
      </div>`;
    bindLoginForm(redirectTo);
  }

  // ---------- Menu view ----------
  function renderMenu() {
    $('#cart-bar').innerHTML = '';
    const cfg = state.boot.config;
    $('#view').innerHTML = `
      <section class="hero container">
        <div class="hero-copy">
          <span class="eyebrow">${icon('sparkle', 14)} ${esc(cfg.greeting)}</span>
          <h1>Good food, <em>zero waiting</em> in line.</h1>
          <p>Choose from your table. We'll call your token when it's ready.</p>
          <div class="steps">
            <div class="step"><b>1</b> Scan</div>
            <div class="step"><b>2</b> Order</div>
            <div class="step"><b>3</b> Get token</div>
          </div>
        </div>
        <div class="hero-card">
          <div class="hc-top">
            <div>
              <div class="hc-label">Table</div>
              <div class="hc-table">${esc(state.table)}</div>
            </div>
            <div class="hc-pill">${icon('tray', 14)} Dine-in</div>
          </div>
          <div class="hc-bottom">
            <span>${esc(cfg.address)}</span>
          </div>
        </div>
      </section>

      <section class="container">
        <div class="menu-controls">
          <div class="search-row">
            <label class="search-box"><span>${icon('search', 17)}</span><input id="dish-search" type="search" placeholder="Search menu" value="${esc(state.search)}" /></label>
            <button class="btn btn-ghost" id="open-cart-btn" type="button">${icon('cart', 16)} <b id="ctrl-cart-count">${cartCount()}</b></button>
          </div>
          <div class="category-rail" id="category-rail">
            <button class="cat-chip ${state.category === 'all' ? 'active' : ''}" data-cat="all" type="button">${icon('sparkle', 18)} All</button>
            ${state.boot.categories.map((c) => `
              <button class="cat-chip ${state.category === c.id ? 'active' : ''}" data-cat="${esc(c.id)}" type="button">
                ${icon(c.icon, 19)}${esc(c.name)}
              </button>`).join('')}
          </div>
          <div class="filter-group" id="filter-group">
            ${[['all', 'sparkle', 'All'], ['bestseller', 'star', 'Popular'], ['veg', 'leaf', 'Veg'], ['vegan', 'leaf', 'Vegan'], ['quick', 'snow', 'Cold']].map(([id, ico, label]) => `
              <button class="filter-chip ${state.filter === id ? 'active' : ''}" data-filter="${id}" type="button">${icon(ico, 14)} ${label}</button>
            `).join('')}
          </div>
        </div>

        <div class="section-head">
          <h2 id="section-title">${icon('menu', 20)} Menu</h2>
          <small id="section-count"></small>
        </div>
        <div class="menu-grid" id="menu-grid"></div>
      </section>`;

    $('#dish-search').addEventListener('input', (e) => {
      state.search = e.target.value;
      renderMenuCards();
    });
    $('#category-rail').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-cat]');
      if (!btn) return;
      state.category = btn.dataset.cat;
      renderMenu();
    });
    $('#filter-group').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-filter]');
      if (!btn) return;
      state.filter = btn.dataset.filter;
      renderMenu();
    });
    $('#open-cart-btn').addEventListener('click', openCartDrawer);
    renderMenuCards();
    renderCartBar();
  }

  function filteredItems() {
    const q = state.search.trim().toLowerCase();
    return state.boot.items.filter((item) => {
      if (state.category !== 'all' && item.category !== state.category) return false;
      if (state.filter === 'bestseller' && !item.tags.includes('Bestseller')) return false;
      if (state.filter === 'veg' && !item.tags.some((t) => /veg/i.test(t))) return false;
      if (state.filter === 'vegan' && !item.tags.includes('Vegan')) return false;
      if (state.filter === 'quick' && !item.tags.some((t) => /cold|iced/i.test(t))) return false;
      if (q && !`${item.name} ${item.description} ${item.tags.join(' ')}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }

  function renderMenuCards() {
    const grid = $('#menu-grid');
    if (!grid) return;
    const list = filteredItems();
    const cat = state.boot.categories.find((c) => c.id === state.category);
    $('#section-title').innerHTML = cat ? `${icon(cat.icon, 21)} ${esc(cat.name)}` : `${icon('menu', 20)} Menu`;
    $('#section-count').textContent = `${list.length} items`;
    const ctrlCount = $('#ctrl-cart-count');
    if (ctrlCount) ctrlCount.textContent = cartCount();

    if (!list.length) {
      grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1"><div class="big">${icon('empty', 48)}</div><h3>No items found</h3></div>`;
      return;
    }

    grid.innerHTML = list.map((item) => {
      const inCart = state.cart.filter((c) => c.itemId === item.id).reduce((n, c) => n + c.quantity, 0);
      const best = item.tags.includes('Bestseller');
      return `
        <article class="dish-card" data-item="${esc(item.id)}">
          <div class="dish-visual tint-${esc(item.tint)}">
            ${best ? `<span class="badge">${icon('star', 12)} Popular</span>` : ''}
            ${icon(item.icon, 72)}
          </div>
          <div class="dish-body">
            <div class="dish-title-row">
              <h3 class="dish-name">${esc(item.name)}</h3>
              <span class="dish-price">${money(item.price)}</span>
            </div>
            <p class="dish-desc">${esc(item.description)}</p>
            <div class="dish-foot">
              <div class="tags">${item.tags.filter((t) => t !== 'Bestseller').slice(0, 2).map((t) => `<span class="tag ${esc(t.toLowerCase())}">${esc(t)}</span>`).join('')}</div>
              ${inCart
                ? `<div class="qty-in-card"><button type="button" data-dec="${esc(item.id)}" aria-label="Remove one">${icon('minus', 14)}</button>${inCart}<button type="button" data-inc="${esc(item.id)}" aria-label="Add one">${icon('plus', 14)}</button></div>`
                : `<button class="add-btn" data-add="${esc(item.id)}" type="button" aria-label="Add ${esc(item.name)}">${icon('plus', 18)}</button>`}
            </div>
          </div>
        </article>`;
    }).join('');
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

  // ---------- Item detail modal ----------
  function openItemModal(itemId) {
    const item = findItem(itemId);
    if (!item) return;
    state.modalItem = item;
    state.modalSelections = defaultSelections(item);
    state.modalQty = 1;
    state.modalNotes = '';
    renderItemModal();
  }

  function renderItemModal() {
    const item = state.modalItem;
    if (!item) return;
    const unit = computeUnitPrice(item, state.modalSelections);
    $('#modal-root').innerHTML = `
      <div class="overlay" id="item-overlay">
        <div class="modal" role="dialog" aria-modal="true">
          <button class="modal-close" id="close-modal" type="button" aria-label="Close">${icon('close', 18)}</button>
          <div class="modal-hero tint-${esc(item.tint)}">${icon(item.icon, 96)}</div>
          <div class="modal-content">
            <div class="tags" style="margin-bottom:8px">${item.tags.map((t) => `<span class="tag ${esc(t.toLowerCase())}">${esc(t)}</span>`).join('')}</div>
            <h2>${esc(item.name)}</h2>
            <p class="modal-desc">${esc(item.description)}</p>
            ${(item.options || []).map((group) => `
              <div class="option-group" data-group="${esc(group.id)}">
                <div class="option-group-label">${esc(group.name)}</div>
                <div class="option-pills">
                  ${group.options.map((opt) => {
                    const cur = state.modalSelections[group.id];
                    const selected = Array.isArray(cur) ? cur.includes(opt.id) : cur === opt.id;
                    return `<button type="button" class="option-pill ${selected ? 'selected' : ''}" data-group="${esc(group.id)}" data-opt="${esc(opt.id)}" data-multi="${group.multiple ? '1' : '0'}">
                      ${esc(opt.label)}${opt.price ? `<small>+${money(opt.price)}</small>` : ''}
                    </button>`;
                  }).join('')}
                </div>
              </div>`).join('')}
            <div class="option-group">
              <div class="option-group-label">Note</div>
              <textarea class="notes-input" id="item-notes" maxlength="200" placeholder="Any notes?">${esc(state.modalNotes)}</textarea>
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
        </div>
      </div>`;

    $('#item-overlay').addEventListener('click', (e) => { if (e.target.id === 'item-overlay') closeModal(); });
    $('#close-modal').addEventListener('click', closeModal);
    $('#modal-dec').addEventListener('click', () => { state.modalQty = Math.max(1, state.modalQty - 1); renderItemModal(); });
    $('#modal-inc').addEventListener('click', () => { state.modalQty = Math.min(20, state.modalQty + 1); renderItemModal(); });
    $('#item-notes').addEventListener('input', (e) => { state.modalNotes = e.target.value; });
    $('#modal-add').addEventListener('click', () => {
      addToCart(item, state.modalSelections, state.modalQty, state.modalNotes.trim());
      closeModal();
      toast('Added', 'success');
    });
    $('#modal-root').querySelectorAll('.option-pill').forEach((pill) => {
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
        renderItemModal();
      });
    });
  }

  function closeModal() { state.modalItem = null; $('#modal-root').innerHTML = ''; }

  // ---------- Cart bar & drawer ----------
  function renderCartBar() {
    const wrap = $('#cart-bar');
    if (!wrap) return;
    if (!cartCount() || location.pathname.startsWith('/reception') || location.pathname.startsWith('/qrcodes') || location.pathname.startsWith('/track/')) {
      wrap.innerHTML = '';
      return;
    }
    wrap.innerHTML = `
      <div class="cart-bar-wrap">
        <div class="cart-bar">
          <div class="cb-qty">${cartCount()}</div>
          <div class="cb-text">${cartCount()} item${cartCount() > 1 ? 's' : ''} <small>${money(cartTotal())}</small></div>
          <button class="btn btn-primary" id="cart-bar-btn" type="button">Order ${icon('arrow', 15)}</button>
        </div>
      </div>`;
    $('#cart-bar-btn').addEventListener('click', openCartDrawer);
  }

  function openCartDrawer() {
    renderCartDrawer();
  }

  function closeDrawer() { $('#drawer-root').innerHTML = ''; }

  function renderCartDrawer() {
    if (!cartCount()) { toast('Order is empty'); return; }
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
            ${state.cart.map((line) => `
              <div class="cart-item">
                <div class="ci-emoji tint-${esc(line.tint)}">${icon(line.icon, 26)}</div>
                <div class="ci-main">
                  <div class="ci-name">${esc(line.name)}</div>
                  ${selectionsSummary(line) ? `<div class="ci-opts">${esc(selectionsSummary(line))}</div>` : ''}
                  ${line.notes ? `<div class="ci-notes">“${esc(line.notes)}”</div>` : ''}
                  <div class="ci-bottom">
                    <div class="mini-stepper">
                      <button type="button" data-ci-dec="${line.uid}">${icon('minus', 13)}</button>${line.quantity}
                      <button type="button" data-ci-inc="${line.uid}">${icon('plus', 13)}</button>
                    </div>
                    <b>${money(line.unitPrice * line.quantity)}</b>
                  </div>
                </div>
              </div>`).join('')}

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
            <div class="bill-row"><span>Subtotal</span><span>${money(subtotal)}</span></div>
            <div class="bill-row"><span>Taxes (${Math.round(cfg.taxRate * 100)}%)</span><span>${money(tax)}</span></div>
            <div class="bill-row total"><span>Total</span><span>${money(subtotal + tax)}</span></div>
            <button class="btn btn-primary btn-lg btn-block" id="place-order" type="button" style="margin-top:14px">
              Place order · ${money(subtotal + tax)}
            </button>
          </div>
        </aside>
      </div>`;

    $('#drawer-overlay').addEventListener('click', (e) => { if (e.target.id === 'drawer-overlay') closeDrawer(); });
    $('#close-drawer').addEventListener('click', closeDrawer);
    $('#customer-name').addEventListener('input', (e) => { state.customerName = e.target.value; });
    $('#drawer-root').querySelectorAll('[data-ci-inc]').forEach((b) => b.addEventListener('click', () => changeCartLine(b.dataset.ciInc, 1)));
    $('#drawer-root').querySelectorAll('[data-ci-dec]').forEach((b) => b.addEventListener('click', () => changeCartLine(b.dataset.ciDec, -1)));
    $('#drawer-root').querySelectorAll('[data-fulfill]').forEach((c) => c.addEventListener('click', () => {
      state.fulfillment = c.dataset.fulfill;
      renderCartDrawer();
    }));
    $('#drawer-root').querySelectorAll('[data-pay]').forEach((c) => c.addEventListener('click', () => {
      if (c.dataset.pay === 'online' && !state.boot.payments.enabled) return;
      state.paymentMethod = c.dataset.pay;
      renderCartDrawer();
    }));
    $('#place-order').addEventListener('click', placeOrder);
  }

  function changeCartLine(uid, delta) {
    const idx = state.cart.findIndex((c) => c.uid === uid);
    if (idx === -1) return;
    state.cart[idx].quantity += delta;
    if (state.cart[idx].quantity <= 0) state.cart.splice(idx, 1);
    saveCart();
    renderCartDrawer();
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
    state.cart = [];
    localStorage.removeItem('aroma_cart');
    state.customerName = '';
    state.activeOrderId = order.id;
    localStorage.setItem('aroma_order', order.id);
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

  async function renderTicket() {
    $('#cart-bar').innerHTML = '';
    const id = state.activeOrderId;
    $('#view').innerHTML = `<div class="container ticket-page"><div class="ticket-wrap"><div class="empty-state"><div class="big">${icon('clock', 48)}</div><h3>Loading…</h3></div></div></div>`;
    try {
      const { order } = await api(`/api/orders/${encodeURIComponent(id)}`);
      state.activeOrder = order;
      paintTicket(order);
    } catch (err) {
      $('#view').innerHTML = `
        <div class="container ticket-page"><div class="ticket-wrap">
          <div class="ticket-card"><div class="ticket-body empty-state">
            <div class="big">${icon('ticketEmpty', 48)}</div><h3>Token not found</h3>
            <div style="margin-top:18px"><a class="btn btn-primary" href="/" data-link>Menu</a></div>
          </div></div>
        </div></div>`;
    }
  }

  function paintTicket(order) {
    const info = { ...(STATUS_INFO[order.status] || STATUS_INFO.new) };
    if (order.status === 'called') {
      info.sub = order.fulfillment === 'counter'
        ? 'Collect at the counter.'
        : `On the way to Table ${order.table}.`;
    }
    const stepIndex = TIMELINE.findIndex(([s]) => s === order.status);
    const msg = order.fulfillment === 'counter'
      ? 'Show this token at the counter.'
      : `Table ${esc(order.table)} · served to you`;
    $('#view').innerHTML = `
      <div class="container ticket-page">
        <div class="ticket-wrap">
          <div class="ticket-card">
            <div class="ticket-top">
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
                <div class="meta-box"><small>Time</small><b>~${order.estimatedMinutes} min</b></div>
              </div>
              <div class="ticket-items">
                ${order.items.map((it) => `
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
                <button class="btn btn-ghost" id="bell-btn" type="button" ${['served', 'cancelled'].includes(order.status) ? 'disabled' : ''}>${icon('bell', 16)} Bell</button>
                <button class="btn btn-ghost" id="print-token" type="button">${icon('print', 16)} Print</button>
                <a class="btn btn-dark" href="/?table=${encodeURIComponent(order.table)}" data-link style="margin-left:auto">${icon('plus', 16)} Order</a>
              </div>
            </div>
          </div>
        </div>
      </div>`;

    $('#bell-btn').addEventListener('click', async () => {
      try {
        await api(`/api/orders/${encodeURIComponent(order.id)}/bell`, { method: 'POST', body: '{}' });
        toast('Notified', 'success');
      } catch (err) { toast(err.message, 'error'); }
    });
    $('#print-token').addEventListener('click', () => window.print());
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

    $('#view').innerHTML = `
      <div class="container">
        <div class="page-head">
          <div>
            <span class="eyebrow">${icon('tray', 14)} Live</span>
            <h1 style="margin-top:8px">Reception</h1>
          </div>
          <div class="head-actions">
            <button class="toggle-btn ${state.soundOn ? 'on' : ''}" id="sound-toggle" type="button">${icon('sound', 16)} Chime</button>
            <button class="toggle-btn ${state.speechOn ? 'on' : ''}" id="speech-toggle" type="button">${icon('voice', 16)} Voice</button>
            <button class="btn btn-primary" id="call-next" type="button" ${counts.ready ? '' : 'disabled'}>${icon('bell', 16)} Call next</button>
            <a class="btn btn-ghost" href="/qrcodes" data-link>${icon('qr', 16)} QR</a>
          </div>
        </div>

        <div class="stats-grid">
          <div class="stat-card"><small>New</small><b>${counts.new}</b></div>
          <div class="stat-card amber"><small>Preparing</small><b>${counts.preparing}</b></div>
          <div class="stat-card accent"><small>Ready</small><b>${counts.ready + counts.called}</b></div>
          <div class="stat-card green"><small>Served</small><b>${counts.served}</b></div>
        </div>

        <div class="calling-banner ${calling ? '' : 'idle'}">
          <div>
            <div class="cb-kicker">${calling ? `${icon('bell', 13)} Now calling` : 'Idle'}</div>
            <div class="cb-token">${calling ? esc(calling.tokenLabel) : '—'}</div>
            <div class="cb-msg">${calling ? `${calling.fulfillment === 'counter' ? 'Collect at counter' : `Table ${esc(calling.table)} · Serving`}${calling.customerName ? ` · ${esc(calling.customerName)}` : ''}` : ''}</div>
          </div>
          ${calling ? `
            <div class="head-actions">
              <button class="btn btn-ghost" id="reannounce" type="button">${icon('sound', 16)} Repeat</button>
              <button class="btn btn-green" id="finish-calling" type="button">${icon('check', 16)} Served</button>
            </div>` : ''}
        </div>

        ${state.bells.length ? `
          <div class="bell-strip">
            ${state.bells.map((b) => `
              <div class="bell-alert">${icon('bell', 15)} <span>${esc(b.table)} · ${esc(b.tokenLabel)} · ${elapsed(b.at)}</span>
                <button type="button" data-dismiss-bell="${esc(b.id)}">Dismiss</button>
              </div>`).join('')}
          </div>` : ''}

        <div class="board-tabs">
          ${tabs.map(([id, label, n]) => `<button class="board-tab ${state.boardTab === id ? 'active' : ''}" data-tab="${id}" type="button">${label}<span class="count">${n}</span></button>`).join('')}
        </div>

        <div class="order-grid" id="order-grid">
          ${shown.length ? shown.map(orderCardHtml).join('') : `
            <div class="empty-state" style="grid-column:1/-1"><div class="big">${icon('coffee', 48)}</div><h3>No orders</h3></div>`}
        </div>
      </div>`;

    $('#sound-toggle').addEventListener('click', () => { state.soundOn = !state.soundOn; paintReception(); });
    $('#speech-toggle').addEventListener('click', () => { state.speechOn = !state.speechOn; paintReception(); if (state.speechOn) speak('Voice announcements enabled'); });
    $('#call-next').addEventListener('click', () => {
      const next = [...orders].reverse().find((o) => o.status === 'ready');
      if (next) changeStatus(next.id, 'called');
    });
    const reannounce = $('#reannounce');
    if (reannounce) reannounce.addEventListener('click', () => {
      playChime();
      speak(`Token ${calling.tokenLabel}. ${calling.fulfillment === 'counter' ? 'Please collect your order at the counter.' : `Table ${calling.table}, your order is being served.`}`);
    });
    const finish = $('#finish-calling');
    if (finish) finish.addEventListener('click', () => changeStatus(calling.id, 'served'));

    $('#view').querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => {
      state.boardTab = b.dataset.tab;
      paintReception();
    }));
    $('#view').querySelectorAll('[data-dismiss-bell]').forEach((b) => b.addEventListener('click', async () => {
      try { await api(`/api/bells/${encodeURIComponent(b.dataset.dismissBell)}`, { method: 'DELETE' }); } catch (_) {}
    }));
    $('#view').querySelectorAll('[data-status-btn]').forEach((b) => b.addEventListener('click', () => {
      changeStatus(b.dataset.orderId, b.dataset.statusBtn);
    }));
  }

  function orderCardHtml(o) {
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
      <article class="order-card status-${o.status}">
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

  function paintQrPage() {
    const tables = state.boot.tables;
    $('#view').innerHTML = `
      <div class="container">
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
        <div class="qr-grid">
          ${tables.map((t) => `
            <div class="qr-card">
              <div class="qrc-label">${esc(state.boot.config.cafeName)}</div>
              <div class="qrc-table">${esc(t)}</div>
              <img src="/api/tables/${encodeURIComponent(t)}/qr.svg" alt="QR for ${esc(t)}" />
              <div class="qrc-hint">Scan to order</div>
              <div class="qrc-actions no-print">
                <button class="btn btn-ghost btn-sm" data-png="${esc(t)}" type="button">${icon('download', 14)} PNG</button>
                <button class="btn btn-ghost btn-sm" data-remove-table="${esc(t)}" type="button" title="Remove table">${icon('close', 14)}</button>
              </div>
            </div>`).join('')}
        </div>
      </div>`;

    $('#print-qr').addEventListener('click', () => window.print());
    $('#view').querySelectorAll('[data-png]').forEach((b) => b.addEventListener('click', () => downloadQrPng(b.dataset.png)));
    $('#add-table').addEventListener('click', async () => {
      const input = $('#new-table');
      const code = input.value.trim().toUpperCase();
      if (!/^[A-Z0-9-]{1,12}$/.test(code)) return toast('Use a code like T13', 'error');
      await saveTables([...tables, code]);
    });
    $('#new-table').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#add-table').click(); });
    $('#bulk-tables').addEventListener('click', () => {
      const bulk = Array.from({ length: 20 }, (_, i) => `T${String(i + 1).padStart(2, '0')}`);
      saveTables([...new Set([...tables, ...bulk])]);
    });
    $('#view').querySelectorAll('[data-remove-table]').forEach((b) => b.addEventListener('click', async () => {
      const code = b.dataset.removeTable;
      if (!confirm(`Remove table ${code}?`)) return;
      await saveTables(tables.filter((t) => t !== code));
    }));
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
      renderTopbar();
      toast('Updated', 'success');
    } catch (err) { toast(err.message, 'error'); }
  }

  // ---------- Real-time events (WebSocket) ----------
  function handleEvent(event, data) {
    if (event === 'order:new') {
      const { order } = data;
      state.orders = [order, ...state.orders.filter((o) => o.id !== order.id)];
      if (location.pathname.startsWith('/reception')) {
        paintReception();
        playChime();
      }
    } else if (event === 'order:updated') {
      const { order } = data;
      state.orders = state.orders.map((o) => (o.id === order.id ? order : o));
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
      if (location.pathname.startsWith('/qrcodes')) paintQrPage();
      renderTopbar();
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
    const isOrg = socketTag() === 'organizer';
    const qs = isOrg ? 'organizer=1' : `order=${encodeURIComponent(state.activeOrderId || '')}`;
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
    const card = e.target.closest('[data-item]');
    if (card) openItemModal(card.dataset.item);
  });

  window.addEventListener('popstate', route);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeModal(); closeDrawer(); } });

  // Fallback polling when SSE is unavailable
  setInterval(() => {
    if (!state.live) {
      if (location.pathname.startsWith('/reception')) refreshReception();
      else if (location.pathname.startsWith('/track/') && state.activeOrderId) {
        api(`/api/orders/${encodeURIComponent(state.activeOrderId)}`).then(({ order }) => {
          state.activeOrder = order;
          if ($('#view').querySelector('.ticket-card')) paintTicket(order);
        }).catch(() => {});
      }
    }
  }, 8000);

  // ---------- Boot ----------
  async function init() {
    try {
      state.boot = await api('/api/bootstrap');
      try { state.organizer = (await api('/api/auth/session')).authenticated; } catch (_) {}
      if (!new URLSearchParams(location.search).get('table')) {
        if (!state.boot.tables.includes(state.table) && state.boot.tables.length) {
          state.table = 'T01';
        }
      }
      state.socketTag = socketTag();
      route();
      renderTopbar();
      connectEvents();
    } catch (err) {
      $('#view').innerHTML = `<div class="container" style="padding-top:60px"><div class="empty-state"><div class="big">${icon('warning', 48)}</div><h3>Server unavailable</h3><p>${esc(err.message)}</p></div></div>`;
    }
  }

  init();
})();
