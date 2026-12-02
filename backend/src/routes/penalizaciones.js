import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db.js';
import { httpError, requireAuth, requireRole, wrap } from '../middleware.js';

const router = Router();
router.use(requireAuth);

const baseSelect = `
  SELECT p.id, p.usuario_id, u.nombre AS usuario, p.prestamo_id, pr.folio AS prestamo_folio,
         p.motivo, p.monto, p.estado, p.creado_en
  FROM penalizaciones p
  JOIN usuarios u ON u.id = p.usuario_id
  LEFT JOIN prestamos pr ON pr.id = p.prestamo_id
`;

router.get(
  '/mias',
  wrap(async (req, res) => {
    const [rows] = await pool.query(`${baseSelect} WHERE p.usuario_id = ? ORDER BY p.creado_en DESC`, [
      req.user.id,
    ]);
    res.json(rows);
  })
);

router.get(
  '/',
  requireRole('almacen', 'superadmin'),
  wrap(async (_req, res) => {
    const [rows] = await pool.query(`${baseSelect} ORDER BY p.creado_en DESC`);
    res.json(rows);
  })
);

router.put(
  '/:id',
  requireRole('almacen', 'superadmin'),
  wrap(async (req, res) => {
    const id = Number(req.params.id);
    const { estado } = z
      .object({ estado: z.enum(['pendiente', 'pagada', 'cancelada']) })
      .parse(req.body);
    const [result] = await pool.query('UPDATE penalizaciones SET estado = ? WHERE id = ?', [estado, id]);
    if (!result.affectedRows) throw httpError(404, 'Penalización no encontrada');
    const [rows] = await pool.query(`${baseSelect} WHERE p.id = ?`, [id]);
    res.json(rows[0]);
  })
);

export default router;
