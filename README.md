# pro-2 — Control de inventario y préstamos de equipo

Aplicación web progresiva (PWA) para controlar el préstamo de cámaras, multímetros, laptops, herramientas y equipo deportivo, con fechas de entrega, estado físico, autorizaciones y penalizaciones.

Proyecto integrador — Gestión del Proceso de Desarrollo de Software (UTEZ, sep–dic 2026).

## Roles

| Rol | Puede hacer |
| --- | --- |
| **SuperAdmin** | CRUD de catálogos (categorías, marcas, ubicaciones, estados físicos), usuarios y equipos. Todo lo del almacén. |
| **Encargado de Almacén** | Autorizar o rechazar préstamos, registrar entregas y devoluciones, daños y penalizaciones. CRUD de equipos. |
| **Solicitante** | Consultar disponibilidad en tiempo real, solicitar préstamos y ver el estado de los suyos. |

## Stack

- **Backend:** Node.js 20 + Express + MySQL 8 (JWT, bcrypt, validación con Zod).
- **Frontend:** React 18 + Vite + PWA (instalable y con modo offline).
- **Infraestructura:** Docker, Docker Compose, Jenkins (CI/CD), Nginx (reverse proxy), Let's Encrypt (certbot), DuckDNS.

## Cuentas demo

| Correo | Contraseña | Rol |
| --- | --- | --- |
| `admin@pro2.local` | `Admin123!` | SuperAdmin |
| `almacen@pro2.local` | `Almacen123!` | Encargado de Almacén |
| `usuario@pro2.local` | `Usuario123!` | Solicitante |

> Cambiar estas contraseñas antes de la entrega en producción.

## Correr en local

### Opción A — todo con Docker

```bash
docker compose up -d --build
# Frontend: http://localhost:5174
# API:      http://localhost:4002/api/health
```

### Opción B — desarrollo

```bash
# 1) MySQL
docker compose up -d mysql

# 2) Backend
cd backend
npm install
PORT=4002 DB_HOST=127.0.0.1 DB_PORT=3307 DB_NAME=pro2 DB_USER=root DB_PASS=root \
JWT_SECRET=dev-secret AUTO_MIGRATE=true AUTO_SEED=true npm run dev

# 3) Frontend
cd ../frontend
npm install
npm run dev   # http://localhost:5173/pro-2/
```

El backend crea el esquema y los datos demo automáticamente al arrancar (`AUTO_MIGRATE` y `AUTO_SEED`).

## Estructura

```
pro-2/
├── backend/                 API REST (Express + MySQL)
│   ├── src/routes/          auth, catálogos, usuarios, equipos, préstamos, penalizaciones, dashboard
│   ├── sql/schema.sql       esquema de la base de datos
│   └── test/                pruebas del pipeline
├── frontend/                PWA (React + Vite)
│   └── src/pages/           login, dashboard, equipos, préstamos, catálogos, usuarios, penalizaciones
├── deploy/
│   ├── infra/               MySQL compartido + red "proyectos-net"
│   └── nginx/pro-2.conf     reverse proxy de /pro-2 y /pro-2-api
├── docker-compose.yml       entorno local
├── docker-compose.test.yml  despliegue de pruebas
├── docker-compose.prod.yml  despliegue de producción
├── Jenkinsfile              pipeline CI/CD
└── docs/                    contrato de API y guía de entrega
```

## Rutas públicas en el EC2

| Ambiente | Frontend | API |
| --- | --- | --- |
| Producción | `https://kuisser.duckdns.org/pro-2/` | `https://kuisser.duckdns.org/pro-2-api/` |
| Pruebas | `https://kuisser.duckdns.org/pro-2-test/` | `https://kuisser.duckdns.org/pro-2-test-api/` |

## Flujo de ramas (rúbrica)

```
main  ──►  develop  ──PR──►  test  ──PR──►  prod
```

- **main:** solo la subida inicial. No se vuelve a tocar.
- **develop:** todo el desarrollo.
- **test:** se despliega automáticamente con Jenkins (webhook).
- **prod:** se despliega con Jenkins tras aprobar pruebas.

## PWA y modo offline

- Instalable desde el navegador (manifest + service worker).
- Banner visible cuando no hay conexión.
- Equipos y catálogos se guardan en caché y se muestran sin red, indicando que son datos guardados.
- La sesión se mantiene con el usuario cacheado si el backend no responde.

## Documentación

- [Contrato de API](docs/API_CONTRACT.md)
- [Guía de entrega y despliegue en EC2](docs/ENTREGA.md)
