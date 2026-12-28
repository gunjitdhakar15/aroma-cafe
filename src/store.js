import qrcode from 'qrcode-generator';
import { config, categories, items, optionGroups } from './menu.js';

const VALID_STATUSES = ['new', 'preparing', 'ready', 'called', 'served', 'cancelled'];
const SESSION_DAYS = 7;
const enc = new TextEncoder();

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...headers },
  });
}

function dayKey(value) {
  const d = value ? new Date(value) : new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function todayKey() {
  return dayKey();
}

async function hmacHex(secret, message) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const bytes = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(message)));
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function sha256Hex(value) {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(String(value))));
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function safeEqual(a, b) {
  const x = String(a || ''), y = String(b || '');
  if (x.length !== y.length) return false;
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return diff === 0;
}

function readSessionCookie(request) {
  const cookie = request.headers.get('cookie') || '';
  const match = cookie.match(/(?:^|;\s*)eraya_session=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : '';
}

async function verifySession(request, env) {
  const token = readSessionCookie(request);
  if (!token || !env.ORGANIZER_PASSWORD) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [expiry, sig] = parts;
  if (!/^\d+$/.test(expiry) || Number(expiry) < Date.now()) return false;
  const expected = await hmacHex(env.SESSION_SECRET || env.ORGANIZER_PASSWORD, `eraya-organizer:${expiry}`);
  return safeEqual(expected, sig);
}

function sessionHeader(expiryMs, env, secure) {
  const expiry = String(expiryMs);
  return hmacHex(env.SESSION_SECRET || env.ORGANIZER_PASSWORD, `eraya-organizer:${expiry}`)
    .then((sig) => `eraya_session=${encodeURIComponent(`${expiry}.${sig}`)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}${secure ? '; Secure' : ''}`);
}

function announcementFor(order) {
  return order.fulfillment === 'counter'
    ? `Token ${order.tokenLabel}, please collect your order at the counter.`
    : `Token ${order.tokenLabel}, table ${order.table}, your order is being served.`;
}

function validateOrderBody(body = {}) {
  const rawTable = String(body.table || '').trim().toUpperCase();
  if (!/^[A-Z0-9-]{1,12}$/.test(rawTable)) return { error: 'Please select a valid table number.' };
  if (!Array.isArray(body.items) || !body.items.length) return { error: 'Your order is empty.' };

  const itemMap = new Map(items.map((i) => [i.id, i]));
  const fulfilledItems = [];
  let subtotal = 0;

  for (const entry of body.items.slice(0, 60)) {
    const item = itemMap.get(entry.itemId);
    if (!item) return { error: `Unknown menu item: ${entry.itemId}` };
    const quantity = Math.min(20, Math.max(1, Number.parseInt(entry.quantity, 10) || 1));
    const selections = entry.selections && typeof entry.selections === 'object' ? entry.selections : {};
    const chosen = [];
    let unitPrice = item.price;

    for (const group of item.options || []) {
      const raw = selections[group.id];
      const pickedIds = Array.isArray(raw) ? raw : raw != null ? [raw] : [];
      if (group.required && !pickedIds.length) return { error: `Please choose ${group.name.toLowerCase()} for ${item.name}.` };
      const allowed = new Set(group.options.map((o) => o.id));
      const optionList = [...new Set(pickedIds)]
        .filter((id) => allowed.has(id))
        .slice(0, group.multiple ? group.options.length : 1)
        .map((id) => group.options.find((o) => o.id === id));
      if (group.required && !optionList.length) return { error: `Invalid ${group.name.toLowerCase()} for ${item.name}.` };
      for (const opt of optionList) {
        unitPrice += opt.price;
        chosen.push({ group: group.name, label: opt.label, price: opt.price });
      }
    }

    const notes = typeof entry.notes === 'string' ? entry.notes.trim().slice(0, 200) : '';
    subtotal += unitPrice * quantity;
    fulfilledItems.push({
      itemId: item.id, name: item.name, icon: item.icon, unitPrice, quantity,
      options: chosen, notes, lineTotal: unitPrice * quantity,
    });
  }

  const tax = Math.round(subtotal * config.taxRate);
  return {
    table: rawTable,
    customerName: typeof body.customerName === 'string' ? body.customerName.trim().slice(0, 60) : '',
    fulfillment: body.fulfillment === 'counter' ? 'counter' : 'table',
    items: fulfilledItems, subtotal, tax, total: subtotal + tax,
  };
}

function qrSvg(text) {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  return qr.createSvgTag({ cellSize: 8, margin: 2, scalable: true }).replace(/#000000/gi, '#2B1D16');
}

export class ErayaState {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this.cache = null;
  }

  async load() {
    if (this.cache) return this.cache;
    this.cache = (await this.ctx.storage.get('state')) || {
      tables: Array.from({ length: 12 }, (_, i) => `T${String(i + 1).padStart(2, '0')}`),
      orders: [],
      pendingPayments: [],
      tokenCounters: {},
      bells: [],
    };
    return this.cache;
  }

  async save() {
    await this.ctx.storage.put('state', this.cache);
  }

  emitToTags(tags, event, data) {
    const payload = JSON.stringify({ event, data });
    const sockets = new Set();
    for (const tag of tags) for (const ws of this.ctx.getWebSockets(tag)) sockets.add(ws);
    for (const ws of sockets) {
      try { ws.send(payload); } catch (_) {}
    }
  }

  broadcastOrganizer(event, data) {
    this.emitToTags(['organizer'], event, data);
  }

  broadcastOrderEvent(event, order) {
    this.emitToTags(['organizer', `order:${order.id}`, `table:${order.table}`], event, { order });
  }

  broadcastOrderUpdate(order) {
    this.broadcastOrderEvent('order:updated', order);
  }

  findOrder(key) {
    const raw = String(key).trim();
    const norm = raw.replace(/^#/, '').replace(/^0+(?=\d)/, '');
    const state = this.cache;
    return state.orders.find((o) =>
      o.id === raw || o.id === norm || String(o.tokenNumber) === norm ||
      (o.tokenLabel === `#${norm.padStart(3, '0')}`)
    ) || null;
  }

  finalizeOrder(validated, payment) {
    const state = this.cache;
    const day = todayKey();
    state.tokenCounters[day] = (state.tokenCounters[day] || 0) + 1;
    const tokenNumber = state.tokenCounters[day];
    const now = new Date().toISOString();
    const order = {
      id: crypto.randomUUID().slice(0, 8),
      tokenNumber,
      tokenLabel: `#${String(tokenNumber).padStart(3, '0')}`,
      table: validated.table,
      customerName: validated.customerName,
      fulfillment: validated.fulfillment,
      items: validated.items,
      subtotal: validated.subtotal,
      tax: validated.tax,
      total: validated.total,
      payment,
      status: 'new',
      statusHistory: [{ status: 'new', at: now }],
      estimatedMinutes: config.estimatedPrepMinutes,
      createdAt: now,
      updatedAt: now,
    };
    state.orders.push(order);
    if (!state.tables.includes(validated.table)) state.tables.push(validated.table);
    return order;
  }

  async fetch(request) {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;
    const state = await this.load();

    // ---------- Organizer auth ----------
    if (path === '/api/auth/session' && method === 'GET') {
      return json({ authenticated: await verifySession(request, this.env) });
    }

    if (path === '/api/auth/login' && method === 'POST') {
      const { email, password } = await request.json().catch(() => ({}));
      const wantEmail = this.env.ORGANIZER_EMAIL || '';
      const wantPass = this.env.ORGANIZER_PASSWORD || '';
      const secure = (request.headers.get('x-forwarded-proto') || url.protocol.replace(':', '')) === 'https';
      if (!wantEmail || !wantPass) return json({ error: 'Organizer login is not configured.' }, 503);
      const a = await sha256Hex(String(email || '').trim().toLowerCase());
      const b = await sha256Hex(wantEmail.trim().toLowerCase());
      const p = await sha256Hex(String(password || ''));
      const q = await sha256Hex(wantPass);
      if (!safeEqual(a, b) || !safeEqual(p, q)) {
        return json({ error: 'Invalid email or password.' }, 401);
      }
      const cookie = await sessionHeader(Date.now() + SESSION_DAYS * 86400000, this.env, secure);
      return json({ ok: true }, 200, { 'Set-Cookie': cookie });
    }

    if (path === '/api/auth/logout' && method === 'POST') {
      return json({ ok: true }, 200, {
        'Set-Cookie': 'eraya_session=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0',
      });
    }

    // ---------- Live updates over WebSocket ----------
    if (path === '/api/events' && request.headers.get('Upgrade') === 'websocket') {
      const pair = new WebSocketPair();
      const isOrg = url.searchParams.get('organizer') === '1' && await verifySession(request, this.env);
      const qTable = String(url.searchParams.get('table') || '').trim().toUpperCase();
      const tableTag = /^[A-Z0-9-]{1,12}$/.test(qTable) ? [`table:${qTable}`] : [];
      const orderParam = url.searchParams.get('order') || '';
      const orderTag = orderParam ? [`order:${orderParam}`] : [];
      const tags = isOrg ? ['organizer'] : ['customer', ...orderTag, ...tableTag];
      this.ctx.acceptWebSocket(pair[1], tags);
      return new Response(null, { status: 101, webSocket: pair[0] });
    }
    if (path === '/api/events') return json({ error: 'WebSocket connection required' }, 426);

    // Organizer-only routes
    const organizerOnly = path === '/api/orders' && method === 'GET'
      || /^\/api\/orders\/[^/]+\/status$/.test(path)
      || /^\/api\/bells\/[^/]+$/.test(path)
      || path === '/api/tables'
      || /^\/api\/tables\/[^/]+\/qr\.svg$/.test(path);
    if (organizerOnly && !(await verifySession(request, this.env))) {
      return json({ error: 'Organizer sign-in required.' }, 401);
    }

    if (path === '/api/bootstrap' && method === 'GET') {
      return json({
        config, categories, items, optionGroups, tables: state.tables,
        table: typeof url.searchParams.get('table') === 'string' ? url.searchParams.get('table').toUpperCase() : null,
        payments: {
          enabled: Boolean(this.env.RAZORPAY_KEY_ID && this.env.RAZORPAY_KEY_SECRET),
          provider: 'razorpay',
          keyId: this.env.RAZORPAY_KEY_ID || '',
        },
        demoLogin: this.env.ENABLE_DEMO_LOGIN
          ? { email: this.env.ORGANIZER_EMAIL, password: this.env.ORGANIZER_PASSWORD }
          : null,
      });
    }

    if (path === '/api/tables' && method === 'GET') return json({ tables: state.tables });
    if (path === '/api/tables' && method === 'POST') {
      const { tables } = await request.json().catch(() => ({}));
      if (!Array.isArray(tables)) return json({ error: 'tables must be an array' }, 400);
      const cleaned = [...new Set(tables.map((t) => String(t).trim().toUpperCase()).filter(Boolean))];
      if (cleaned.length) {
        state.tables = cleaned;
        await this.save();
        this.broadcastOrganizer('tables:updated', { tables: state.tables });
      }
      return json({ tables: state.tables });
    }

    const qrMatch = path.match(/^\/api\/tables\/([^/]+)\/qr\.svg$/);
    if (qrMatch && method === 'GET') {
      const code = decodeURIComponent(qrMatch[1]).toUpperCase();
      const proto = (request.headers.get('x-forwarded-proto') || url.protocol.replace(':', '') || 'https').split(',')[0].trim();
      const target = `${proto}://${request.headers.get('host') || url.host}/?table=${encodeURIComponent(code)}`;
      return new Response(qrSvg(target), {
        headers: { 'Content-Type': 'image/svg+xml; charset=utf-8', 'Cache-Control': 'private, max-age=60' },
      });
    }

    if (path === '/api/orders' && method === 'GET') {
      const orders = [...state.orders].sort((a, b) => b.tokenNumber - a.tokenNumber || b.createdAt.localeCompare(a.createdAt));
      return json({ orders, bells: state.bells, today: todayKey() });
    }

    if (path === '/api/table-orders' && method === 'GET') {
      const table = String(url.searchParams.get('table') || '').trim().toUpperCase();
      if (!/^[A-Z0-9-]{1,12}$/.test(table)) return json({ error: 'Invalid table' }, 400);
      const today = todayKey();
      const orders = state.orders
        .filter((o) => o.table === table && (!['served', 'cancelled'].includes(o.status) || dayKey(o.createdAt) === today))
        .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')) || (b.tokenNumber || 0) - (a.tokenNumber || 0))
        .slice(0, 12)
        .map((o) => ({
          id: o.id, tokenLabel: o.tokenLabel, table: o.table, status: o.status,
          payment: o.payment, fulfillment: o.fulfillment, total: o.total,
          items: o.items, createdAt: o.createdAt, updatedAt: o.updatedAt,
        }));
      return json({ orders });
    }

    const bellMatch = path.match(/^\/api\/bells\/([^/]+)$/);
    if (bellMatch && method === 'DELETE') {
      state.bells = state.bells.filter((b) => b.id !== bellMatch[1]);
      await this.save();
      this.broadcastOrganizer('bell:cleared', { id: bellMatch[1] });
      return json({ ok: true });
    }

    const orderMatch = path.match(/^\/api\/orders\/([^/]+)$/);
    if (orderMatch && method === 'GET') {
      const order = this.findOrder(decodeURIComponent(orderMatch[1]));
      return order ? json({ order }) : json({ error: 'Order not found' }, 404);
    }

    const statusMatch = path.match(/^\/api\/orders\/([^/]+)\/status$/);
    if (statusMatch && method === 'PATCH') {
      const order = this.findOrder(decodeURIComponent(statusMatch[1]));
      if (!order) return json({ error: 'Order not found' }, 404);
      const { status } = await request.json().catch(() => ({}));
      if (!VALID_STATUSES.includes(status)) return json({ error: 'Invalid status' }, 400);
      if (['served', 'cancelled'].includes(order.status)) return json({ error: 'This order is already closed.' }, 409);
      if (status === 'cancelled' && !['new', 'preparing'].includes(order.status)) return json({ error: 'Order is already being prepared.' }, 409);
      order.status = status;
      order.updatedAt = new Date().toISOString();
      order.statusHistory = [...(order.statusHistory || []), { status, at: order.updatedAt }];
      await this.save();
      this.broadcastOrderUpdate(order);
      if (status === 'called') this.broadcastOrganizer('announcement', { text: announcementFor(order), order });
      return json({ order });
    }

    const orderBellMatch = path.match(/^\/api\/orders\/([^/]+)\/bell$/);
    if (orderBellMatch && method === 'POST') {
      const order = this.findOrder(decodeURIComponent(orderBellMatch[1]));
      if (!order) return json({ error: 'Order not found' }, 404);
      const bell = {
        id: crypto.randomUUID().slice(0, 8),
        orderId: order.id, tokenLabel: order.tokenLabel, table: order.table,
        at: new Date().toISOString(),
      };
      state.bells.push(bell);
      state.bells = state.bells.slice(-50);
      await this.save();
      this.broadcastOrganizer('bell:new', { bell });
      return json({ bell }, 201);
    }

    if (path === '/api/orders' && method === 'POST') {
      const validated = validateOrderBody(await request.json().catch(() => ({})));
      if (validated.error) return json({ error: validated.error }, 400);
      const order = this.finalizeOrder(validated, { method: 'counter', status: 'due' });
      await this.save();
      this.broadcastOrderEvent('order:new', order);
      return json({ order }, 201);
    }

    // ---------- Razorpay ----------
    if (path === '/api/payments/create' && method === 'POST') {
      const keyId = this.env.RAZORPAY_KEY_ID;
      const keySecret = this.env.RAZORPAY_KEY_SECRET;
      if (!keyId || !keySecret) return json({ error: 'Online payment is not configured yet.' }, 503);
      const validated = validateOrderBody(await request.json().catch(() => ({})));
      if (validated.error) return json({ error: validated.error }, 400);
      try {
        const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
          method: 'POST',
          headers: {
            Authorization: `Basic ${btoa(`${keyId}:${keySecret}`)}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            amount: validated.total * 100,
            currency: 'INR',
            receipt: `eraya-${todayKey()}-${Date.now().toString(36)}`,
            notes: { table: validated.table },
          }),
        });
        const rzpOrder = await rzpRes.json();
        if (!rzpRes.ok) return json({ error: rzpOrder.error?.description || 'Could not start payment. Please try again.' }, 502);
        const draftId = crypto.randomUUID().slice(0, 12);
        state.pendingPayments.push({ id: draftId, razorpayOrderId: rzpOrder.id, validated, createdAt: new Date().toISOString() });
        state.pendingPayments = state.pendingPayments.slice(-100);
        await this.save();
        return json({ draftId, keyId, razorpayOrderId: rzpOrder.id, amount: rzpOrder.amount, currency: rzpOrder.currency });
      } catch (err) {
        return json({ error: 'Payment service unreachable. Please try pay at counter.' }, 502);
      }
    }

    if (path === '/api/payments/verify' && method === 'POST') {
      const keySecret = this.env.RAZORPAY_KEY_SECRET;
      if (!this.env.RAZORPAY_KEY_ID || !keySecret) return json({ error: 'Online payment is not configured yet.' }, 503);
      const { draftId, razorpay_order_id, razorpay_payment_id, razorpay_signature } = await request.json().catch(() => ({}));
      if (!draftId || !razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
        return json({ error: 'Missing payment details.' }, 400);
      }
      const expected = await hmacHex(keySecret, `${razorpay_order_id}|${razorpay_payment_id}`);
      if (!safeEqual(expected, razorpay_signature)) return json({ error: 'Payment verification failed.' }, 400);
      const pending = state.pendingPayments.find((p) => p.id === draftId);
      if (!pending || pending.razorpayOrderId !== razorpay_order_id) return json({ error: 'Payment session expired or invalid.' }, 409);
      const existing = state.orders.find((o) => o.payment?.razorpayOrderId === razorpay_order_id);
      const order = existing || this.finalizeOrder(pending.validated, {
        method: 'razorpay', status: 'paid', paymentId: razorpay_payment_id,
        razorpayOrderId: razorpay_order_id, paidAt: new Date().toISOString(),
      });
      state.pendingPayments = state.pendingPayments.filter((p) => p.id !== pending.id);
      await this.save();
      if (!existing) this.broadcastOrderEvent('order:new', order);
      return json({ order }, 201);
    }

    if (path === '/api/payments/webhook' && method === 'POST') {
      const secret = this.env.RAZORPAY_WEBHOOK_SECRET;
      if (!secret) return json({ error: 'Webhook secret not configured' }, 503);
      const raw = await request.text();
      const sig = await hmacHex(secret, raw);
      if (!safeEqual(sig, request.headers.get('x-razorpay-signature'))) return json({ error: 'Invalid webhook signature' }, 400);
      let event;
      try { event = JSON.parse(raw); } catch (_) { return json({ error: 'Invalid payload' }, 400); }
      if (['payment.captured', 'order.paid'].includes(event.event)) {
        const entity = event.payload?.payment?.entity;
        const orderId = entity?.order_id, paymentId = entity?.id;
        const pending = state.pendingPayments.find((p) => p.razorpayOrderId === orderId);
        const exists = orderId && state.orders.some((o) => o.payment?.razorpayOrderId === orderId);
        if (pending && orderId && paymentId && !exists) {
          const order = this.finalizeOrder(pending.validated, {
            method: 'razorpay', status: 'paid', paymentId, razorpayOrderId: orderId, paidAt: new Date().toISOString(),
          });
          state.pendingPayments = state.pendingPayments.filter((p) => p.id !== pending.id);
          await this.save();
          this.broadcastOrderEvent('order:new', order);
        }
      }
      return json({ ok: true });
    }

    return json({ error: 'Not found' }, 404);
  }

  webSocketClose(ws) { try { ws.close(); } catch (_) {} }
  webSocketError(ws) { try { ws.close(); } catch (_) {} }
}
