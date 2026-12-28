const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');

const DEFAULT_DB = {
  tables: Array.from({ length: 12 }, (_, i) => `T${String(i + 1).padStart(2, '0')}`),
  orders: [],
  pendingPayments: [],
  tokenCounters: {},
  bells: [],
};

let db = load();

function load() {
  try {
    if (!fs.existsSync(DB_FILE)) return structuredClone(DEFAULT_DB);
    const parsed = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
    return {
      tables: Array.isArray(parsed.tables) && parsed.tables.length ? parsed.tables : [...DEFAULT_DB.tables],
      orders: Array.isArray(parsed.orders) ? parsed.orders : [],
      pendingPayments: Array.isArray(parsed.pendingPayments) ? parsed.pendingPayments : [],
      tokenCounters: parsed.tokenCounters && typeof parsed.tokenCounters === 'object' ? parsed.tokenCounters : {},
      bells: Array.isArray(parsed.bells) ? parsed.bells : [],
    };
  } catch (err) {
    console.error('[store] Could not read db.json, starting fresh:', err.message);
    return structuredClone(DEFAULT_DB);
  }
}

function save() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmp, DB_FILE);
}

function dayKey(value) {
  const d = value ? new Date(value) : new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function todayKey() {
  return dayKey();
}

function nextToken() {
  const key = todayKey();
  db.tokenCounters[key] = (db.tokenCounters[key] || 0) + 1;
  const num = db.tokenCounters[key];
  save();
  return num;
}

function getState() {
  return db;
}

function addOrder(order) {
  db.orders.push(order);
  save();
  return order;
}

function updateOrder(id, patch) {
  const order = db.orders.find((o) => o.id === id);
  if (!order) return null;
  Object.assign(order, patch, { updatedAt: new Date().toISOString() });
  save();
  return order;
}

function findOrder(idOrToken) {
  const raw = String(idOrToken).trim();
  const key = raw.replace(/^#/, '').replace(/^0+(?=\d)/, '');
  return db.orders.find((o) =>
    o.id === raw ||
    o.id === key ||
    String(o.tokenNumber) === key ||
    o.tokenLabel === `#${key.padStart(3, '0')}`
  ) || null;
}

function addBell(bell) {
  db.bells.push(bell);
  db.bells = db.bells.slice(-50);
  save();
  return bell;
}

function clearBell(id) {
  db.bells = db.bells.filter((b) => b.id !== id);
  save();
}

function addPendingPayment(pending) {
  db.pendingPayments.push(pending);
  db.pendingPayments = db.pendingPayments.slice(-100);
  save();
  return pending;
}

function findPendingPayment(id) {
  return db.pendingPayments.find((p) => p.id === id || p.razorpayOrderId === id) || null;
}

function removePendingPayment(id) {
  db.pendingPayments = db.pendingPayments.filter((p) => p.id !== id && p.razorpayOrderId !== id);
  save();
}

function findOrderByRazorpayOrderId(razorpayOrderId) {
  return db.orders.find((o) => o.payment && o.payment.razorpayOrderId === razorpayOrderId) || null;
}

function setTables(tables) {
  const cleaned = [...new Set(tables.map((t) => String(t).trim().toUpperCase()).filter(Boolean))];
  if (!cleaned.length) return db.tables;
  db.tables = cleaned;
  save();
  return db.tables;
}

module.exports = {
  getState,
  nextToken,
  addOrder,
  updateOrder,
  findOrder,
  addBell,
  clearBell,
  addPendingPayment,
  findPendingPayment,
  removePendingPayment,
  findOrderByRazorpayOrderId,
  setTables,
  todayKey,
  dayKey,
};
