const express = require('express');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const QRCode = require('qrcode');
const { config, categories, items, optionGroups } = require('./menu');
const store = require('./store');

// Minimal .env loader (no extra dependency)
for (const line of fs.existsSync(path.join(__dirname, '..', '.env'))
  ? fs.readFileSync(path.join(__dirname, '..', '.env'), 'utf8').split(/\r?\n/)
  : []) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
  if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
}

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const KEY_ID = process.env.RAZORPAY_KEY_ID || '';
const KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || '';
const WEBHOOK_SECRET = process.env.RAZORPAY_WEBHOOK_SECRET || '';
const razorpayEnabled = Boolean(KEY_ID && KEY_SECRET);

// Webhook needs the raw body for HMAC verification, so mount it before express.json
app.post('/api/payments/webhook', express.raw({ type: 'application/json' }), (req, res) => {
  if (!WEBHOOK_SECRET) return res.status(503).json({ error: 'Webhook secret not configured' });
  const expected = crypto.createHmac('sha256', WEBHOOK_SECRET).update(req.body).digest('hex');
  const received = String(req.get('x-razorpay-signature') || '');
  const a = Buffer.from(expected, 'hex');
  const b = Buffer.from(received, 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return res.status(400).json({ error: 'Invalid webhook signature' });
  }

  let event;
  try { event = JSON.parse(req.body.toString('utf8')); } catch (_) { return res.status(400).json({ error: 'Invalid payload' }); }

  if (['payment.captured', 'order.paid'].includes(event.event)) {
    const entity = event.payload && event.payload.payment && event.payload.payment.entity;
    const razorpayOrderId = entity && entity.order_id;
    const paymentId = entity && entity.id;
    if (razorpayOrderId && paymentId) {
      const pending = store.findPendingPayment(razorpayOrderId);
      const existing = store.findOrderByRazorpayOrderId(razorpayOrderId);
      if (pending && !existing) {
        finalizeOrder(pending.validated, {
          method: 'razorpay', status: 'paid', paymentId, razorpayOrderId, paidAt: new Date().toISOString(),
        });
        store.removePendingPayment(pending.id);
      }
    }
  }
  res.json({ ok: true });
});

app.use(express.json({ limit: '100kb' }));

// ---------- Real-time event bus (Server-Sent Events) ----------
const clients = new Set();

function broadcast(event, data) {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of clients) {
    try {
      res.write(payload);
    } catch (_) {
      clients.delete(res);
    }
  }
}

app.get('/api/events', (req, res) => {
  res.set({
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.flushHeaders();
  res.write(`event: connected\ndata: ${JSON.stringify({ ok: true, at: Date.now() })}\n\n`);
  clients.add(res);
  const heartbeat = setInterval(() => res.write(': ping\n\n'), 20000);
  req.on('close', () => {
    clearInterval(heartbeat);
    clients.delete(res);
  });
});

// ---------- Helpers ----------
function baseUrl(req) {
  const proto = (req.get('x-forwarded-proto') || req.protocol || 'http').split(',')[0].trim();
  return `${proto}://${req.get('host') || `localhost:${PORT}`}`;
}

function tableUrl(req, code) {
  return `${baseUrl(req)}/?table=${encodeURIComponent(code)}`;
}

function announcementFor(order) {
  const token = order.tokenLabel;
  if (order.fulfillment === 'counter') {
    return `Token ${token}, please collect your order at the counter.`;
  }
  return `Token ${token}, table ${order.table}, your order is being served.`;
}

const VALID_STATUSES = ['new', 'preparing', 'ready', 'called', 'served', 'cancelled'];

// Validate cart against the menu and compute prices server-side
function validateOrderBody(body = {}) {
  const rawTable = String(body.table || '').trim().toUpperCase();
  if (!/^[A-Z0-9-]{1,12}$/.test(rawTable)) {
    return { error: 'Please select a valid table number.' };
  }
  if (!Array.isArray(body.items) || !body.items.length) {
    return { error: 'Your order is empty.' };
  }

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
      if (group.required && !pickedIds.length) {
        return { error: `Please choose ${group.name.toLowerCase()} for ${item.name}.` };
      }
      const allowed = new Set(group.options.map((o) => o.id));
      const optionList = [...new Set(pickedIds)]
        .filter((id) => allowed.has(id))
        .slice(0, group.multiple ? group.options.length : 1)
        .map((id) => group.options.find((o) => o.id === id));
      if (group.required && !optionList.length) {
        return { error: `Invalid ${group.name.toLowerCase()} for ${item.name}.` };
      }
      for (const opt of optionList) {
        unitPrice += opt.price;
        chosen.push({ group: group.name, label: opt.label, price: opt.price });
      }
    }

    const notes = typeof entry.notes === 'string' ? entry.notes.trim().slice(0, 200) : '';
    subtotal += unitPrice * quantity;
    fulfilledItems.push({
      itemId: item.id,
      name: item.name,
      icon: item.icon,
      unitPrice,
      quantity,
      options: chosen,
      notes,
      lineTotal: unitPrice * quantity,
    });
  }

  const tax = Math.round(subtotal * config.taxRate);
  return {
    table: rawTable,
    customerName: typeof body.customerName === 'string' ? body.customerName.trim().slice(0, 60) : '',
    fulfillment: body.fulfillment === 'counter' ? 'counter' : 'table',
    items: fulfilledItems,
    subtotal,
    tax,
    total: subtotal + tax,
  };
}

