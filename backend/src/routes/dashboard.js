import { Router } from 'express';
import { pool } from '../db.js';
import { requireAuth, wrap } from '../middleware.js';

const router = Router();
router.use(requireAuth);

router.get(
  '/',
  wrap(async (_req, res) => {
    const [[equipos]] = await pool.query(
      'SELECT COUNT(*) AS registrados, COALESCE(SUM(cantidad_total),0) AS total, COALESCE(SUM(cantidad_disponible),0) AS disponibles FROM equipos WHERE activo = 1'
    );
    const [[activos]] = await pool.query(
      "SELECT COUNT(*) AS total FROM prestamos WHERE estado IN ('autorizado','entregado')"
    );
    const [[pendientes]] = await pool.query(
      "SELECT COUNT(*) AS total FROM prestamos WHERE estado = 'pendiente'"
    );
    const [[vencidos]] = await pool.query(
      "SELECT COUNT(*) AS total FROM prestamos WHERE estado IN ('autorizado','entregado') AND fecha_fin < CURDATE()"
    );
    const [[penalizaciones]] = await pool.query(
      "SELECT COUNT(*) AS total FROM penalizaciones WHERE estado = 'pendiente'"
    );

    const [porCategoria] = await pool.query(`
      SELECT c.nombre AS categoria, COALESCE(SUM(e.cantidad_total),0) AS total
      FROM categorias c
      LEFT JOIN equipos e ON e.categoria_id = c.id AND e.activo = 1
      GROUP BY c.id, c.nombre
      ORDER BY total DESC, c.nombre ASC
    `);

    const [recientes] = await pool.query(`
      SELECT p.id, p.folio, p.estado, p.fecha_inicio, p.fecha_fin, p.creado_en,
             us.nombre AS solicitante,
             (p.estado IN ('autorizado','entregado') AND p.fecha_fin < CURDATE()) AS vencido
      FROM prestamos p
      JOIN usuarios us ON us.id = p.solicitante_id
      ORDER BY p.creado_en DESC, p.id DESC
      LIMIT 6
    `);

    res.json({
      equipos_total: Number(equipos.total),
      equipos_registrados: Number(equipos.registrados),
      equipos_disponibles: Number(equipos.disponibles),
      prestamos_activos: Number(activos.total),
      prestamos_pendientes: Number(pendientes.total),
      vencidos: Number(vencidos.total),
      penalizaciones_pendientes: Number(penalizaciones.total),
      por_categoria: porCategoria.map((r) => ({ categoria: r.categoria, total: Number(r.total) })),
      recientes,
    });
  })
);

export default router;
