import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db.js';
import { checkPassword, hashPassword, signToken } from '../auth.js';
import { httpError, requireAuth, wrap } from '../middleware.js';

const router = Router();

const loginSchema = z.object({
  email: z.string().trim().email('Correo electrónico inválido'),
  password: z.string().min(1, 'La contraseña es obligatoria'),
});

const passwordSchema = z.object({
  actual: z.string().min(1, 'La contraseña actual es obligatoria'),
  nueva: z.string().min(8, 'La nueva contraseña debe tener al menos 8 caracteres'),
});

router.post(
  '/login',
  wrap(async (req, res) => {
    const { email, password } = loginSchema.parse(req.body);
    const [rows] = await pool.query('SELECT * FROM usuarios WHERE email = ? LIMIT 1', [
      email.toLowerCase(),
    ]);
    if (!rows.length) throw httpError(401, 'Correo o contraseña incorrectos');
    const user = rows[0];
    if (!user.activo) throw httpError(403, 'Tu cuenta está desactivada');
    const ok = await checkPassword(password, user.password_hash);
    if (!ok) throw httpError(401, 'Correo o contraseña incorrectos');

    res.json({
      token: signToken(user),
      user: { id: user.id, nombre: user.nombre, email: user.email, rol: user.rol },
    });
  })
);

router.get(
  '/me',
  requireAuth,
  wrap(async (req, res) => {
    res.json({ user: req.user });
  })
);

router.put(
  '/password',
  requireAuth,
  wrap(async (req, res) => {
    const { actual, nueva } = passwordSchema.parse(req.body);
    const [rows] = await pool.query('SELECT password_hash FROM usuarios WHERE id = ?', [req.user.id]);
    const ok = await checkPassword(actual, rows[0].password_hash);
    if (!ok) throw httpError(400, 'La contraseña actual no es correcta');
    await pool.query('UPDATE usuarios SET password_hash = ? WHERE id = ?', [
      await hashPassword(nueva),
      req.user.id,
    ]);
    res.json({ ok: true });
  })
);

export default router;
