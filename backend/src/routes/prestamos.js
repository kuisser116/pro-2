import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db.js';
import { httpError, requireAuth, requireRole, wrap } from '../middleware.js';

const router = Router();

const selectPrestamo = `
  SELECT p.id, p.folio, p.solicitante_id, us.nombre AS solicitante,
         p.encargado_id, ue.nombre AS encargado,
         p.estado, p.fecha_solicitud, p.fecha_inicio, p.fecha_fin,
         p.fecha_entrega, p.fecha_devolucion, p.motivo, p.notas, p.creado_en,
         (p.estado IN ('autorizado','entregado') AND p.fecha_fin < CURDATE()) AS vencido
  FROM prestamos p
  JOIN usuarios us ON us.id = p.solicitante_id
  LEFT JOIN usuarios ue ON ue.id = p.encargado_id
`;

const selectItems = `
  SELECT pi.id, pi.prestamo_id, pi.equipo_id, e.nombre AS equipo, e.codigo,
         pi.cantidad, pi.estado_entrada_id, s.nombre AS estado_entrada,
         pi.dano, pi.observaciones
  FROM prestamo_items pi
  JOIN equipos e ON e.id = pi.equipo_id
  LEFT JOIN estados_fisicos s ON s.id = pi.estado_entrada_id
`;

const createSchema = z.object({
  fecha_inicio: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha de inicio inválida'),
  fecha_fin: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha de fin inválida'),
  motivo: z.string().trim().max(255).optional().nullable(),
  notas: z.string().trim().max(500).optional().nullable(),
  items: z
    .array(
      z.object({
        equipo_id: z.coerce.number().int().positive(),
        cantidad: z.coerce.number().int().min(1, 'La cantidad mínima es 1'),
      })
    )
    .min(1, 'Agrega al menos un equipo'),
});

const devolverSchema = z.object({
  items: z
    .array(
      z.object({
        detalle_id: z.coerce.number().int().positive(),
        estado_entrada_id: z.coerce.number().int().positive().optional().nullable(),
        dano: z.union([z.boolean(), z.number()]).optional(),
        observaciones: z.string().trim().max(255).optional().nullable(),
      })
    )
    .default([]),
  penalizacion: z
    .object({
      monto: z.coerce.number().min(0),
      motivo: z.string().trim().min(3, 'Describe el motivo de la penalización'),
    })
    .optional()
    .nullable(),
});

async function getPrestamo(id) {
  const [rows] = await pool.query(`${selectPrestamo} WHERE p.id = ?`, [id]);
  if (!rows.length) return null;
  const [items] = await pool.query(`${selectItems} WHERE pi.prestamo_id = ?`, [id]);
  return { ...rows[0], items };
}

function canSee(user, prestamo) {
  if (user.rol === 'solicitante') return prestamo.solicitante_id === user.id;
  return true;
}

router.use(requireAuth);

router.get(
  '/',
  wrap(async (req, res) => {
    const where = ['1=1'];
    const params = [];
    if (req.user.rol === 'solicitante') {
      where.push('p.solicitante_id = ?');
      params.push(req.user.id);
    }
    if (req.query.estado) {
      where.push('p.estado = ?');
      params.push(req.query.estado);
    }
    if (req.query.q) {
      where.push('(p.folio LIKE ? OR us.nombre LIKE ?)');
      const like = `%${req.query.q}%`;
      params.push(like, like);
    }

    const [rows] = await pool.query(
      `${selectPrestamo} WHERE ${where.join(' AND ')} ORDER BY p.creado_en DESC, p.id DESC`,
      params
    );
    if (!rows.length) return res.json([]);

    const ids = rows.map((r) => r.id);
    const [items] = await pool.query(`${selectItems} WHERE pi.prestamo_id IN (?)`, [ids]);
    const byPrestamo = new Map();
    for (const item of items) {
      if (!byPrestamo.has(item.prestamo_id)) byPrestamo.set(item.prestamo_id, []);
      byPrestamo.get(item.prestamo_id).push(item);
    }
    res.json(rows.map((r) => ({ ...r, items: byPrestamo.get(r.id) || [] })));
  })
);

