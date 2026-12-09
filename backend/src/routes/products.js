import { Router } from 'express';
import { HttpError, parseNonNegativeInt, parsePositiveInt } from '../utils/httpError.js';

const PRODUCT_COLUMNS =
  'id, name, category, description, price, stock, is_inquiry_only, image_url, created_at, updated_at';

function validateProductInput(body) {
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (!name) {
    throw new HttpError(400, '자재 이름은 필수입니다.');
  }
  if (name.length > 100) {
    throw new HttpError(400, '자재 이름은 100자 이하여야 합니다.');
  }

  const rawCategory = typeof body.category === 'string' ? body.category.trim() : '';
  const category = (rawCategory || '일반 자재').slice(0, 50);
  const description = typeof body.description === 'string' ? body.description.trim() : '';
  const is_inquiry_only = Boolean(body.is_inquiry_only);
  const price = is_inquiry_only
    ? 0
    : parseNonNegativeInt(body.price, '가격');
  const stock = is_inquiry_only
    ? parseNonNegativeInt(body.stock ?? 0, '재고')
    : parseNonNegativeInt(body.stock ?? 0, '재고');
  const image_url = typeof body.image_url === 'string' ? body.image_url.trim() : '';

  return { name, category, description, price, stock, is_inquiry_only, image_url };
}

export function createProductsRouter(db) {
  const router = Router();

  router.get('/', async (_req, res, next) => {
    try {
      const { rows } = await db.query(
        `SELECT ${PRODUCT_COLUMNS} FROM products ORDER BY id ASC`,
      );
      res.json(rows);
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id', async (req, res, next) => {
    try {
      const id = parsePositiveInt(req.params.id, '자재 ID');
      const { rows } = await db.query(
        `SELECT ${PRODUCT_COLUMNS} FROM products WHERE id = $1`,
        [id],
      );
      if (rows.length === 0) {
        throw new HttpError(404, '해당 전기 자재를 찾을 수 없습니다.');
      }
      res.json(rows[0]);
    } catch (err) {
      next(err);
    }
  });

  router.post('/', async (req, res, next) => {
    try {
      const data = validateProductInput(req.body || {});
      const { rows } = await db.query(
        `INSERT INTO products (name, category, description, price, stock, is_inquiry_only, image_url)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING ${PRODUCT_COLUMNS}`,
        [
          data.name,
          data.category,
          data.description,
          data.price,
          data.stock,
          data.is_inquiry_only,
          data.image_url,
        ],
      );
      res.status(201).json(rows[0]);
    } catch (err) {
      if (err.code === '23505') {
        return next(new HttpError(409, '이미 등록된 자재 이름입니다.'));
      }
      next(err);
    }
  });

  router.put('/:id', async (req, res, next) => {
    try {
      const id = parsePositiveInt(req.params.id, '자재 ID');
      const data = validateProductInput(req.body || {});
      const { rows } = await db.query(
        `UPDATE products
         SET name = $1,
             category = $2,
             description = $3,
             price = $4,
             stock = $5,
             is_inquiry_only = $6,
             image_url = $7,
             updated_at = NOW()
         WHERE id = $8
         RETURNING ${PRODUCT_COLUMNS}`,
        [
          data.name,
          data.category,
          data.description,
          data.price,
          data.stock,
          data.is_inquiry_only,
          data.image_url,
          id,
        ],
      );
      if (rows.length === 0) {
        throw new HttpError(404, '해당 전기 자재를 찾을 수 없습니다.');
      }
      res.json(rows[0]);
    } catch (err) {
      if (err.code === '23505') {
        return next(new HttpError(409, '이미 등록된 자재 이름입니다.'));
      }
      next(err);
    }
  });

  router.patch('/:id/stock', async (req, res, next) => {
    try {
      const id = parsePositiveInt(req.params.id, '자재 ID');
      const { stock, delta } = req.body || {};

      if (stock === undefined && delta === undefined) {
        throw new HttpError(400, 'stock 또는 delta 값이 필요합니다.');
      }

      const updated = await db.withTransaction(async (client) => {
        const { rows: existingRows } = await client.query(
          'SELECT id, stock FROM products WHERE id = $1 FOR UPDATE',
          [id],
        );
        if (existingRows.length === 0) {
          throw new HttpError(404, '해당 전기 자재를 찾을 수 없습니다.');
        }

        let nextStock;
        if (stock !== undefined) {
          nextStock = parseNonNegativeInt(stock, '재고');
        } else {
          const parsedDelta = Number(delta);
          if (!Number.isInteger(parsedDelta)) {
            throw new HttpError(400, 'delta는 정수여야 합니다.');
          }
          nextStock = existingRows[0].stock + parsedDelta;
          if (nextStock < 0) {
            throw new HttpError(400, '재고는 0보다 작아질 수 없습니다.');
          }
        }

        const { rows } = await client.query(
          `UPDATE products
           SET stock = $1, updated_at = NOW()
           WHERE id = $2
           RETURNING ${PRODUCT_COLUMNS}`,
          [nextStock, id],
        );
        return rows[0];
      });

      res.json(updated);
    } catch (err) {
      next(err);
    }
  });

  router.delete('/:id', async (req, res, next) => {
    try {
      const id = parsePositiveInt(req.params.id, '자재 ID');
      const { rows } = await db.query(
        'DELETE FROM products WHERE id = $1 RETURNING id',
        [id],
      );
      if (rows.length === 0) {
        throw new HttpError(404, '해당 전기 자재를 찾을 수 없습니다.');
      }
      res.json({ deletedId: rows[0].id });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
