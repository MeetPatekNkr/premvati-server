const express = require('express');
const cors    = require('cors');
const fs      = require('fs');
const path    = require('path');
const { v4: uuidv4 } = require('uuid');

const app  = express();
const PORT = 3001;
const DB   = path.join(__dirname, 'db.json');

// ─── Middleware ───────────────────────────────────────────
app.use(cors({ origin: '*' }));  // allow Flutter app + React admin
app.use(express.json());

// ─── DB Helpers ──────────────────────────────────────────
function readDB() {
  return JSON.parse(fs.readFileSync(DB, 'utf8'));
}
function writeDB(data) {
  fs.writeFileSync(DB, JSON.stringify(data, null, 2));
}

// ─── Logger ──────────────────────────────────────────────
app.use((req, _res, next) => {
  console.log(`[${new Date().toLocaleTimeString()}] ${req.method} ${req.url}`);
  next();
});

// ═══════════════════════════════════════════════════════
//  MENU ENDPOINTS
// ═══════════════════════════════════════════════════════

// GET all menu items (Flutter user app + admin panel reads this)
app.get('/api/menu', (req, res) => {
  const db = readDB();
  res.json({ success: true, data: db.menuItems });
});

// GET single menu item
app.get('/api/menu/:id', (req, res) => {
  const db   = readDB();
  const item = db.menuItems.find(i => i.id === req.params.id);
  if (!item) return res.status(404).json({ success: false, message: 'Item not found' });
  res.json({ success: true, data: item });
});

// POST add new menu item  (admin panel)
app.post('/api/menu', (req, res) => {
  const db   = readDB();
  const item = {
    id:               uuidv4(),
    name:             req.body.name,
    description:      req.body.description || '',
    price:            parseFloat(req.body.price),
    totalStock:       parseInt(req.body.totalStock),
    remainingStock:   parseInt(req.body.remainingStock ?? req.body.totalStock),
    category:         req.body.category,
    emoji:            req.body.emoji || '🍽',
    isAvailableToday: req.body.isAvailableToday ?? true,
  };
  db.menuItems.push(item);
  writeDB(db);
  console.log(`✅ Added item: ${item.name}`);
  res.status(201).json({ success: true, data: item });
});

// PUT update menu item  (admin panel — name, price, stock, availability)
app.put('/api/menu/:id', (req, res) => {
  const db  = readDB();
  const idx = db.menuItems.findIndex(i => i.id === req.params.id);
  if (idx === -1) return res.status(404).json({ success: false, message: 'Item not found' });

  db.menuItems[idx] = { ...db.menuItems[idx], ...req.body, id: req.params.id };
  writeDB(db);
  console.log(`✏️  Updated item: ${db.menuItems[idx].name}`);
  res.json({ success: true, data: db.menuItems[idx] });
});

// PATCH toggle availability  (admin panel)
app.patch('/api/menu/:id/toggle', (req, res) => {
  const db  = readDB();
  const idx = db.menuItems.findIndex(i => i.id === req.params.id);
  if (idx === -1) return res.status(404).json({ success: false, message: 'Item not found' });

  db.menuItems[idx].isAvailableToday = !db.menuItems[idx].isAvailableToday;
  writeDB(db);
  console.log(`🔄 Toggled: ${db.menuItems[idx].name} → ${db.menuItems[idx].isAvailableToday}`);
  res.json({ success: true, data: db.menuItems[idx] });
});

// PATCH update stock  (admin panel)
app.patch('/api/menu/:id/stock', (req, res) => {
  const db  = readDB();
  const idx = db.menuItems.findIndex(i => i.id === req.params.id);
  if (idx === -1) return res.status(404).json({ success: false, message: 'Item not found' });

  db.menuItems[idx].remainingStock = parseInt(req.body.remainingStock);
  writeDB(db);
  console.log(`📦 Stock updated: ${db.menuItems[idx].name} → ${db.menuItems[idx].remainingStock}`);
  res.json({ success: true, data: db.menuItems[idx] });
});

// POST reset all daily stock  (admin panel)
app.post('/api/menu/reset-stock', (req, res) => {
  const db = readDB();
  db.menuItems = db.menuItems.map(item => ({
    ...item,
    remainingStock: item.totalStock,
  }));
  writeDB(db);
  console.log('🔄 Daily stock reset for all items');
  res.json({ success: true, message: 'All stock reset to daily total' });
});

// DELETE menu item  (admin panel)
app.delete('/api/menu/:id', (req, res) => {
  const db  = readDB();
  const idx = db.menuItems.findIndex(i => i.id === req.params.id);
  if (idx === -1) return res.status(404).json({ success: false, message: 'Item not found' });

  const deleted = db.menuItems.splice(idx, 1)[0];
  writeDB(db);
  console.log(`🗑  Deleted item: ${deleted.name}`);
  res.json({ success: true, message: 'Item deleted' });
});

// ═══════════════════════════════════════════════════════
//  ORDER ENDPOINTS
// ═══════════════════════════════════════════════════════

// GET all orders  (admin panel)
app.get('/api/orders', (req, res) => {
  const db = readDB();
  const sorted = [...db.orders].sort(
    (a, b) => new Date(b.createdAt) - new Date(a.createdAt)
  );
  res.json({ success: true, data: sorted });
});

// GET orders for a specific user  (Flutter app)
app.get('/api/orders/user/:phone', (req, res) => {
  const db     = readDB();
  const orders = db.orders.filter(o => o.phone === req.params.phone);
  res.json({ success: true, data: orders });
});