router.get(
  '/:id',
  wrap(async (req, res) => {
    const prestamo = await getPrestamo(Number(req.params.id));
    if (!prestamo) throw httpError(404, 'Préstamo no encontrado');
    if (!canSee(req.user, prestamo)) throw httpError(403, 'No tienes acceso a este préstamo');
    res.json(prestamo);
  })
);

router.post(
  '/',
  wrap(async (req, res) => {
    const data = createSchema.parse(req.body);
    if (data.fecha_fin < data.fecha_inicio) {
      throw httpError(400, 'La fecha de fin no puede ser anterior a la de inicio');
    }

    const ids = [...new Set(data.items.map((i) => i.equipo_id))];
    const [equipos] = await pool.query(
      'SELECT id, nombre, activo, cantidad_disponible FROM equipos WHERE id IN (?)',
      [ids]
    );
    const map = new Map(equipos.map((e) => [e.id, e]));
    for (const item of data.items) {
      const eq = map.get(item.equipo_id);
      if (!eq || !eq.activo) throw httpError(404, `Equipo ${item.equipo_id} no disponible`);
      if (eq.cantidad_disponible < item.cantidad) {
        throw httpError(409, `No hay suficiente disponibilidad de "${eq.nombre}"`);
      }
    }

    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const [result] = await conn.query(
        'INSERT INTO prestamos (solicitante_id, fecha_inicio, fecha_fin, motivo, notas) VALUES (?,?,?,?,?)',
        [req.user.id, data.fecha_inicio, data.fecha_fin, data.motivo || null, data.notas || null]
      );
      const id = result.insertId;
      const folio = `PR-${String(id).padStart(4, '0')}`;
      await conn.query('UPDATE prestamos SET folio = ? WHERE id = ?', [folio, id]);

      for (const item of data.items) {
        await conn.query(
          'INSERT INTO prestamo_items (prestamo_id, equipo_id, cantidad) VALUES (?,?,?)',
          [id, item.equipo_id, item.cantidad]
        );
      }
      await conn.commit();
      res.status(201).json(await getPrestamo(id));
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  })
);

router.put(
  '/:id/autorizar',
  requireRole('almacen', 'superadmin'),
  wrap(async (req, res) => {
    const id = Number(req.params.id);
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const [rows] = await conn.query('SELECT * FROM prestamos WHERE id = ? FOR UPDATE', [id]);
      if (!rows.length) throw httpError(404, 'Préstamo no encontrado');
      if (rows[0].estado !== 'pendiente') throw httpError(409, 'El préstamo ya fue procesado');

      const [items] = await conn.query(
        `SELECT pi.*, e.nombre FROM prestamo_items pi JOIN equipos e ON e.id = pi.equipo_id WHERE pi.prestamo_id = ?`,
        [id]
      );
      for (const item of items) {
        const [eqRows] = await conn.query('SELECT * FROM equipos WHERE id = ? FOR UPDATE', [item.equipo_id]);
        const eq = eqRows[0];
        if (!eq || eq.cantidad_disponible < item.cantidad) {
          throw httpError(409, `No hay disponibilidad suficiente de "${item.nombre}"`);
        }
        await conn.query('UPDATE equipos SET cantidad_disponible = cantidad_disponible - ? WHERE id = ?', [
          item.cantidad,
          item.equipo_id,
        ]);
      }
      await conn.query("UPDATE prestamos SET estado = 'autorizado', encargado_id = ? WHERE id = ?", [
        req.user.id,
        id,
      ]);
      await conn.commit();
      res.json(await getPrestamo(id));
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  })
);

router.put(
  '/:id/rechazar',
  requireRole('almacen', 'superadmin'),
  wrap(async (req, res) => {
    const id = Number(req.params.id);
    const motivo = String(req.body?.motivo || '').trim();
    const [rows] = await pool.query('SELECT * FROM prestamos WHERE id = ?', [id]);
    if (!rows.length) throw httpError(404, 'Préstamo no encontrado');
    if (rows[0].estado !== 'pendiente') throw httpError(409, 'El préstamo ya fue procesado');
    await pool.query(
      "UPDATE prestamos SET estado = 'rechazado', encargado_id = ?, notas = ? WHERE id = ?",
      [req.user.id, motivo || rows[0].notas, id]
    );
    res.json(await getPrestamo(id));
  })
);

