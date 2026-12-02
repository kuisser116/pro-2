import 'dotenv/config';
import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { migrate, pool, waitForDb } from './db.js';
import { ensureSeed } from './seed.js';
import { errorHandler, notFound } from './middleware.js';
import authRoutes from './routes/auth.js';
import buildCatalogRouter from './routes/catalogos.js';
import usuariosRoutes from './routes/usuarios.js';
import equiposRoutes from './routes/equipos.js';
import prestamosRoutes from './routes/prestamos.js';
import penalizacionesRoutes from './routes/penalizaciones.js';
import dashboardRoutes from './routes/dashboard.js';

const app = express();
const PORT = Number(process.env.PORT || 4002);

app.set('trust proxy', 1);
app.use(helmet({ crossOriginResourcePolicy: false }));
app.use(
  cors(
    process.env.CORS_ORIGIN
      ? { origin: process.env.CORS_ORIGIN.split(',').map((s) => s.trim()) }
      : {}
  )
);
app.use(express.json({ limit: '1mb' }));

app.use(
  '/api/auth/login',
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Demasiados intentos. Intenta de nuevo en unos minutos.' },
  })
);

app.get('/api/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ ok: true, service: 'pro-2-backend', db: 'up', time: new Date().toISOString() });
  } catch {
    res.status(503).json({ ok: false, service: 'pro-2-backend', db: 'down' });
  }
});

app.use('/api/auth', authRoutes);
app.use('/api/categorias', buildCatalogRouter('categorias'));
app.use('/api/marcas', buildCatalogRouter('marcas'));
app.use('/api/ubicaciones', buildCatalogRouter('ubicaciones'));
app.use('/api/estados', buildCatalogRouter('estados'));
app.use('/api/usuarios', usuariosRoutes);
app.use('/api/equipos', equiposRoutes);
app.use('/api/prestamos', prestamosRoutes);
app.use('/api/penalizaciones', penalizacionesRoutes);
app.use('/api/dashboard', dashboardRoutes);

app.use(notFound);
app.use(errorHandler);

async function start() {
  try {
    await waitForDb();
    if (String(process.env.AUTO_MIGRATE) !== 'false') await migrate();
    if (String(process.env.AUTO_SEED) !== 'false') await ensureSeed();
    app.listen(PORT, () => console.log(`[pro-2] API escuchando en el puerto ${PORT}`));
  } catch (err) {
    console.error('[pro-2] no se pudo iniciar:', err.message);
    process.exit(1);
  }
}

start();

for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, async () => {
    console.log(`[pro-2] cerrando (${signal})`);
    await pool.end().catch(() => {});
    process.exit(0);
  });
}