function finalizeOrder(validated, payment) {
  const tokenNumber = store.nextToken();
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
    statusHistory: [{ status: 'new', at: new Date().toISOString() }],
    estimatedMinutes: config.estimatedPrepMinutes,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  store.addOrder(order);
  if (!store.getState().tables.includes(validated.table)) {
    store.setTables([...store.getState().tables, validated.table]);
  }
  broadcast('order:new', { order });
  return order;
}

// ---------- Config & menu ----------
app.get('/api/bootstrap', (req, res) => {
  res.json({
    config,
    categories,
    items,
    optionGroups,
    tables: store.getState().tables,
    table: typeof req.query.table === 'string' ? req.query.table.toUpperCase() : null,
    payments: { enabled: razorpayEnabled, provider: 'razorpay', keyId: KEY_ID },
    demoLogin: null,
  });
});

app.get('/api/tables', (req, res) => {
  res.json({ tables: store.getState().tables });
});

app.post('/api/tables', (req, res) => {
  const { tables } = req.body || {};
  if (!Array.isArray(tables)) return res.status(400).json({ error: 'tables must be an array' });
  const updated = store.setTables(tables);
  broadcast('tables:updated', { tables: updated });
  res.json({ tables: updated });
});

app.get('/api/tables/:code/qr.svg', async (req, res) => {
  const code = String(req.params.code).toUpperCase();
  try {
    const svg = await QRCode.toString(tableUrl(req, code), {
      type: 'svg',
      margin: 1,
      width: 260,
      color: { dark: '#2B1D16', light: '#FFFFFF' },
    });
    res.set('Content-Type', 'image/svg+xml');
    res.send(svg);
  } catch (err) {
    res.status(500).json({ error: 'Could not generate QR code' });
  }
});

app.get('/api/tables/:code/qr.png', async (req, res) => {
  const code = String(req.params.code).toUpperCase();
  try {
    const png = await QRCode.toBuffer(tableUrl(req, code), {
      margin: 2,
      width: 600,
      color: { dark: '#2B1D16', light: '#FFFFFF' },
    });
    res.set('Content-Type', 'image/png');
    res.set('Content-Disposition', `attachment; filename="QR-${code}.png"`);
    res.send(png);
  } catch (err) {
    res.status(500).json({ error: 'Could not generate QR code' });
  }
});

// ---------- Orders ----------
app.get('/api/orders', (req, res) => {
  const state = store.getState();
  const orders = [...state.orders].sort((a, b) => b.tokenNumber - a.tokenNumber || b.createdAt.localeCompare(a.createdAt));
  res.json({ orders, bells: state.bells, today: store.todayKey() });
});

app.get('/api/table-orders', (req, res) => {
  const table = String(req.query.table || '').trim().toUpperCase();
  if (!/^[A-Z0-9-]{1,12}$/.test(table)) return res.status(400).json({ error: 'Invalid table' });
  const today = store.todayKey();
  const orders = store.getState().orders
    .filter((o) => o.table === table && (!['served', 'cancelled'].includes(o.status) || store.dayKey(o.createdAt) === today))
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')) || (b.tokenNumber || 0) - (a.tokenNumber || 0))
    .slice(0, 12)
    .map((o) => ({
      id: o.id, tokenLabel: o.tokenLabel, table: o.table, status: o.status,
      payment: o.payment, fulfillment: o.fulfillment, total: o.total,
      items: o.items, createdAt: o.createdAt, updatedAt: o.updatedAt,
    }));
  res.json({ orders });
});

app.get('/api/orders/:id', (req, res) => {
  const order = store.findOrder(req.params.id);
  if (!order) return res.status(404).json({ error: 'Order not found' });
  res.json({ order });
});

app.post('/api/orders', (req, res) => {
  const validated = validateOrderBody(req.body);
  if (validated.error) return res.status(400).json({ error: validated.error });
  const order = finalizeOrder(validated, { method: 'counter', status: 'due' });
  res.status(201).json({ order });
});

