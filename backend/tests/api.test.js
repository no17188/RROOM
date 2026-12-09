import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp } from '../src/app.js';

function createMockDb() {
  let nextProductId = 4;
  let nextOrderId = 1;
  let nextItemId = 1;

  const state = {
    products: [
      {
        id: 1,
        name: '전구',
        category: '조명',
        description: 'E26 LED 전구',
        price: 8500,
        stock: 10,
        is_inquiry_only: false,
        image_url: '',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
      {
        id: 2,
        name: '전선',
        category: '전선/케이블',
        description: 'VCTF 전선 30m',
        price: 32000,
        stock: 3,
        is_inquiry_only: false,
        image_url: '',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
      {
        id: 3,
        name: '배전반',
        category: '배전/분전',
        description: '맞춤 제작 배전반',
        price: 0,
        stock: 0,
        is_inquiry_only: true,
        image_url: '',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
    ],
    orders: [],
    order_items: [],
  };

  async function query(sql, params = []) {
    const normalized = sql.replace(/\s+/g, ' ').trim();

    if (normalized === 'SELECT 1') {
      return { rows: [{ '?column?': 1 }] };
    }

    if (normalized.startsWith('SELECT id, name, category, description, price, stock, is_inquiry_only, image_url, created_at, updated_at FROM products ORDER BY id ASC')) {
      return { rows: [...state.products].sort((a, b) => a.id - b.id) };
    }

    if (normalized.startsWith('SELECT id, name, category, description, price, stock, is_inquiry_only, image_url, created_at, updated_at FROM products WHERE id = $1')) {
      return { rows: state.products.filter((p) => p.id === params[0]) };
    }

    if (normalized.startsWith('SELECT id, stock FROM products WHERE id = $1 FOR UPDATE')) {
      return { rows: state.products.filter((p) => p.id === params[0]).map((p) => ({ id: p.id, stock: p.stock })) };
    }

    if (normalized.startsWith('SELECT id, name, price, stock, is_inquiry_only FROM products WHERE id = ANY($1::int[]) ORDER BY id ASC FOR UPDATE')) {
      const ids = new Set(params[0]);
      return {
        rows: state.products
          .filter((p) => ids.has(p.id))
          .sort((a, b) => a.id - b.id)
          .map((p) => ({
            id: p.id,
            name: p.name,
            price: p.price,
            stock: p.stock,
            is_inquiry_only: p.is_inquiry_only,
          })),
      };
    }

    if (normalized.startsWith('INSERT INTO products')) {
      const [name, category, description, price, stock, is_inquiry_only, image_url] = params;
      if (state.products.some((p) => p.name === name)) {
        const err = new Error('duplicate key');
        err.code = '23505';
        throw err;
      }
      const row = {
        id: nextProductId++,
        name,
        category,
        description,
        price,
        stock,
        is_inquiry_only,
        image_url,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      state.products.push(row);
      return { rows: [row] };
    }

    if (normalized.startsWith('UPDATE products SET name = $1')) {
      const [name, category, description, price, stock, is_inquiry_only, image_url, id] = params;
      const product = state.products.find((p) => p.id === id);
      if (!product) return { rows: [] };
      Object.assign(product, {
        name,
        category,
        description,
        price,
        stock,
        is_inquiry_only,
        image_url,
        updated_at: new Date().toISOString(),
      });
      return { rows: [product] };
    }

    if (normalized.startsWith('UPDATE products SET stock = $1')) {
      const [stock, id] = params;
      const product = state.products.find((p) => p.id === id);
      if (!product) return { rows: [] };
      product.stock = stock;
      product.updated_at = new Date().toISOString();
      return { rows: [product] };
    }

    if (normalized.startsWith('UPDATE products SET stock = stock - $1')) {
      const [qty, id] = params;
      const product = state.products.find((p) => p.id === id);
      if (product) product.stock -= qty;
      return { rows: [] };
    }

    if (normalized.startsWith('UPDATE products SET stock = stock + $1')) {
      const [qty, id] = params;
      const product = state.products.find((p) => p.id === id);
      if (product) product.stock += qty;
      return { rows: [] };
    }

    if (normalized.startsWith('DELETE FROM products WHERE id = $1')) {
      const idx = state.products.findIndex((p) => p.id === params[0]);
      if (idx === -1) return { rows: [] };
      const [removed] = state.products.splice(idx, 1);
      return { rows: [{ id: removed.id }] };
    }

    if (normalized.startsWith('SELECT id, customer_name, status, total_price, created_at, updated_at FROM orders WHERE status = $1')) {
      return {
        rows: state.orders.filter((o) => o.status === params[0]).sort((a, b) => b.id - a.id),
      };
    }

    if (normalized.startsWith('SELECT id, customer_name, status, total_price, created_at, updated_at FROM orders WHERE id = $1')) {
      return { rows: state.orders.filter((o) => o.id === params[0]) };
    }

    if (normalized.startsWith('SELECT id, customer_name, status, total_price, created_at, updated_at FROM orders ORDER BY')) {
      return { rows: [...state.orders].sort((a, b) => b.id - a.id) };
    }

    if (normalized.startsWith('SELECT id, status FROM orders WHERE id = $1 FOR UPDATE')) {
      return { rows: state.orders.filter((o) => o.id === params[0]).map((o) => ({ id: o.id, status: o.status })) };
    }

    if (normalized.startsWith('SELECT id, order_id, product_id, product_name, unit_price, quantity, subtotal FROM order_items WHERE order_id = ANY($1::int[])')) {
      const ids = new Set(params[0]);
      return { rows: state.order_items.filter((i) => ids.has(i.order_id)) };
    }

    if (normalized.startsWith('SELECT id, order_id, product_id, product_name, unit_price, quantity, subtotal FROM order_items WHERE order_id = $1')) {
      return { rows: state.order_items.filter((i) => i.order_id === params[0]) };
    }

    if (normalized.startsWith('SELECT product_id, quantity FROM order_items WHERE order_id = $1')) {
      return { rows: state.order_items.filter((i) => i.order_id === params[0]) };
    }

    if (normalized.startsWith('INSERT INTO orders')) {
      const [customer_name, total_price] = params;
      const row = {
        id: nextOrderId++,
        customer_name,
        status: 'PENDING',
        total_price,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      state.orders.push(row);
      return { rows: [row] };
    }

    if (normalized.startsWith('INSERT INTO order_items')) {
      const [order_id, product_id, product_name, unit_price, quantity, subtotal] = params;
      const row = {
        id: nextItemId++,
        order_id,
        product_id,
        product_name,
        unit_price,
        quantity,
        subtotal,
      };
      state.order_items.push(row);
      return { rows: [row] };
    }

    if (normalized.startsWith('UPDATE orders SET status = $1')) {
      const [status, id] = params;
      const order = state.orders.find((o) => o.id === id);
      if (order) {
        order.status = status;
        order.updated_at = new Date().toISOString();
      }
      return { rows: [] };
    }

    if (normalized.startsWith('DELETE FROM orders WHERE id = $1')) {
      const idx = state.orders.findIndex((o) => o.id === params[0]);
      if (idx !== -1) state.orders.splice(idx, 1);
      state.order_items = state.order_items.filter((i) => i.order_id !== params[0]);
      return { rows: [] };
    }

    throw new Error(`Unhandled SQL in mock: ${normalized}`);
  }

  return {
    state,
    query,
    async withTransaction(callback) {
      const snapshot = structuredClone(state);
      try {
        return await callback({ query });
      } catch (err) {
        state.products = snapshot.products;
        state.orders = snapshot.orders;
        state.order_items = snapshot.order_items;
        throw err;
      }
    },
  };
}

async function startTestServer() {
  const db = createMockDb();
  const app = createApp(db);
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  return { server, baseUrl: `http://127.0.0.1:${port}`, db };
}

test('Inquiry-only product (배전반) cannot be ordered via API', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    const res = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customerName: '현장 A',
        items: [{ productId: 3, quantity: 1 }],
      }),
    });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.match(body.error, /별도 문의 품목/);
  } finally {
    server.close();
  }
});

test('Order creation deducts stock and cancellation restores stock', async () => {
  const { server, baseUrl, db } = await startTestServer();
  try {
    let res = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customerName: '대성전기',
        items: [
          { productId: 1, quantity: 2 },
          { productId: 2, quantity: 1 },
        ],
      }),
    });
    assert.equal(res.status, 201);
    const order = await res.json();
    assert.equal(order.total_price, 49000);
    assert.equal(db.state.products.find((p) => p.id === 1).stock, 8);
    assert.equal(db.state.products.find((p) => p.id === 2).stock, 2);

    res = await fetch(`${baseUrl}/api/orders/${order.id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'CANCELLED' }),
    });
    assert.equal(res.status, 200);
    assert.equal(db.state.products.find((p) => p.id === 1).stock, 10);
    assert.equal(db.state.products.find((p) => p.id === 2).stock, 3);
  } finally {
    server.close();
  }
});
