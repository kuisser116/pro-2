import { Router } from 'express';
import { pool } from '../db.js';
import { httpError, requireAuth, requireRole, wrap } from '../middleware.js';

const CATALOGOS = {
  categorias: {
    table: 'categorias',
    fields: ['nombre', 'descripcion', 'activo'],
    defaults: { activo: 1 },
  },
  marcas: {
    table: 'marcas',
    fields: ['nombre', 'activo'],
    defaults: { activo: 1 },
  },
  ubicaciones: {
    table: 'ubicaciones',
    fields: ['nombre', 'tipo', 'activo'],
    defaults: { tipo: 'laboratorio', activo: 1 },
  },
  estados: {
    table: 'estados_fisicos',
    fields: ['nombre', 'descripcion', 'requiere_revision', 'activo'],
    defaults: { requiere_revision: 0, activo: 1 },
  },
};

function cleanText(value) {
  return typeof value === 'string' ? value.trim() : value;
}

function buildCatalogRouter(key) {
  const cfg = CATALOGOS[key];
  const router = Router();

  router.get(
    '/',
    requireAuth,
    wrap(async (req, res) => {
      const [rows] = await pool.query(`SELECT * FROM ${cfg.table} ORDER BY nombre ASC`);
      res.json(rows);
    })
  );

  router.post(
    '/',
    requireAuth,
    requireRole('superadmin'),
    wrap(async (req, res) => {
      const data = { ...cfg.defaults };
      for (const field of cfg.fields) {
        if (req.body[field] !== undefined) data[field] = cleanText(req.body[field]);
      }
      if (!data.nombre) throw httpError(400, 'El nombre es obligatorio');

      const cols = Object.keys(data);
      const placeholders = cols.map(() => '?').join(',');
      const values = cols.map((c) => data[c]);
      const [result] = await pool.query(
        `INSERT INTO ${cfg.table} (${cols.join(',')}) VALUES (${placeholders})`,
        values
      );
      const [rows] = await pool.query(`SELECT * FROM ${cfg.table} WHERE id = ?`, [result.insertId]);
      res.status(201).json(rows[0]);
    })
  );

  router.put(
    '/:id',
    requireAuth,
    requireRole('superadmin'),
    wrap(async (req, res) => {
      const id = Number(req.params.id);
      const [exists] = await pool.query(`SELECT id FROM ${cfg.table} WHERE id = ?`, [id]);
      if (!exists.length) throw httpError(404, 'Registro no encontrado');

      const data = {};
      for (const field of cfg.fields) {
        if (req.body[field] !== undefined) data[field] = cleanText(req.body[field]);
      }
      if (data.nombre !== undefined && !data.nombre) throw httpError(400, 'El nombre es obligatorio');
      if (!Object.keys(data).length) throw httpError(400, 'No hay cambios para guardar');

      const sets = Object.keys(data).map((c) => `${c} = ?`).join(', ');
      const values = [...Object.values(data), id];
      await pool.query(`UPDATE ${cfg.table} SET ${sets} WHERE id = ?`, values);
      const [rows] = await pool.query(`SELECT * FROM ${cfg.table} WHERE id = ?`, [id]);
      res.json(rows[0]);
    })
  );

  router.delete(
    '/:id',
    requireAuth,
    requireRole('superadmin'),
    wrap(async (req, res) => {
      const id = Number(req.params.id);
      const [result] = await pool.query(`UPDATE ${cfg.table} SET activo = 0 WHERE id = ?`, [id]);
      if (!result.affectedRows) throw httpError(404, 'Registro no encontrado');
      res.json({ ok: true });
    })
  );

  return router;
}

export default buildCatalogRouter;
