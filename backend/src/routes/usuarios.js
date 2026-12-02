import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db.js';
import { hashPassword } from '../auth.js';
import { httpError, requireAuth, requireRole, wrap } from '../middleware.js';

const router = Router();
const roles = ['superadmin', 'almacen', 'solicitante'];

const createSchema = z.object({
  nombre: z.string().trim().min(2, 'El nombre es obligatorio'),
  email: z.string().trim().email('Correo electrónico inválido'),
  password: z.string().min(8, 'La contraseña debe tener al menos 8 caracteres'),
  rol: z.enum(roles),
});

const updateSchema = z.object({
  nombre: z.string().trim().min(2, 'El nombre es obligatorio').optional(),
  email: z.string().trim().email('Correo electrónico inválido').optional(),
  password: z.string().min(8, 'La contraseña debe tener al menos 8 caracteres').optional(),
  rol: z.enum(roles).optional(),
  activo: z.union([z.boolean(), z.number()]).optional(),
});

router.use(requireAuth, requireRole('superadmin'));

router.get(
  '/',
  wrap(async (_req, res) => {
    const [rows] = await pool.query(
      'SELECT id, nombre, email, rol, activo, creado_en FROM usuarios ORDER BY nombre ASC'
    );
    res.json(rows);
  })
);

router.post(
  '/',
  wrap(async (req, res) => {
    const data = createSchema.parse(req.body);
    const email = data.email.toLowerCase();
    const [dup] = await pool.query('SELECT id FROM usuarios WHERE email = ?', [email]);
    if (dup.length) throw httpError(409, 'Ya existe un usuario con ese correo');

    const [result] = await pool.query(
      'INSERT INTO usuarios (nombre, email, password_hash, rol) VALUES (?,?,?,?)',
      [data.nombre, email, await hashPassword(data.password), data.rol]
    );
    const [rows] = await pool.query(
      'SELECT id, nombre, email, rol, activo, creado_en FROM usuarios WHERE id = ?',
      [result.insertId]
    );
    res.status(201).json(rows[0]);
  })
);

router.put(
  '/:id',
  wrap(async (req, res) => {
    const id = Number(req.params.id);
    const data = updateSchema.parse(req.body);
    const [rows] = await pool.query('SELECT * FROM usuarios WHERE id = ?', [id]);
    if (!rows.length) throw httpError(404, 'Usuario no encontrado');

    if (data.email) {
      const email = data.email.toLowerCase();
      const [dup] = await pool.query('SELECT id FROM usuarios WHERE email = ? AND id <> ?', [email, id]);
      if (dup.length) throw httpError(409, 'Ya existe un usuario con ese correo');
      data.email = email;
    }

    if (data.activo !== undefined && Number(data.activo) === 0) {
      if (id === req.user.id) throw httpError(400, 'No puedes desactivar tu propia cuenta');
      if (rows[0].rol === 'superadmin') {
        const [admins] = await pool.query(
          "SELECT COUNT(*) AS total FROM usuarios WHERE rol = 'superadmin' AND activo = 1 AND id <> ?",
          [id]
        );
        if (admins[0].total === 0) throw httpError(400, 'Debe existir al menos un SuperAdmin activo');
      }
    }

    const sets = [];
    const values = [];
    for (const field of ['nombre', 'email', 'rol']) {
      if (data[field] !== undefined) {
        sets.push(`${field} = ?`);
        values.push(data[field]);
      }
    }
    if (data.activo !== undefined) {
      sets.push('activo = ?');
      values.push(Number(data.activo) ? 1 : 0);
    }
    if (data.password) {
      sets.push('password_hash = ?');
      values.push(await hashPassword(data.password));
    }
    if (!sets.length) throw httpError(400, 'No hay cambios para guardar');

    values.push(id);
    await pool.query(`UPDATE usuarios SET ${sets.join(', ')} WHERE id = ?`, values);
    const [updated] = await pool.query(
      'SELECT id, nombre, email, rol, activo, creado_en FROM usuarios WHERE id = ?',
      [id]
    );
    res.json(updated[0]);
  })
);

router.delete(
  '/:id',
  wrap(async (req, res) => {
    const id = Number(req.params.id);
    if (id === req.user.id) throw httpError(400, 'No puedes eliminar tu propia cuenta');

    const [rows] = await pool.query('SELECT * FROM usuarios WHERE id = ?', [id]);
    if (!rows.length) throw httpError(404, 'Usuario no encontrado');

    if (rows[0].rol === 'superadmin') {
      const [admins] = await pool.query(
        "SELECT COUNT(*) AS total FROM usuarios WHERE rol = 'superadmin' AND activo = 1 AND id <> ?",
        [id]
      );
      if (admins[0].total === 0) throw httpError(400, 'Debe existir al menos un SuperAdmin activo');
    }

    await pool.query('UPDATE usuarios SET activo = 0 WHERE id = ?', [id]);
    res.json({ ok: true });
  })
);

export default router;
