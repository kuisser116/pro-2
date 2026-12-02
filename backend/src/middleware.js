import { ZodError } from 'zod';
import { verifyToken } from './auth.js';
import { pool } from './db.js';

export const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

export function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

export async function requireAuth(req, _res, next) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) throw httpError(401, 'No autenticado');

    let payload;
    try {
      payload = verifyToken(token);
    } catch {
      throw httpError(401, 'Sesión inválida o expirada');
    }

    const [rows] = await pool.query(
      'SELECT id, nombre, email, rol, activo FROM usuarios WHERE id = ? LIMIT 1',
      [payload.sub]
    );
    if (!rows.length) throw httpError(401, 'Usuario no encontrado');
    if (!rows[0].activo) throw httpError(403, 'Usuario desactivado');

    req.user = rows[0];
    next();
  } catch (err) {
    next(err);
  }
}

export function requireRole(...roles) {
  return (req, _res, next) => {
    if (!req.user) return next(httpError(401, 'No autenticado'));
    if (!roles.includes(req.user.rol)) {
      return next(httpError(403, 'No tienes permisos para esta acción'));
    }
    next();
  };
}

export function notFound(_req, _res, next) {
  next(httpError(404, 'Recurso no encontrado'));
}

export function errorHandler(err, _req, res, _next) {
  if (err instanceof ZodError) {
    const first = err.errors[0];
    return res.status(400).json({ error: first?.message || 'Datos inválidos' });
  }
  const status = err.status || 500;
  if (status >= 500) console.error('[error]', err);
  res.status(status).json({ error: status >= 500 ? 'Error interno del servidor' : err.message });
}
