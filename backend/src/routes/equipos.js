import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db.js';
import { httpError, requireAuth, requireRole, wrap } from '../middleware.js';

const router = Router();

const baseSelect = `
  SELECT e.id, e.codigo, e.nombre, e.descripcion, e.numero_serie,
         e.categoria_id, c.nombre AS categoria,
         e.marca_id, m.nombre AS marca,
         e.ubicacion_id, u.nombre AS ubicacion,
         e.estado_id, s.nombre AS estado,
         e.cantidad_total, e.cantidad_disponible, e.activo, e.creado_en
  FROM equipos e
  LEFT JOIN categorias c ON c.id = e.categoria_id
  LEFT JOIN marcas m ON m.id = e.marca_id
  LEFT JOIN ubicaciones u ON u.id = e.ubicacion_id
  LEFT JOIN estados_fisicos s ON s.id = e.estado_id
`;

const createSchema = z.object({
  codigo: z.string().trim().min(2, 'El código es obligatorio'),
  nombre: z.string().trim().min(2, 'El nombre es obligatorio'),
  descripcion: z.string().trim().max(255).optional().nullable(),
  numero_serie: z.string().trim().max(120).optional().nullable(),
  categoria_id: z.coerce.number().int().positive('Selecciona una categoría'),
  marca_id: z.coerce.number().int().positive().optional().nullable(),
  ubicacion_id: z.coerce.number().int().positive().optional().nullable(),
  estado_id: z.coerce.number().int().positive().optional().nullable(),
  cantidad_total: z.coerce.number().int().min(1, 'La cantidad debe ser al menos 1'),
});

const updateSchema = createSchema.partial().extend({
  activo: z.union([z.boolean(), z.number()]).optional(),
});

router.use(requireAuth);

router.get(
  '/',
  wrap(async (req, res) => {
    const where = ['1=1'];
    const params = [];

    if (req.query.q) {
      where.push('(e.nombre LIKE ? OR e.codigo LIKE ? OR e.numero_serie LIKE ?)');
      const like = `%${req.query.q}%`;
      params.push(like, like, like);
    }
    for (const field of ['categoria_id', 'ubicacion_id', 'estado_id', 'marca_id']) {
      if (req.query[field]) {
        where.push(`e.${field} = ?`);
        params.push(Number(req.query[field]));
      }
    }
    if (String(req.query.disponibles) === '1') where.push('e.cantidad_disponible > 0');
    if (String(req.query.todos) !== '1') where.push('e.activo = 1');

    const [rows] = await pool.query(
      `${baseSelect} WHERE ${where.join(' AND ')} ORDER BY e.nombre ASC`,
      params
    );
    res.json(rows);
  })
);

router.get(
  '/:id',
  wrap(async (req, res) => {
    const [rows] = await pool.query(`${baseSelect} WHERE e.id = ?`, [Number(req.params.id)]);
    if (!rows.length) throw httpError(404, 'Equipo no encontrado');
    res.json(rows[0]);
  })
);

router.post(
  '/',
  requireRole('superadmin', 'almacen'),
  wrap(async (req, res) => {
    const data = createSchema.parse(req.body);
    const [dup] = await pool.query('SELECT id FROM equipos WHERE codigo = ?', [data.codigo]);
    if (dup.length) throw httpError(409, 'Ya existe un equipo con ese código');

    const [result] = await pool.query(
      `INSERT INTO equipos
        (codigo, nombre, descripcion, numero_serie, categoria_id, marca_id, ubicacion_id, estado_id, cantidad_total, cantidad_disponible)
       VALUES (?,?,?,?,?,?,?,?,?,?)`,
      [
        data.codigo,
        data.nombre,
        data.descripcion || null,
        data.numero_serie || null,
        data.categoria_id,
        data.marca_id || null,
        data.ubicacion_id || null,
        data.estado_id || null,
        data.cantidad_total,
        data.cantidad_total,
      ]
    );
    const [rows] = await pool.query(`${baseSelect} WHERE e.id = ?`, [result.insertId]);
    res.status(201).json(rows[0]);
  })
);

router.put(
  '/:id',
  requireRole('superadmin', 'almacen'),
  wrap(async (req, res) => {
    const id = Number(req.params.id);
    const data = updateSchema.parse(req.body);
    const [current] = await pool.query('SELECT * FROM equipos WHERE id = ?', [id]);
    if (!current.length) throw httpError(404, 'Equipo no encontrado');
    const equipo = current[0];

    if (data.codigo && data.codigo !== equipo.codigo) {
      const [dup] = await pool.query('SELECT id FROM equipos WHERE codigo = ? AND id <> ?', [
        data.codigo,
        id,
      ]);
      if (dup.length) throw httpError(409, 'Ya existe un equipo con ese código');
    }

    const sets = [];
    const values = [];
    for (const field of ['codigo', 'nombre', 'descripcion', 'numero_serie', 'categoria_id', 'marca_id', 'ubicacion_id', 'estado_id']) {
      if (data[field] !== undefined) {
        sets.push(`${field} = ?`);
        values.push(data[field] === '' ? null : data[field]);
      }
    }

    if (data.cantidad_total !== undefined && data.cantidad_total !== equipo.cantidad_total) {
      const prestado = equipo.cantidad_total - equipo.cantidad_disponible;
      const disponible = data.cantidad_total - prestado;
      if (disponible < 0) {
        throw httpError(400, `Hay ${prestado} unidades prestadas; no puedes reducir por debajo de eso`);
      }
      sets.push('cantidad_total = ?', 'cantidad_disponible = ?');
      values.push(data.cantidad_total, disponible);
    }

    if (data.activo !== undefined) {
      sets.push('activo = ?');
      values.push(Number(data.activo) ? 1 : 0);
    }

    if (!sets.length) throw httpError(400, 'No hay cambios para guardar');

    values.push(id);
    await pool.query(`UPDATE equipos SET ${sets.join(', ')} WHERE id = ?`, values);
    const [rows] = await pool.query(`${baseSelect} WHERE e.id = ?`, [id]);
    res.json(rows[0]);
  })
);

router.delete(
  '/:id',
  requireRole('superadmin'),
  wrap(async (req, res) => {
    const id = Number(req.params.id);
    const [result] = await pool.query('UPDATE equipos SET activo = 0 WHERE id = ?', [id]);
    if (!result.affectedRows) throw httpError(404, 'Equipo no encontrado');
    res.json({ ok: true });
  })
);

export default router;
