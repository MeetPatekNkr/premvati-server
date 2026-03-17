const express = require('express');
const cors    = require('cors');
const fs      = require('fs');
const path    = require('path');
const { v4: uuidv4 } = require('uuid');

const app  = express();

// ─── FIX 1: Use Railway's PORT env variable ───────────
const PORT = process.env.PORT || 3001;

// ─── FIX 2: Use /tmp for db.json on Railway ───────────
// Railway filesystem is read-only except /tmp
const DB = process.env.NODE_ENV === 'production'
  ? '/tmp/db.json'
  : path.join(__dirname, 'db.json');

// ─── Initial data (used if db.json doesn't exist) ─────
const INITIAL_DATA = {
  menuItems: [
    {
      id: '1', name: 'Gujarati Thali',
      description: 'Spicy and sweet dal, rice, roti, 2 sabzi, papad, pickle',
      price: 120, totalStock: 400, remainingStock: 387,
      category: 'Thali', emoji: '🍽', isAvailableToday: true
    },
    {
      id: '2', name: 'Masala Dosa',
      description: 'Crispy dosa with spiced potato filling, sambar and chutney',
      price: 80, totalStock: 300, remainingStock: 241,
      category: 'South Indian', emoji: '🥘', isAvailableToday: true
    },
    {
      id: '3', name: 'Sabudana Khichdi',
      description: 'Fasting special with peanuts and green chillies',
      price: 60, totalStock: 200, remainingStock: 18,
      category: 'Snacks', emoji: '🫕', isAvailableToday: true
    },
    {
      id: '4', name: 'Puri Bhaji',
      description: 'Soft puris with spiced potato bhaji',
      price: 70, totalStock: 150, remainingStock: 0,
      category: 'Snacks', emoji: '🫓', isAvailableToday: true
    },
    {
      id: '5', name: 'Khichdi',
      description: 'Comfort food with moong dal and rice, ghee drizzled',
      price: 60, totalStock: 200, remainingStock: 142,
      category: 'Rice', emoji: '🍚', isAvailableToday: true
    },
    {
      id: '6', name: 'Premvati Special Thali',
      description: 'Premium thali with extra items, sweet, and buttermilk',
      price: 150, totalStock: 100, remainingStock: 63,
      category: 'Thali', emoji: '🥗', isAvailableToday: true
    },
    {
      id: '7', name: 'Upma',
      description: 'Semolina cooked with vegetables and spices',
      price: 50, totalStock: 150, remainingStock: 89,
      category: 'Snacks', emoji: '🍲', isAvailableToday: false
    },
    {
      id: '8', name: 'Buttermilk',
      description: 'Cold, spiced chaas with curry leaves',
      price: 20, totalStock: 500, remainingStock: 312,
      category: 'Drinks', emoji: '🥛', isAvailableToday: true
    }
  ],
  orders: [],
  tokens: []
};

// ─── Middleware ───────────────────────────────────────
app.use(cors({ origin: '*' }));
app.use(express.json());

// ─── DB Helpers ──────────────────────────────────────
function readDB() {
  try {
    if (!fs.existsSync(DB)) {
      // First run — create db.json with initial data
      fs.writeFileSync(DB, JSON.stringify(INITIAL_DATA, null, 2));
    }
    return JSON.parse(fs.readFileSync(DB, 'utf8'));
  } catch (e) {
    console.error('DB read error:', e.message);
    return { ...INITIAL_DATA };
  }
}

function writeDB(data) {
  try {
    fs.writeFileSync(DB, JSON.stringify(data, null, 2));
  } catch (e) {
    console.error('DB write error:', e.message);
  }
}

// ─── Logger ──────────────────────────────────────────
app.use((req, _res, next) => {
  console.log(`[${new Date().toLocaleTimeString()}] ${req.method} ${req.url}`);
  next();
});

// ─── Root route ──────────────────────────────────────
app.get('/', (_req, res) => {
  res.json({
    name:    'Premvati Bhojanalay API',
    version: '1.0.0',
    status:  'running ✅',
    routes: {
      menu:         'GET  /api/menu',
      addItem:      'POST /api/menu',
      updateItem:   'PUT  /api/menu/:id',
      deleteItem:   'DELETE /api/menu/:id',
      toggleItem:   'PATCH /api/menu/:id/toggle',
      updateStock:  'PATCH /api/menu/:id/stock',
      resetStock:   'POST /api/menu/reset-stock',
      orders:       'GET  /api/orders',
      createOrder:  'POST /api/orders',
      updateOrder:  'PATCH /api/orders/:id/status',
      verifyToken:  'POST /api/tokens/verify',
      stats:        'GET  /api/stats',
      health:       'GET  /health',
    }
  });
});

// ═══════════════════════════════════════════════════
//  MENU ENDPOINTS
// ═══════════════════════════════════════════════════

app.get('/api/menu', (req, res) => {
  const db = readDB();
  res.json({ success: true, data: db.menuItems });
});

app.get('/api/menu/:id', (req, res) => {
  const db   = readDB();
  const item = db.menuItems.find(i => i.id === req.params.id);
  if (!item) return res.status(404).json({ success: false, message: 'Item not found' });
  res.json({ success: true, data: item });
});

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

