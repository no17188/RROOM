import { useMemo, useState } from 'react';
import { formatDateTime, formatPrice, STATUS_LABELS } from '../utils/format.js';

const EMPTY_FORM = {
  name: '',
  category: '조명',
  description: '',
  price: '',
  stock: '',
  is_inquiry_only: false,
  image_url: '',
};

export default function AdminView({
  products,
  orders,
  loading,
  onCreateProduct,
  onUpdateProduct,
  onAdjustStock,
  onDeleteProduct,
  onUpdateOrderStatus,
  onDeleteOrder,
  onRefresh,
}) {
  const [activeSubTab, setActiveSubTab] = useState('orders');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [editingProductId, setEditingProductId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const stats = useMemo(() => {
    const counts = { total: orders.length, PENDING: 0, PREPARING: 0, COMPLETED: 0 };
    for (const order of orders) {
      if (counts[order.status] !== undefined) {
        counts[order.status] += 1;
      }
    }
    const soldOutProducts = products.filter((p) => !p.is_inquiry_only && p.stock <= 0).length;
    return { ...counts, soldOutProducts };
  }, [orders, products]);

  const filteredOrders = useMemo(() => {
    if (statusFilter === 'ALL') return orders;
    return orders.filter((order) => order.status === statusFilter);
  }, [orders, statusFilter]);

  function startEditProduct(product) {
    setEditingProductId(product.id);
    setForm({
      name: product.name,
      category: product.category || '일반 자재',
      description: product.description || '',
      price: String(product.price),
      stock: String(product.stock),
      is_inquiry_only: Boolean(product.is_inquiry_only),
      image_url: product.image_url || '',
    });
    setFeedback(null);
  }

  function resetForm() {
    setEditingProductId(null);
    setForm(EMPTY_FORM);
  }

  async function handleSaveProduct(event) {
    event.preventDefault();
    if (busy) return;

    setBusy(true);
    setFeedback(null);
    try {
      const payload = {
        name: form.name.trim(),
        category: form.category.trim() || '일반 자재',
        description: form.description.trim(),
        price: form.is_inquiry_only ? 0 : Number(form.price),
        stock: Number(form.stock === '' ? 0 : form.stock),
        is_inquiry_only: Boolean(form.is_inquiry_only),
        image_url: form.image_url.trim(),
      };

      if (editingProductId) {
        await onUpdateProduct(editingProductId, payload);
        setFeedback({ type: 'success', text: `'${payload.name}' 자재 정보가 수정되었습니다.` });
      } else {
        await onCreateProduct(payload);
        setFeedback({ type: 'success', text: `'${payload.name}' 자재가 등록되었습니다.` });
      }
      resetForm();
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  }

  async function handleStockDelta(productId, delta) {
    setFeedback(null);
    try {
      await onAdjustStock(productId, { delta });
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    }
  }

  async function handleDeleteProduct(product) {
    if (!window.confirm(`'${product.name}' 자재를 삭제하시겠습니까?`)) return;
    setFeedback(null);
    try {
      await onDeleteProduct(product.id);
      if (editingProductId === product.id) resetForm();
      setFeedback({ type: 'success', text: `'${product.name}' 자재가 삭제되었습니다.` });
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    }
  }

  async function handleStatusChange(orderId, status) {
    setFeedback(null);
    try {
      await onUpdateOrderStatus(orderId, status);
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    }
  }

  async function handleDeleteOrder(orderId) {
    if (!window.confirm(`주문 #${orderId} 내역을 삭제하시겠습니까?`)) return;
    setFeedback(null);
    try {
      await onDeleteOrder(orderId);
      setFeedback({ type: 'success', text: `주문 #${orderId}이(가) 삭제되었습니다.` });
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    }
  }

  return (
    <div className="admin-layout">
      <section className="kpi-grid">
        <div className="kpi-card">
          <span className="kpi-label">총 주문</span>
          <strong className="kpi-value">{stats.total}건</strong>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">주문접수</span>
          <strong className="kpi-value">{stats.PENDING}건</strong>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">출고준비</span>
          <strong className="kpi-value">{stats.PREPARING}건</strong>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">출고완료</span>
          <strong className="kpi-value">{stats.COMPLETED}건</strong>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">품절 자재</span>
          <strong className="kpi-value">{stats.soldOutProducts}개</strong>
        </div>
      </section>

      <div className="admin-toolbar">
        <div className="subtab-group">
          <button
            type="button"
            className={`subtab-btn ${activeSubTab === 'orders' ? 'active' : ''}`}
            onClick={() => setActiveSubTab('orders')}
          >
            주문 현황 관리
          </button>
          <button
            type="button"
            className={`subtab-btn ${activeSubTab === 'products' ? 'active' : ''}`}
            onClick={() => setActiveSubTab('products')}
          >
            자재 · 재고 관리
          </button>
        </div>

        <button type="button" className="btn btn-secondary" onClick={onRefresh} disabled={loading}>
          새로고침
        </button>
      </div>

      {feedback && (
        <div className={`alert ${feedback.type === 'error' ? 'alert-error' : 'alert-success'}`}>
          {feedback.text}
        </div>
      )}

      {activeSubTab === 'orders' ? (
        <section className="panel">
          <div className="panel-header panel-header-wrap">
            <h2>주문 상태 관리</h2>
            <div className="filter-pills">
              {[
                { key: 'ALL', label: '전체' },
                { key: 'PENDING', label: '주문접수' },
                { key: 'PREPARING', label: '출고준비' },
                { key: 'COMPLETED', label: '출고완료' },
                { key: 'CANCELLED', label: '취소' },
              ].map((item) => (
                <button
                  key={item.key}
                  type="button"
                  className={`filter-pill ${statusFilter === item.key ? 'active' : ''}`}
                  onClick={() => setStatusFilter(item.key)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {filteredOrders.length === 0 ? (
            <div className="empty-box">표시할 주문이 없습니다.</div>
          ) : (
            <div className="order-list">
              {filteredOrders.map((order) => (
                <article key={order.id} className="order-row-card">
                  <div className="order-row-main">
                    <div className="order-row-title">
                      <strong>주문 #{order.id}</strong>
                      <span className="customer-tag">{order.customer_name}</span>
                      <span className={`status-badge status-${order.status.toLowerCase()}`}>
                        {STATUS_LABELS[order.status] || order.status}
                      </span>
                      <span className="muted-text">{formatDateTime(order.created_at)}</span>
                    </div>
                    <ul className="order-items-inline">
                      {order.items.map((item) => (
                        <li key={item.id}>
                          {item.product_name} × {item.quantity} ({formatPrice(item.subtotal)})
                        </li>
                      ))}
                    </ul>
                    <div className="order-row-total">
                      합계: <strong>{formatPrice(order.total_price)}</strong>
                    </div>
                  </div>

                  <div className="order-row-actions">
                    {order.status === 'PENDING' && (
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => handleStatusChange(order.id, 'PREPARING')}
                      >
                        출고 준비
                      </button>
                    )}
                    {order.status === 'PREPARING' && (
                      <button
                        type="button"
                        className="btn btn-success"
                        onClick={() => handleStatusChange(order.id, 'COMPLETED')}
                      >
                        출고 완료
                      </button>
                    )}
                    {(order.status === 'PENDING' || order.status === 'PREPARING') && (
                      <button
                        type="button"
                        className="btn btn-warning"
                        onClick={() => handleStatusChange(order.id, 'CANCELLED')}
                      >
                        주문 취소
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-danger-outline"
                      onClick={() => handleDeleteOrder(order.id)}
                    >
                      삭제
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      ) : (
        <div className="product-admin-grid">
          <form className="panel product-form-panel" onSubmit={handleSaveProduct}>
            <div className="panel-header">
              <h2>{editingProductId ? '전기 자재 수정' : '새 전기 자재 등록'}</h2>
              {editingProductId && (
                <button type="button" className="btn btn-secondary" onClick={resetForm}>
                  취소
                </button>
              )}
            </div>

            <div className="form-field">
              <label htmlFor="product-name">자재 이름 *</label>
              <input
                id="product-name"
                type="text"
                required
                maxLength={100}
                placeholder="예: LED 전구"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </div>

            <div className="form-field">
              <label htmlFor="product-category">분류</label>
              <input
                id="product-category"
                type="text"
                maxLength={50}
                placeholder="예: 조명, 전선/케이블, 배전/분전"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
              />
            </div>

            <div className="form-field">
              <label htmlFor="product-desc">규격 / 설명</label>
              <textarea
                id="product-desc"
                rows={3}
                placeholder="정격 용량, 길이, 색온도 등 상세 설명"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
            </div>

            <label className="checkbox-field">
              <input
                type="checkbox"
                checked={form.is_inquiry_only}
                onChange={(e) =>
                  setForm({
                    ...form,
                    is_inquiry_only: e.target.checked,
                    price: e.target.checked ? '0' : form.price,
                  })
                }
              />
              <span>별도 문의 품목 (가격 &apos;문의바람&apos; 표시 · 장바구니 불가)</span>
            </label>

            <div className="form-row-two">
              <div className="form-field">
                <label htmlFor="product-price">가격 (원)</label>
                <input
                  id="product-price"
                  type="number"
                  required={!form.is_inquiry_only}
                  disabled={form.is_inquiry_only}
                  min="0"
                  step="100"
                  placeholder={form.is_inquiry_only ? '문의바람' : '8500'}
                  value={form.is_inquiry_only ? '' : form.price}
                  onChange={(e) => setForm({ ...form, price: e.target.value })}
                />
              </div>

              <div className="form-field">
                <label htmlFor="product-stock">재고 수량 *</label>
                <input
                  id="product-stock"
                  type="number"
                  required
                  min="0"
                  step="1"
                  placeholder="20"
                  value={form.stock}
                  onChange={(e) => setForm({ ...form, stock: e.target.value })}
                />
              </div>
            </div>

            <div className="form-field">
              <label htmlFor="product-image">이미지 URL (선택)</label>
              <input
                id="product-image"
                type="url"
                placeholder="https://..."
                value={form.image_url}
                onChange={(e) => setForm({ ...form, image_url: e.target.value })}
              />
            </div>

            <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
              {busy ? '저장 중...' : editingProductId ? '수정 내용 저장' : '자재 등록'}
            </button>
          </form>

          <section className="panel">
            <div className="panel-header">
              <h2>재고 및 자재 목록</h2>
              <span className="count-badge">{products.length}개</span>
            </div>

            {products.length === 0 ? (
              <div className="empty-box">등록된 전기 자재가 없습니다.</div>
            ) : (
              <div className="inventory-list">
                {products.map((product) => (
                  <div key={product.id} className="inventory-row">
                    <div className="inventory-info">
                      <div className="inventory-title">
                        <strong>{product.name}</strong>
                        <span className="category-pill">{product.category || '일반 자재'}</span>
                        {product.is_inquiry_only ? (
                          <span className="stock-pill inquiry-pill">별도 문의</span>
                        ) : (
                          <span className={`stock-pill ${product.stock <= 0 ? 'sold-out' : ''}`}>
                            {product.stock <= 0 ? '품절' : `재고 ${product.stock}개`}
                          </span>
                        )}
                      </div>
                      <span className={`muted-text ${product.is_inquiry_only ? 'price-inquiry' : ''}`}>
                        {formatPrice(product.price, product.is_inquiry_only)}
                      </span>
                      {product.description && (
                        <p className="inventory-desc">{product.description}</p>
                      )}
                    </div>

                    <div className="inventory-actions">
                      {!product.is_inquiry_only && (
                        <div className="stock-step-group">
                          <button
                            type="button"
                            className="qty-btn"
                            disabled={product.stock <= 0}
                            onClick={() => handleStockDelta(product.id, -1)}
                          >
                            -1
                          </button>
                          <button
                            type="button"
                            className="qty-btn"
                            onClick={() => handleStockDelta(product.id, 1)}
                          >
                            +1
                          </button>
                          <button
                            type="button"
                            className="qty-btn"
                            onClick={() => handleStockDelta(product.id, 5)}
                          >
                            +5
                          </button>
                        </div>
                      )}

                      <div className="crud-btn-group">
                        <button
                          type="button"
                          className="btn btn-secondary"
                          onClick={() => startEditProduct(product)}
                        >
                          수정
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger-outline"
                          onClick={() => handleDeleteProduct(product)}
                        >
                          삭제
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
