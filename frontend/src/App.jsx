import { useCallback, useEffect, useState } from 'react';
import { api } from './api/client.js';
import OrderView from './components/OrderView.jsx';
import AdminView from './components/AdminView.jsx';

export default function App() {
  const [tab, setTab] = useState('order');
  const [products, setProducts] = useState([]);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [productList, orderList] = await Promise.all([api.getProducts(), api.getOrders()]);
      setProducts(productList);
      setOrders(orderList);
    } catch (err) {
      setError(err.message || '백엔드 서버 또는 데이터베이스에 연결할 수 없습니다.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleCreateOrder(payload) {
    const created = await api.createOrder(payload);
    await loadData();
    return created;
  }

  async function handleCreateProduct(payload) {
    await api.createProduct(payload);
    await loadData();
  }

  async function handleUpdateProduct(id, payload) {
    await api.updateProduct(id, payload);
    await loadData();
  }

  async function handleAdjustStock(id, payload) {
    const updated = await api.adjustProductStock(id, payload);
    setProducts((prev) => prev.map((p) => (p.id === id ? updated : p)));
  }

  async function handleDeleteProduct(id) {
    await api.deleteProduct(id);
    await loadData();
  }

  async function handleUpdateOrderStatus(id, status) {
    await api.updateOrderStatus(id, status);
    await loadData();
  }

  async function handleDeleteOrder(id) {
    await api.deleteOrder(id);
    await loadData();
  }

  return (
    <div className="app-shell">
      <header className="top-bar">
        <div className="top-bar-inner">
          <div className="brand">
            <span className="brand-mark" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none">
                <path
                  d="M13 2L4 14h7l-1 8 10-12h-7l0-8z"
                  fill="#F59E0B"
                  stroke="#F59E0B"
                  strokeWidth="1.5"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
            <div>
              <h1>RROOM</h1>
              <p className="brand-sub">Electrical &amp; Lighting Supply Order</p>
            </div>
          </div>

          <nav className="main-nav" aria-label="화면 전환">
            <button
              type="button"
              className={`nav-tab ${tab === 'order' ? 'active' : ''}`}
              onClick={() => setTab('order')}
            >
              자재 주문
            </button>
            <button
              type="button"
              className={`nav-tab ${tab === 'admin' ? 'active' : ''}`}
              onClick={() => setTab('admin')}
            >
              관리자
            </button>
          </nav>
        </div>
      </header>

      <main className="main-content">
        {error && (
          <div className="alert alert-error global-error">
            <span>{error}</span>
            <button type="button" className="btn btn-secondary" onClick={loadData}>
              다시 시도
            </button>
          </div>
        )}

        {tab === 'order' ? (
          <OrderView
            products={products}
            orders={orders}
            loading={loading}
            onCreateOrder={handleCreateOrder}
            onRefresh={loadData}
          />
        ) : (
          <AdminView
            products={products}
            orders={orders}
            loading={loading}
            onCreateProduct={handleCreateProduct}
            onUpdateProduct={handleUpdateProduct}
            onAdjustStock={handleAdjustStock}
            onDeleteProduct={handleDeleteProduct}
            onUpdateOrderStatus={handleUpdateOrderStatus}
            onDeleteOrder={handleDeleteOrder}
            onRefresh={loadData}
          />
        )}
      </main>
    </div>
  );
}