app.put('/api/menu/:id', (req, res) => {
  const db  = readDB();
  const idx = db.menuItems.findIndex(i => i.id === req.params.id);
  if (idx === -1) return res.status(404).json({ success: false, message: 'Item not found' });
  db.menuItems[idx] = { ...db.menuItems[idx], ...req.body, id: req.params.id };
  writeDB(db);
  console.log(`✏️  Updated item: ${db.menuItems[idx].name}`);
  res.json({ success: true, data: db.menuItems[idx] });
});

app.patch('/api/menu/:id/toggle', (req, res) => {
  const db  = readDB();
  const idx = db.menuItems.findIndex(i => i.id === req.params.id);
  if (idx === -1) return res.status(404).json({ success: false, message: 'Item not found' });
  db.menuItems[idx].isAvailableToday = !db.menuItems[idx].isAvailableToday;
  writeDB(db);
  console.log(`🔄 Toggled: ${db.menuItems[idx].name} → ${db.menuItems[idx].isAvailableToday}`);
  res.json({ success: true, data: db.menuItems[idx] });
});

app.patch('/api/menu/:id/stock', (req, res) => {
  const db  = readDB();
  const idx = db.menuItems.findIndex(i => i.id === req.params.id);
  if (idx === -1) return res.status(404).json({ success: false, message: 'Item not found' });
  db.menuItems[idx].remainingStock = parseInt(req.body.remainingStock);
  writeDB(db);
  console.log(`📦 Stock updated: ${db.menuItems[idx].name} → ${db.menuItems[idx].remainingStock}`);
  res.json({ success: true, data: db.menuItems[idx] });
});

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

app.delete('/api/menu/:id', (req, res) => {
  const db  = readDB();
  const idx = db.menuItems.findIndex(i => i.id === req.params.id);
  if (idx === -1) return res.status(404).json({ success: false, message: 'Item not found' });
  const deleted = db.menuItems.splice(idx, 1)[0];
  writeDB(db);
  console.log(`🗑  Deleted item: ${deleted.name}`);
  res.json({ success: true, message: 'Item deleted' });
});

// ═══════════════════════════════════════════════════
//  ORDER ENDPOINTS
// ═══════════════════════════════════════════════════

app.get('/api/orders', (req, res) => {
  const db = readDB();
  const sorted = [...db.orders].sort(
    (a, b) => new Date(b.createdAt) - new Date(a.createdAt)
  );
  res.json({ success: true, data: sorted });
});

app.get('/api/orders/user/:phone', (req, res) => {
  const db     = readDB();
  const orders = db.orders.filter(o => o.phone === req.params.phone);
  res.json({ success: true, data: orders });
});

app.post('/api/orders', (req, res) => {
  const db = readDB();
  const { items, phone, customerName, paymentMethod } = req.body;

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

  const itemTotal    = items.reduce((s, i) => s + i.price * i.quantity, 0);
  const taxes        = parseFloat((itemTotal * 0.05).toFixed(2));
  const packagingFee = 15;
  const grandTotal   = itemTotal + taxes + packagingFee;
  const tokenNumber  = _generateToken(db.orders.length);

  const order = {
    id:           uuidv4(),
    orderNumber:  `ORD-${Date.now().toString().slice(-6)}`,
    tokenNumber,
    customerName,
    phone,
    items,
    itemTotal,
    taxes,
    packagingFee,
    grandTotal,
    status:       'pending',
    paymentMethod,
    createdAt:    new Date().toISOString(),
  };

  db.orders.push(order);
  writeDB(db);
  console.log(`🛒 New order: ${order.orderNumber} | Token: ${tokenNumber} | ₹${grandTotal}`);
  res.status(201).json({ success: true, data: order });
});

app.patch('/api/orders/:id/status', (req, res) => {
  const db  = readDB();
  const idx = db.orders.findIndex(o => o.id === req.params.id);
  if (idx === -1) return res.status(404).json({ success: false, message: 'Order not found' });

  const prev = db.orders[idx].status;
  db.orders[idx].status = req.body.status;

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

// ═══════════════════════════════════════════════════
//  TOKEN VERIFY
// ═══════════════════════════════════════════════════

app.post('/api/tokens/verify', (req, res) => {
  const db  = readDB();
  const { tokenNumber } = req.body;

  const idx = db.orders.findIndex(
    o => o.tokenNumber === tokenNumber?.toUpperCase()
  );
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

// ═══════════════════════════════════════════════════
//  STATS
// ═══════════════════════════════════════════════════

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
    data: { totalOrders: orders.length, completed, pending, cancelled,
            revenue: parseFloat(revenue.toFixed(2)) },
  });
});

// ─── Health check ─────────────────────────────────
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});

// ─── Token generator ──────────────────────────────
function _generateToken(existingCount) {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const num = String(existingCount + 1).padStart(2, '0');
  const l1  = letters[Math.floor(Math.random() * letters.length)];
  const l2  = letters[Math.floor(Math.random() * letters.length)];
  return `${l1}${num}${l2}`;
}

// ─── Start ────────────────────────────────────────
app.listen(PORT, () => {
  console.log('');
  console.log('  ╔══════════════════════════════════╗');
  console.log('  ║   Premvati Bhojanalay Server     ║');
  console.log('  ╚══════════════════════════════════╝');
  console.log(`  🚀 Running on port ${PORT}`);
  console.log(`  📱 Flutter  → /api/menu`);
  console.log(`  🖥️  Admin   → /api/orders`);
  console.log('');
});