// ---------- Razorpay payments ----------
app.post('/api/payments/create', async (req, res) => {
  if (!razorpayEnabled) return res.status(503).json({ error: 'Online payment is not configured yet.' });
  const validated = validateOrderBody(req.body);
  if (validated.error) return res.status(400).json({ error: validated.error });

  const amount = validated.total * 100; // paise
  try {
    const auth = Buffer.from(`${KEY_ID}:${KEY_SECRET}`).toString('base64');
    const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        amount,
        currency: 'INR',
        receipt: `eraya-${store.todayKey()}-${Date.now().toString(36)}`,
        notes: { table: validated.table },
      }),
    });
    const rzpOrder = await rzpRes.json();
    if (!rzpRes.ok) {
      console.error('[razorpay] create order failed:', rzpOrder);
      return res.status(502).json({ error: rzpOrder.error?.description || 'Could not start payment. Please try again.' });
    }

    const draftId = crypto.randomUUID().slice(0, 12);
    store.addPendingPayment({ id: draftId, razorpayOrderId: rzpOrder.id, validated, createdAt: new Date().toISOString() });
    res.json({
      draftId,
      keyId: KEY_ID,
      razorpayOrderId: rzpOrder.id,
      amount: rzpOrder.amount,
      currency: rzpOrder.currency,
    });
  } catch (err) {
    console.error('[razorpay] network error:', err.message);
    res.status(502).json({ error: 'Payment service unreachable. Please try pay at counter.' });
  }
});

app.post('/api/payments/verify', (req, res) => {
  if (!razorpayEnabled) return res.status(503).json({ error: 'Online payment is not configured yet.' });
  const { draftId, razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body || {};
  if (!draftId || !razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
    return res.status(400).json({ error: 'Missing payment details.' });
  }

  const expected = crypto.createHmac('sha256', KEY_SECRET)
    .update(`${razorpay_order_id}|${razorpay_payment_id}`)
    .digest('hex');
  const a = Buffer.from(expected, 'hex');
  const b = Buffer.from(String(razorpay_signature), 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return res.status(400).json({ error: 'Payment verification failed.' });
  }

  const pending = store.findPendingPayment(draftId);
  if (!pending || pending.razorpayOrderId !== razorpay_order_id) {
    return res.status(409).json({ error: 'Payment session expired or invalid.' });
  }
  const existing = store.findOrderByRazorpayOrderId(razorpay_order_id);
  const order = existing || finalizeOrder(pending.validated, {
    method: 'razorpay',
    status: 'paid',
    paymentId: razorpay_payment_id,
    razorpayOrderId: razorpay_order_id,
    paidAt: new Date().toISOString(),
  });
  store.removePendingPayment(pending.id);
  res.status(201).json({ order });
});

app.patch('/api/orders/:id/status', (req, res) => {
  const order = store.findOrder(req.params.id);
  if (!order) return res.status(404).json({ error: 'Order not found' });
  const status = req.body && req.body.status;
  if (!VALID_STATUSES.includes(status)) return res.status(400).json({ error: 'Invalid status' });
  if (['served', 'cancelled'].includes(order.status)) {
    return res.status(409).json({ error: 'This order is already closed.' });
  }
  if (status === 'cancelled' && !['new', 'preparing'].includes(order.status)) {
    return res.status(409).json({ error: 'Order is already being prepared.' });
  }

  const updated = store.updateOrder(order.id, { status });
  updated.statusHistory = [...(updated.statusHistory || []), { status, at: updated.updatedAt }];
  store.updateOrder(order.id, { statusHistory: updated.statusHistory });

  broadcast('order:updated', { order: updated });
  if (status === 'called') {
    broadcast('announcement', { text: announcementFor(updated), order: updated });
  }
  res.json({ order: updated });
});

app.post('/api/orders/:id/bell', (req, res) => {
  const order = store.findOrder(req.params.id);
  if (!order) return res.status(404).json({ error: 'Order not found' });
  const bell = {
    id: crypto.randomUUID().slice(0, 8),
    orderId: order.id,
    tokenLabel: order.tokenLabel,
    table: order.table,
    at: new Date().toISOString(),
  };
  store.addBell(bell);
  broadcast('bell:new', { bell });
  res.status(201).json({ bell });
});

app.delete('/api/bells/:id', (req, res) => {
  store.clearBell(req.params.id);
  broadcast('bell:cleared', { id: req.params.id });
  res.json({ ok: true });
});

// ---------- Static frontend ----------
app.use(express.static(path.join(__dirname, '..', 'public')));
app.get('*', (req, res) => {
  if (req.path.startsWith('/api/')) return res.status(404).json({ error: 'Not found' });
  res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`\n  Eraya is running at http://localhost:${PORT}`);
  console.log(`  Online payments: ${razorpayEnabled ? 'Razorpay enabled' : 'off (add keys in .env to enable)'}`);
  console.log(`  Reception dashboard: http://localhost:${PORT}/reception`);
  console.log(`  Printable table QR codes: http://localhost:${PORT}/qrcodes\n`);
});
