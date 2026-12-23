import qrcode from 'qrcode-generator';
import { config, categories, items, optionGroups } from './menu.js';

const VALID_STATUSES = ['new', 'preparing', 'ready', 'called', 'served', 'cancelled'];
const enc = new TextEncoder();

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...headers },
  });
}

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

async function hmacHex(secret, message) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const bytes = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(message)));
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function safeEqual(a, b) {
  const x = String(a || ''), y = String(b || '');
  if (x.length !== y.length) return false;
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return diff === 0;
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

export class AromaState {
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

  broadcast(event, data) {
    const payload = JSON.stringify({ event, data });
    for (const ws of this.ctx.getWebSockets()) {
      try { ws.send(payload); } catch (_) {}
    }
  }

  findOrder(key) {
    const raw = String(key).trim();
    const norm = raw.replace(/^#/, '').replace(/^0+(?=\d)/, '');
    const state = this.cache;
    return state.orders.find((o) =>
      o.id === raw || o.id === norm || String(o.token) === norm ||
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

    // Live updates over WebSocket
    if (path === '/api/events' && request.headers.get('Upgrade') === 'websocket') {
      const pair = new WebSocketPair();
      this.ctx.acceptWebSocket(pair[1]);
      return new Response(null, { status: 101, webSocket: pair[0] });
    }
    if (path === '/api/events') return json({ error: 'WebSocket connection required' }, 426);

    if (path === '/api/bootstrap' && method === 'GET') {
      return json({
        config, categories, items, optionGroups, tables: state.tables,
        table: typeof url.searchParams.get('table') === 'string' ? url.searchParams.get('table').toUpperCase() : null,
        payments: {
          enabled: Boolean(this.env.RAZORPAY_KEY_ID && this.env.RAZORPAY_KEY_SECRET),
          provider: 'razorpay',
          keyId: this.env.RAZORPAY_KEY_ID || '',
        },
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
        this.broadcast('tables:updated', { tables: state.tables });
      }
      return json({ tables: state.tables });
    }

    const qrMatch = path.match(/^\/api\/tables\/([^/]+)\/qr\.svg$/);
    if (qrMatch && method === 'GET') {
      const code = decodeURIComponent(qrMatch[1]).toUpperCase();
      const proto = (request.headers.get('x-forwarded-proto') || url.protocol.replace(':', '') || 'https').split(',')[0].trim();
      const target = `${proto}://${request.headers.get('host') || url.host}/?table=${encodeURIComponent(code)}`;
      return new Response(qrSvg(target), {
        headers: { 'Content-Type': 'image/svg+xml; charset=utf-8', 'Cache-Control': 'public, max-age=300' },
      });
    }

    if (path === '/api/orders' && method === 'GET') {
      const orders = [...state.orders].sort((a, b) => b.tokenNumber - a.tokenNumber || b.createdAt.localeCompare(a.createdAt));
      return json({ orders, bells: state.bells, today: todayKey() });
    }

    const bellMatch = path.match(/^\/api\/bells\/([^/]+)$/);
    if (bellMatch && method === 'DELETE') {
      state.bells = state.bells.filter((b) => b.id !== bellMatch[1]);
      await this.save();
      this.broadcast('bell:cleared', { id: bellMatch[1] });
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
      this.broadcast('order:updated', { order });
      if (status === 'called') this.broadcast('announcement', { text: announcementFor(order), order });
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
      this.broadcast('bell:new', { bell });
      return json({ bell }, 201);
    }

    if (path === '/api/orders' && method === 'POST') {
      const validated = validateOrderBody(await request.json().catch(() => ({})));
      if (validated.error) return json({ error: validated.error }, 400);
      const order = this.finalizeOrder(validated, { method: 'counter', status: 'due' });
      await this.save();
      this.broadcast('order:new', { order });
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
            receipt: `aroma-${todayKey()}-${Date.now().toString(36)}`,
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
      if (!existing) this.broadcast('order:new', { order });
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
          this.broadcast('order:new', { order });
        }
      }
      return json({ ok: true });
    }

    return json({ error: 'Not found' }, 404);
  }

  webSocketClose(ws) { try { ws.close(); } catch (_) {} }
  webSocketError(ws) { try { ws.close(); } catch (_) {} }
}
