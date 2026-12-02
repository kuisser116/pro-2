import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const dbConfig = {
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASS || 'root',
  database: process.env.DB_NAME || 'pro2',
};

export const pool = mysql.createPool({
  ...dbConfig,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  charset: 'utf8mb4',
  dateStrings: true,
});

export async function waitForDb(retries = 30, delayMs = 2000) {
  const { database: _db, ...serverConfig } = dbConfig;
  for (let i = 1; i <= retries; i++) {
    try {
      const conn = await mysql.createConnection(serverConfig);
      await conn.query('SELECT 1');
      await conn.end();
      return true;
    } catch (err) {
      if (i === retries) throw err;
      console.log(`[db] esperando MySQL... (${i}/${retries})`);
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
  return false;
}

export async function migrate() {
  const root = await mysql.createConnection({
    host: dbConfig.host,
    port: dbConfig.port,
    user: dbConfig.user,
    password: dbConfig.password,
    multipleStatements: true,
  });
  try {
    await root.query(
      `CREATE DATABASE IF NOT EXISTS \`${dbConfig.database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    );
  } catch (err) {
    // El usuario de la app puede no tener permiso de CREATE DATABASE:
    // se asume que la base ya fue creada por la infraestructura.
    if (![1044, 1045].includes(err.errno)) throw err;
    console.log('[db] sin permiso para crear la base; se usa la existente');
  }
  await root.end();


  const conn = await mysql.createConnection({ ...dbConfig, multipleStatements: true });
  const schema = fs.readFileSync(path.join(__dirname, '..', 'sql', 'schema.sql'), 'utf8');
  await conn.query(schema);
  await conn.end();
  console.log('[db] esquema verificado');
}
