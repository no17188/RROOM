import { Router } from 'express';
import { HttpError, parsePositiveInt } from '../utils/httpError.js';

export const ORDER_STATUSES = ['PENDING', 'PREPARING', 'COMPLETED', 'CANCELLED'];

function aggregateOrderItems(rawItems) {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    throw new HttpError(400, '주문할 전기 자재를 1개 이상 선택해주세요.');
  }

  const quantityByProductId = new Map();
  for (const item of rawItems) {
    const productId = parsePositiveInt(item?.productId, '자재 ID');
    const quantity = parsePositiveInt(item?.quantity, '수량');
    quantityByProductId.set(productId, (quantityByProductId.get(productId) || 0) + quantity);
  }

  return Array.from(quantityByProductId.entries()).map(([productId, quantity]) => ({
    productId,
    quantity,
  }));
}

async function fetchOrderWithItems(clientOrDb, orderId) {
  const { rows: orderRows } = await clientOrDb.query(
    'SELECT id, customer_name, status, total_price, created_at, updated_at FROM orders WHERE id = $1',
    [orderId],
  );
  if (orderRows.length === 0) {
    return null;
  }

  const { rows: itemRows } = await clientOrDb.query(
    'SELECT id, order_id, product_id, product_name, unit_price, quantity, subtotal FROM order_items WHERE order_id = $1 ORDER BY id ASC',
    [orderId],
  );

  return { ...orderRows[0], items: itemRows };
}