// POST create new order  (Flutter app after payment)
app.post('/api/orders', (req, res) => {
  const db = readDB();
  const { items, phone, customerName, paymentMethod } = req.body;

  // Validate stock and deduct
  for (const cartItem of items) {
    const menuIdx = db.menuItems.findIndex(m => m.id === cartItem.menuItemId);
    if (menuIdx === -1) {
      return res.status(400).json({ success: false, message: `Item ${cartItem.name} not found` });
    }
    if (db.menuItems[menuIdx].remainingStock < cartItem.quantity) {
      return res.status(400).json({
        success: false,
        message: `${db.menuItems[menuIdx].name} only has ${db.menuItems[menuIdx].remainingStock} left`
      });
    }
    db.menuItems[menuIdx].remainingStock -= cartItem.quantity;
  }

  // Calculate totals
  const itemTotal    = items.reduce((s, i) => s + i.price * i.quantity, 0);
  const taxes        = parseFloat((itemTotal * 0.05).toFixed(2));
  const packagingFee = 15;
  const grandTotal   = itemTotal + taxes + packagingFee;

  // Generate token
  const tokenNumber = _generateToken(db.orders.length);

  const order = {
    id:            uuidv4(),
    orderNumber:   `ORD-${Date.now().toString().slice(-6)}`,
    tokenNumber,
    customerName,
    phone,
    items,
    itemTotal,
    taxes,
    packagingFee,
    grandTotal,
    status:        'pending',
    paymentMethod,
    createdAt:     new Date().toISOString(),
  };

  db.orders.push(order);
  writeDB(db);

  console.log(`🛒 New order: ${order.orderNumber} | Token: ${tokenNumber} | ₹${grandTotal}`);
  res.status(201).json({ success: true, data: order });
});

// PATCH update order status  (admin panel)
app.patch('/api/orders/:id/status', (req, res) => {
  const db  = readDB();
  const idx = db.orders.findIndex(o => o.id === req.params.id);
  if (idx === -1) return res.status(404).json({ success: false, message: 'Order not found' });

  const prev = db.orders[idx].status;
  db.orders[idx].status = req.body.status;

  // If cancelling — restore stock
  if (req.body.status === 'cancelled' && prev !== 'cancelled') {
    for (const item of db.orders[idx].items) {
      const mIdx = db.menuItems.findIndex(m => m.id === item.menuItemId);
      if (mIdx !== -1) db.menuItems[mIdx].remainingStock += item.quantity;
    }
  }

  writeDB(db);
  console.log(`📋 Order ${db.orders[idx].orderNumber}: ${prev} → ${req.body.status}`);
  res.json({ success: true, data: db.orders[idx] });
});

// ═══════════════════════════════════════════════════════
//  TOKEN VERIFY ENDPOINT
// ═══════════════════════════════════════════════════════

// POST verify token  (admin scanner)
app.post('/api/tokens/verify', (req, res) => {
  const db    = readDB();
  const { tokenNumber } = req.body;

  const idx = db.orders.findIndex(o => o.tokenNumber === tokenNumber?.toUpperCase());
  if (idx === -1) {
    return res.status(404).json({ success: false, message: 'Token not found' });
  }

  const order = db.orders[idx];
  if (order.status === 'completed') {
    return res.status(409).json({ success: false, message: 'Token already used', order });
  }
  if (order.status === 'cancelled') {
    return res.status(400).json({ success: false, message: 'Order was cancelled', order });
  }

  db.orders[idx].status = 'completed';
  db.orders[idx].usedAt = new Date().toISOString();
  writeDB(db);

  console.log(`✅ Token verified: ${tokenNumber} — ${order.customerName}`);
  res.json({ success: true, message: 'Token verified successfully', order: db.orders[idx] });
});

// ═══════════════════════════════════════════════════════
//  STATS ENDPOINT
// ═══════════════════════════════════════════════════════
app.get('/api/stats', (req, res) => {
  const db        = readDB();
  const orders    = db.orders;
  const completed = orders.filter(o => o.status === 'completed').length;
  const pending   = orders.filter(o => o.status === 'pending').length;
  const cancelled = orders.filter(o => o.status === 'cancelled').length;
  const revenue   = orders
    .filter(o => o.status !== 'cancelled')
    .reduce((s, o) => s + o.grandTotal, 0);

  res.json({
    success: true,
    data: {
      totalOrders: orders.length,
      completed, pending, cancelled,
      revenue: parseFloat(revenue.toFixed(2)),
    },
  });
});

// ─── Health check ─────────────────────────────────────
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});

// ─── Token generator ──────────────────────────────────
function _generateToken(existingCount) {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const num     = String(existingCount + 1).padStart(2, '0');
  const l1      = letters[Math.floor(Math.random() * letters.length)];
  const l2      = letters[Math.floor(Math.random() * letters.length)];
  return `${l1}${num}${l2}`;
}

// ─── Start server ─────────────────────────────────────
app.listen(PORT, () => {
  console.log('');
  console.log('  ╔══════════════════════════════════╗');
  console.log('  ║   Premvati Bhojanalay Server     ║');
  console.log('  ╚══════════════════════════════════╝');
  console.log(`  🚀 API running at http://localhost:${PORT}`);
  console.log(`  📱 Flutter app  → http://localhost:${PORT}/api/menu`);
  console.log(`  🖥️  Admin panel  → http://localhost:${PORT}/api/orders`);
  console.log('');
});