router.put(
  '/:id/entregar',
  requireRole('almacen', 'superadmin'),
  wrap(async (req, res) => {
    const id = Number(req.params.id);
    const [rows] = await pool.query('SELECT * FROM prestamos WHERE id = ?', [id]);
    if (!rows.length) throw httpError(404, 'Préstamo no encontrado');
    if (rows[0].estado !== 'autorizado') throw httpError(409, 'Solo se puede entregar un préstamo autorizado');
    await pool.query(
      "UPDATE prestamos SET estado = 'entregado', fecha_entrega = NOW(), encargado_id = ? WHERE id = ?",
      [req.user.id, id]
    );
    res.json(await getPrestamo(id));
  })
);

router.put(
  '/:id/devolver',
  requireRole('almacen', 'superadmin'),
  wrap(async (req, res) => {
    const id = Number(req.params.id);
    const data = devolverSchema.parse(req.body || {});
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const [rows] = await conn.query('SELECT * FROM prestamos WHERE id = ? FOR UPDATE', [id]);
      if (!rows.length) throw httpError(404, 'Préstamo no encontrado');
      if (!['autorizado', 'entregado'].includes(rows[0].estado)) {
        throw httpError(409, 'El préstamo no está activo');
      }

      const [items] = await conn.query('SELECT * FROM prestamo_items WHERE prestamo_id = ?', [id]);
      const porId = new Map(items.map((i) => [i.id, i]));
      const cambios = new Map(data.items.map((i) => [i.detalle_id, i]));

      for (const item of items) {
        const cambio = cambios.get(item.id) || {};
        const dano = cambio.dano !== undefined ? (Number(cambio.dano) ? 1 : 0) : item.dano;
        const estadoEntrada = cambio.estado_entrada_id || item.estado_entrada_id || null;
        const observaciones = cambio.observaciones || item.observaciones || null;

        await conn.query(
          'UPDATE prestamo_items SET estado_entrada_id = ?, dano = ?, observaciones = ? WHERE id = ?',
          [estadoEntrada, dano, observaciones, item.id]
        );
        await conn.query(
          'UPDATE equipos SET cantidad_disponible = LEAST(cantidad_total, cantidad_disponible + ?) WHERE id = ?',
          [item.cantidad, item.equipo_id]
        );
        if (dano && estadoEntrada) {
          await conn.query('UPDATE equipos SET estado_id = ? WHERE id = ?', [estadoEntrada, item.equipo_id]);
        }
      }

      if (data.penalizacion && data.penalizacion.monto > 0) {
        await conn.query(
          'INSERT INTO penalizaciones (usuario_id, prestamo_id, motivo, monto) VALUES (?,?,?,?)',
          [rows[0].solicitante_id, id, data.penalizacion.motivo, data.penalizacion.monto]
        );
      }

      await conn.query(
        "UPDATE prestamos SET estado = 'devuelto', fecha_devolucion = NOW(), encargado_id = ? WHERE id = ?",
        [req.user.id, id]
      );
      await conn.commit();
      res.json(await getPrestamo(id));
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  })
);

router.put(
  '/:id/cancelar',
  wrap(async (req, res) => {
    const id = Number(req.params.id);
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const [rows] = await conn.query('SELECT * FROM prestamos WHERE id = ? FOR UPDATE', [id]);
      if (!rows.length) throw httpError(404, 'Préstamo no encontrado');
      const prestamo = rows[0];

      const esDueño = prestamo.solicitante_id === req.user.id;
      const esAdmin = ['almacen', 'superadmin'].includes(req.user.rol);
      if (!esAdmin && !esDueño) throw httpError(403, 'No puedes cancelar este préstamo');
      if (!['pendiente', 'autorizado'].includes(prestamo.estado)) {
        throw httpError(409, 'Este préstamo ya no se puede cancelar');
      }

      if (prestamo.estado === 'autorizado') {
        const [items] = await conn.query('SELECT * FROM prestamo_items WHERE prestamo_id = ?', [id]);
        for (const item of items) {
          await conn.query(
            'UPDATE equipos SET cantidad_disponible = LEAST(cantidad_total, cantidad_disponible + ?) WHERE id = ?',
            [item.cantidad, item.equipo_id]
          );
        }
      }
      await conn.query("UPDATE prestamos SET estado = 'cancelado' WHERE id = ?", [id]);
      await conn.commit();
      res.json(await getPrestamo(id));
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  })
);

export default router;