export function createOrdersRouter(db) {
  const router = Router();

  router.get('/', async (req, res, next) => {
    try {
      const { status } = req.query;
      let ordersQuery =
        'SELECT id, customer_name, status, total_price, created_at, updated_at FROM orders';
      const params = [];

      if (status) {
        if (!ORDER_STATUSES.includes(status)) {
          throw new HttpError(400, '유효하지 않은 주문 상태입니다.');
        }
        ordersQuery += ' WHERE status = $1';
        params.push(status);
      }

      ordersQuery += ' ORDER BY created_at DESC, id DESC';

      const { rows: orderRows } = await db.query(ordersQuery, params);
      if (orderRows.length === 0) {
        return res.json([]);
      }

      const orderIds = orderRows.map((o) => o.id);
      const { rows: itemRows } = await db.query(
        'SELECT id, order_id, product_id, product_name, unit_price, quantity, subtotal FROM order_items WHERE order_id = ANY($1::int[]) ORDER BY id ASC',
        [orderIds],
      );

      const itemsByOrderId = new Map();
      for (const item of itemRows) {
        if (!itemsByOrderId.has(item.order_id)) {
          itemsByOrderId.set(item.order_id, []);
        }
        itemsByOrderId.get(item.order_id).push(item);
      }

      const result = orderRows.map((order) => ({
        ...order,
        items: itemsByOrderId.get(order.id) || [],
      }));

      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id', async (req, res, next) => {
    try {
      const id = parsePositiveInt(req.params.id, '주문 ID');
      const order = await fetchOrderWithItems(db, id);
      if (!order) {
        throw new HttpError(404, '해당 주문을 찾을 수 없습니다.');
      }
      res.json(order);
    } catch (err) {
      next(err);
    }
  });

  router.post('/', async (req, res, next) => {
    try {
      const rawName = typeof req.body?.customerName === 'string' ? req.body.customerName.trim() : '';
      const customerName = rawName ? rawName.slice(0, 100) : '현장 고객';
      const requestedItems = aggregateOrderItems(req.body?.items);

      const createdOrder = await db.withTransaction(async (client) => {
        const productIds = requestedItems.map((item) => item.productId);
        const { rows: productRows } = await client.query(
          'SELECT id, name, price, stock, is_inquiry_only FROM products WHERE id = ANY($1::int[]) ORDER BY id ASC FOR UPDATE',
          [productIds],
        );

        const productById = new Map(productRows.map((product) => [product.id, product]));
        const preparedItems = [];
        let totalPrice = 0;

        for (const item of requestedItems) {
          const product = productById.get(item.productId);
          if (!product) {
            throw new HttpError(404, `자재(ID: ${item.productId})를 찾을 수 없습니다.`);
          }
          if (product.is_inquiry_only) {
            throw new HttpError(
              400,
              `'${product.name}'은(는) 별도 문의 품목으로 장바구니 주문이 불가합니다.`,
            );
          }
          if (product.stock < item.quantity) {
            throw new HttpError(
              400,
              `'${product.name}' 재고가 부족합니다. (남은 재고: ${product.stock}개)`,
            );
          }

          const subtotal = product.price * item.quantity;
          totalPrice += subtotal;
          preparedItems.push({
            productId: product.id,
            productName: product.name,
            unitPrice: product.price,
            quantity: item.quantity,
            subtotal,
          });
        }

        for (const item of preparedItems) {
          await client.query(
            'UPDATE products SET stock = stock - $1, updated_at = NOW() WHERE id = $2',
            [item.quantity, item.productId],
          );
        }

        const { rows: insertedOrderRows } = await client.query(
          `INSERT INTO orders (customer_name, status, total_price)
           VALUES ($1, 'PENDING', $2)
           RETURNING id, customer_name, status, total_price, created_at, updated_at`,
          [customerName, totalPrice],
        );

        const order = insertedOrderRows[0];
        const insertedItems = [];

        for (const item of preparedItems) {
          const { rows: itemRows } = await client.query(
            `INSERT INTO order_items (order_id, product_id, product_name, unit_price, quantity, subtotal)
             VALUES ($1, $2, $3, $4, $5, $6)
             RETURNING id, order_id, product_id, product_name, unit_price, quantity, subtotal`,
            [
              order.id,
              item.productId,
              item.productName,
              item.unitPrice,
              item.quantity,
              item.subtotal,
            ],
          );
          insertedItems.push(itemRows[0]);
        }

        return { ...order, items: insertedItems };
      });

      res.status(201).json(createdOrder);
    } catch (err) {
      next(err);
    }
  });

  router.patch('/:id/status', async (req, res, next) => {
    try {
      const id = parsePositiveInt(req.params.id, '주문 ID');
      const nextStatus = req.body?.status;

      if (!ORDER_STATUSES.includes(nextStatus)) {
        throw new HttpError(400, '유효하지 않은 주문 상태입니다.');
      }

      const updatedOrder = await db.withTransaction(async (client) => {
        const { rows: existingRows } = await client.query(
          'SELECT id, status FROM orders WHERE id = $1 FOR UPDATE',
          [id],
        );
        if (existingRows.length === 0) {
          throw new HttpError(404, '해당 주문을 찾을 수 없습니다.');
        }

        const currentStatus = existingRows[0].status;
        if (currentStatus === 'CANCELLED' && nextStatus !== 'CANCELLED') {
          throw new HttpError(400, '취소된 주문은 다른 상태로 변경할 수 없습니다.');
        }

        if (currentStatus !== 'CANCELLED' && nextStatus === 'CANCELLED') {
          const { rows: items } = await client.query(
            'SELECT product_id, quantity FROM order_items WHERE order_id = $1',
            [id],
          );
          for (const item of items) {
            if (item.product_id !== null) {
              await client.query(
                'UPDATE products SET stock = stock + $1, updated_at = NOW() WHERE id = $2',
                [item.quantity, item.product_id],
              );
            }
          }
        }

        await client.query(
          'UPDATE orders SET status = $1, updated_at = NOW() WHERE id = $2',
          [nextStatus, id],
        );

        return fetchOrderWithItems(client, id);
      });

      res.json(updatedOrder);
    } catch (err) {
      next(err);
    }
  });

  router.delete('/:id', async (req, res, next) => {
    try {
      const id = parsePositiveInt(req.params.id, '주문 ID');

      const deletedId = await db.withTransaction(async (client) => {
        const { rows: existingRows } = await client.query(
          'SELECT id, status FROM orders WHERE id = $1 FOR UPDATE',
          [id],
        );
        if (existingRows.length === 0) {
          throw new HttpError(404, '해당 주문을 찾을 수 없습니다.');
        }

        const { status } = existingRows[0];
        if (status === 'PENDING' || status === 'PREPARING') {
          const { rows: items } = await client.query(
            'SELECT product_id, quantity FROM order_items WHERE order_id = $1',
            [id],
          );
          for (const item of items) {
            if (item.product_id !== null) {
              await client.query(
                'UPDATE products SET stock = stock + $1, updated_at = NOW() WHERE id = $2',
                [item.quantity, item.product_id],
              );
            }
          }
        }

        await client.query('DELETE FROM orders WHERE id = $1', [id]);
        return id;
      });

      res.json({ deletedId });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
