import { pool, migrate, waitForDb } from './db.js';
import { hashPassword } from './auth.js';

const CATEGORIAS = [
  ['Cámaras', 'Cámaras fotográficas y de video'],
  ['Multímetros', 'Instrumentos de medición eléctrica'],
  ['Laptops', 'Equipo de cómputo portátil'],
  ['Herramientas', 'Herramienta manual y eléctrica'],
  ['Equipo deportivo', 'Material para actividades deportivas'],
];

const MARCAS = ['Canon', 'Fluke', 'Dell', 'Bosch', 'Wilson', 'Sony'];
const UBICACIONES = [
  ['Laboratorio de Electrónica', 'laboratorio'],
  ['Laboratorio de Cómputo', 'laboratorio'],
  ['Productora Audiovisual', 'productora'],
  ['Almacén General', 'almacen'],
  ['Cancha Deportiva', 'cancha'],
];
const ESTADOS = [
  ['Excelente', 'Sin detalles, listo para usar', 0],
  ['Bueno', 'Uso normal con marcas mínimas', 0],
  ['Regular', 'Funciona con desgaste visible', 1],
  ['Dañado', 'Requiere reparación', 1],
  ['En reparación', 'Fuera de servicio temporalmente', 1],
  ['Perdido', 'No localizado', 1],
];

const EQUIPOS = [
  ['CAM-001', 'Cámara Canon EOS R50', 'Cámara mirrorless con lente 18-45mm', 'SN-CAN-001', 'Cámaras', 'Canon', 'Productora Audiovisual', 'Excelente', 3],
  ['CAM-002', 'Cámara Sony A7 III', 'Cámara full frame para video', 'SN-SON-002', 'Cámaras', 'Sony', 'Productora Audiovisual', 'Bueno', 2],
  ['MUL-001', 'Multímetro Fluke 117', 'Multímetro digital true RMS', 'SN-FLK-117', 'Multímetros', 'Fluke', 'Laboratorio de Electrónica', 'Excelente', 5],
  ['MUL-002', 'Multímetro Fluke 87V', 'Multímetro industrial', 'SN-FLK-87V', 'Multímetros', 'Fluke', 'Laboratorio de Electrónica', 'Bueno', 2],
  ['LAP-001', 'Laptop Dell Latitude 5440', 'Core i5, 16GB RAM, 512GB SSD', 'SN-DEL-5440', 'Laptops', 'Dell', 'Laboratorio de Cómputo', 'Excelente', 6],
  ['LAP-002', 'Laptop Dell XPS 13', 'Core i7, 16GB RAM, 1TB SSD', 'SN-DEL-XPS13', 'Laptops', 'Dell', 'Laboratorio de Cómputo', 'Bueno', 2],
  ['HER-001', 'Taladro Bosch GSB 550', 'Taladro percutor 550W', 'SN-BSH-550', 'Herramientas', 'Bosch', 'Almacén General', 'Bueno', 4],
  ['HER-002', 'Juego de desarmadores', 'Set de 12 piezas aisladas', 'SN-BSH-SET12', 'Herramientas', 'Bosch', 'Almacén General', 'Regular', 8],
  ['DEP-001', 'Balón de voleibol Wilson', 'Balón oficial de competencia', 'SN-WIL-VB1', 'Equipo deportivo', 'Wilson', 'Cancha Deportiva', 'Bueno', 10],
  ['DEP-002', 'Red de voleibol', 'Red reglamentaria con postes', 'SN-WIL-RED', 'Equipo deportivo', 'Wilson', 'Cancha Deportiva', 'Regular', 2],
];

async function findId(conn, table, nombre) {
  const [rows] = await conn.query(`SELECT id FROM ${table} WHERE nombre = ? LIMIT 1`, [nombre]);
  return rows.length ? rows[0].id : null;
}

export async function ensureSeed() {
  const conn = await pool.getConnection();
  try {
    const [userRows] = await conn.query('SELECT COUNT(*) AS total FROM usuarios');
    if (userRows[0].total > 0) {
      console.log('[seed] datos ya existentes, no se siembra');
      return;
    }

    await conn.beginTransaction();

    const adminHash = await hashPassword('Admin123!');
    const almacenHash = await hashPassword('Almacen123!');
    const usuarioHash = await hashPassword('Usuario123!');

    await conn.query(
      'INSERT INTO usuarios (nombre, email, password_hash, rol) VALUES (?,?,?,?),(?,?,?,?),(?,?,?,?)',
      [
        'Administrador del Sistema', 'admin@pro2.local', adminHash, 'superadmin',
        'Encargado de Almacén', 'almacen@pro2.local', almacenHash, 'almacen',
        'Solicitante Demo', 'usuario@pro2.local', usuarioHash, 'solicitante',
      ]
    );

    for (const [nombre, descripcion] of CATEGORIAS) {
      await conn.query('INSERT INTO categorias (nombre, descripcion) VALUES (?,?)', [nombre, descripcion]);
    }
    for (const nombre of MARCAS) {
      await conn.query('INSERT INTO marcas (nombre) VALUES (?)', [nombre]);
    }
    for (const [nombre, tipo] of UBICACIONES) {
      await conn.query('INSERT INTO ubicaciones (nombre, tipo) VALUES (?,?)', [nombre, tipo]);
    }
    for (const [nombre, descripcion, requiere] of ESTADOS) {
      await conn.query(
        'INSERT INTO estados_fisicos (nombre, descripcion, requiere_revision) VALUES (?,?,?)',
        [nombre, descripcion, requiere]
      );
    }

    for (const [codigo, nombre, descripcion, serie, cat, marca, ubic, estado, total] of EQUIPOS) {
      const categoria_id = await findId(conn, 'categorias', cat);
      const marca_id = await findId(conn, 'marcas', marca);
      const ubicacion_id = await findId(conn, 'ubicaciones', ubic);
      const estado_id = await findId(conn, 'estados_fisicos', estado);
      await conn.query(
        `INSERT INTO equipos
          (codigo, nombre, descripcion, numero_serie, categoria_id, marca_id, ubicacion_id, estado_id, cantidad_total, cantidad_disponible)
         VALUES (?,?,?,?,?,?,?,?,?,?)`,
        [codigo, nombre, descripcion, serie, categoria_id, marca_id, ubicacion_id, estado_id, total, total]
      );
    }

    await conn.commit();
    console.log('[seed] datos demo creados');
    console.log('[seed] admin@pro2.local / Admin123!');
    console.log('[seed] almacen@pro2.local / Almacen123!');
    console.log('[seed] usuario@pro2.local / Usuario123!');
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

// Ejecución directa: node src/seed.js
if (process.argv[1] && process.argv[1].endsWith('seed.js')) {
  await waitForDb();
  await migrate();
  await ensureSeed();
  await pool.end();
  process.exit(0);
}
