import { useEffect, useMemo, useState } from 'react';
import { formatDateTime, formatPrice, STATUS_LABELS } from '../utils/format.js';

function ProductArtwork({ imageUrl, name }) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [imageUrl]);

  if (imageUrl && !imgFailed) {
    return (
      <div className="product-media">
        <img
          className="product-thumb-img"
          src={imageUrl}
          alt={name}
          loading="lazy"
          onError={() => setImgFailed(true)}
        />
      </div>
    );
  }

  return (
    <div className="product-media product-thumb-fallback" aria-hidden="true">
      <svg viewBox="0 0 64 64" width="46" height="46" fill="none">
        <path
          d="M32 10c-9.94 0-18 8.06-18 18 0 6.29 3.22 11.82 8.1 15.05.94.62 1.9 1.72 1.9 2.95v3h16v-3c0-1.23.96-2.33 1.9-2.95C46.78 39.82 50 34.29 50 28c0-9.94-8.06-18-18-18z"
          fill="#FEF3C7"
          stroke="#1E293B"
          strokeWidth="2.5"
        />
        <path
          d="M34 20l-6 9h8l-4 9"
          stroke="#D97706"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path d="M25 53h14M27 57h10" stroke="#1E293B" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
    </div>
  );
}

export default function OrderView({
  products,
  orders,
  loading,
  onCreateOrder,
  onRefresh,
}) {
  const [cart, setCart] = useState([]);
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [customerName, setCustomerName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const categories = useMemo(() => {
    const set = new Set(products.map((p) => p.category || '일반 자재'));
    return ['ALL', ...Array.from(set)];
  }, [products]);

  const visibleProducts = useMemo(() => {
    if (categoryFilter === 'ALL') return products;
    return products.filter((p) => (p.category || '일반 자재') === categoryFilter);
  }, [products, categoryFilter]);

  const cartQtyById = useMemo(() => {
    const map = new Map();
    for (const item of cart) {
      map.set(item.productId, item.quantity);
    }
    return map;
  }, [cart]);

  const enrichedCart = useMemo(() => {
    const productById = new Map(products.map((p) => [p.id, p]));
    return cart
      .map((item) => {
        const product = productById.get(item.productId);
        if (!product || product.is_inquiry_only) return null;
        return {
          ...item,
          name: product.name,
          price: product.price,
          stock: product.stock,
          subtotal: product.price * item.quantity,
        };
      })
      .filter(Boolean);
  }, [cart, products]);

  const totalAmount = useMemo(
    () => enrichedCart.reduce((sum, item) => sum + item.subtotal, 0),
    [enrichedCart],
  );

  const totalCount = useMemo(
    () => enrichedCart.reduce((sum, item) => sum + item.quantity, 0),
    [enrichedCart],
  );

  function addToCart(product) {
    setFeedback(null);
    if (product.is_inquiry_only) {
      setFeedback({
        type: 'error',
        text: `'${product.name}'은(는) 별도 문의 품목으로 장바구니에 담을 수 없습니다.`,
      });
      return;
    }

    const currentQty = cartQtyById.get(product.id) || 0;
    if (currentQty >= product.stock) {
      setFeedback({
        type: 'error',
        text: `'${product.name}'의 남은 재고(${product.stock}개)보다 많이 담을 수 없습니다.`,
      });
      return;
    }

    setCart((prev) => {
      const exists = prev.find((item) => item.productId === product.id);
      if (exists) {
        return prev.map((item) =>
          item.productId === product.id ? { ...item, quantity: item.quantity + 1 } : item,
        );
      }
      return [...prev, { productId: product.id, quantity: 1 }];
    });
  }

  function updateCartQuantity(productId, delta) {
    setFeedback(null);
    const product = products.find((p) => p.id === productId);
    if (!product) return;

    setCart((prev) =>
      prev
        .map((item) => {
          if (item.productId !== productId) return item;
          const nextQty = Math.min(item.quantity + delta, product.stock);
          return { ...item, quantity: nextQty };
        })
        .filter((item) => item.quantity > 0),
    );
  }

  function removeFromCart(productId) {
    setCart((prev) => prev.filter((item) => item.productId !== productId));
  }

  async function handleSubmitOrder(event) {
    event.preventDefault();
    if (enrichedCart.length === 0 || submitting) return;

    setSubmitting(true);
    setFeedback(null);
    try {
      const created = await onCreateOrder({
        customerName: customerName.trim() || '현장 고객',
        items: enrichedCart.map((item) => ({
          productId: item.productId,
          quantity: item.quantity,
        })),
      });
      setCart([]);
      setCustomerName('');
      setFeedback({
        type: 'success',
        text: `주문 #${created.id}이(가) 접수되었습니다! (${formatPrice(created.total_price)})`,
      });
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    } finally {
      setSubmitting(false);
    }
  }

  const recentOrders = orders.slice(0, 5);

  return (
    <div className="order-layout">
      <section className="catalog-section">
        <div className="section-header">
          <div>
            <h2>전기 자재 카탈로그</h2>
            <p className="muted-text">필요한 자재를 선택해 장바구니에 담아주세요. 맞춤 제작 품목은 별도 문의 바랍니다.</p>
          </div>
          <button type="button" className="btn btn-secondary" onClick={onRefresh} disabled={loading}>
            새로고침
          </button>
        </div>

        <div className="filter-pills catalog-filters">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              className={`filter-pill ${categoryFilter === cat ? 'active' : ''}`}
              onClick={() => setCategoryFilter(cat)}
            >
              {cat === 'ALL' ? '전체' : cat}
            </button>
          ))}
        </div>

        {loading && products.length === 0 ? (
          <div className="empty-box">자재 목록을 불러오는 중입니다...</div>
        ) : visibleProducts.length === 0 ? (
          <div className="empty-box">등록된 전기 자재가 없습니다. 관리자 화면에서 자재를 추가해 주세요.</div>
        ) : (
          <div className="product-grid">
            {visibleProducts.map((product) => {
              const inCartQty = cartQtyById.get(product.id) || 0;
              const isInquiry = Boolean(product.is_inquiry_only);
              const isSoldOut = !isInquiry && product.stock <= 0;
              const isMaxInCart = !isInquiry && inCartQty >= product.stock;

              return (
                <article
                  key={product.id}
                  className={`product-card ${isSoldOut ? 'is-sold-out' : ''} ${isInquiry ? 'is-inquiry' : ''}`}
                >
                  <div className="product-card-media-wrap">
                    <ProductArtwork imageUrl={product.image_url} name={product.name} />
                    <div className="product-badges">
                      <span className="category-pill">{product.category || '일반 자재'}</span>
                      {isInquiry ? (
                        <span className="stock-pill inquiry-pill">별도 문의</span>
                      ) : (
                        <span className={`stock-pill ${isSoldOut ? 'sold-out' : ''}`}>
                          {isSoldOut ? '품절' : `재고 ${product.stock}개`}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="product-card-body">
                    <h3>{product.name}</h3>
                    <p className="product-desc">
                      {product.description || 'KS 규격 전기·조명 자재'}
                    </p>
                  </div>

                  <div className="product-card-footer">
                    <strong className={`product-price ${isInquiry ? 'price-inquiry' : ''}`}>
                      {formatPrice(product.price, isInquiry)}
                    </strong>
                    <button
                      type="button"
                      className={`btn ${isInquiry ? 'btn-inquiry-disabled' : 'btn-primary'}`}
                      disabled={isInquiry || isSoldOut || isMaxInCart}
                      onClick={() => addToCart(product)}
                    >
                      {isInquiry
                        ? '장바구니 불가'
                        : isSoldOut
                          ? '품절'
                          : isMaxInCart
                            ? '최대 수량'
                            : '담기'}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <aside className="cart-sidebar">
        <form className="panel cart-panel" onSubmit={handleSubmitOrder}>
          <div className="panel-header">
            <h2>장바구니</h2>
            <span className="count-badge">{totalCount}개</span>
          </div>

          {feedback && (
            <div className={`alert ${feedback.type === 'error' ? 'alert-error' : 'alert-success'}`}>
              {feedback.text}
            </div>
          )}

          <div className="form-field">
            <label htmlFor="customer-name">주문자 / 현장명 (선택)</label>
            <input
              id="customer-name"
              type="text"
              placeholder="예: 성수동 3층 현장, 홍길동"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              maxLength={100}
            />
          </div>

          {enrichedCart.length === 0 ? (
            <div className="empty-cart">장바구니가 비어 있습니다.</div>
          ) : (
            <ul className="cart-list">
              {enrichedCart.map((item) => (
                <li key={item.productId} className="cart-item">
                  <div className="cart-item-info">
                    <strong>{item.name}</strong>
                    <span className="muted-text">
                      {formatPrice(item.price)} × {item.quantity} ={' '}
                      <strong>{formatPrice(item.subtotal)}</strong>
                    </span>
                  </div>
                  <div className="cart-item-controls">
                    <button
                      type="button"
                      className="qty-btn"
                      onClick={() => updateCartQuantity(item.productId, -1)}
                      aria-label={`${item.name} 수량 감소`}
                    >
                      -
                    </button>
                    <span className="qty-value">{item.quantity}</span>
                    <button
                      type="button"
                      className="qty-btn"
                      disabled={item.quantity >= item.stock}
                      onClick={() => updateCartQuantity(item.productId, 1)}
                      aria-label={`${item.name} 수량 증가`}
                    >
                      +
                    </button>
                    <button
                      type="button"
                      className="remove-btn"
                      onClick={() => removeFromCart(item.productId)}
                      aria-label={`${item.name} 삭제`}
                    >
                      ×
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          <div className="cart-summary">
            <div className="summary-row">
              <span>총 주문 금액</span>
              <strong className="total-price">{formatPrice(totalAmount)}</strong>
            </div>
            <button
              type="submit"
              className="btn btn-accent btn-block"
              disabled={enrichedCart.length === 0 || submitting}
            >
              {submitting ? '주문 처리 중...' : '자재 주문하기'}
            </button>
          </div>
        </form>

        <section className="panel recent-orders-panel">
          <div className="panel-header">
            <h3>최근 주문 현황</h3>
          </div>
          {recentOrders.length === 0 ? (
            <p className="muted-text">아직 접수된 주문이 없습니다.</p>
          ) : (
            <ul className="recent-order-list">
              {recentOrders.map((order) => (
                <li key={order.id} className="recent-order-item">
                  <div className="recent-order-top">
                    <span>
                      <strong>#{order.id}</strong> · {order.customer_name}
                    </span>
                    <span className={`status-badge status-${order.status.toLowerCase()}`}>
                      {STATUS_LABELS[order.status] || order.status}
                    </span>
                  </div>
                  <div className="recent-order-sub">
                    <span>
                      {order.items.map((i) => `${i.product_name} ${i.quantity}개`).join(', ')}
                    </span>
                    <span>{formatDateTime(order.created_at)}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </aside>
    </div>
  );
}
