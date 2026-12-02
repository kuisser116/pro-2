# Contrato de API — pro-2 (Inventario y Préstamos)

Base: `VITE_API_BASE` (por defecto `/pro-2-api/api`). Todas las respuestas JSON.
Auth: header `Authorization: Bearer <token>` salvo `POST /auth/login`.

## Roles
- `superadmin` — CRUD de catálogos, usuarios y equipos; todo lo del almacén.
- `almacen` — equipos, autorizar/rechazar, entregar, devolver, penalizaciones.
- `solicitante` — ver equipos/disponibilidad, crear préstamos, ver los suyos.

## Auth
- `POST /auth/login` body `{email, password}` → `{token, user:{id,nombre,email,rol}}`
- `GET /auth/me` → `{user}`
- `PUT /auth/password` body `{actual, nueva}` → `{ok:true}`

## Catálogos (GET: todos autenticados · POST/PUT/DELETE: superadmin)
Forma de cada item: `{id, nombre, descripcion?, activo}`
- `GET /categorias` · `POST /categorias` · `PUT /categorias/:id` · `DELETE /categorias/:id`
- `GET /marcas` (idem)
- `GET /ubicaciones` (idem, + `tipo`)
- `GET /estados` (idem, + `requiere_revision`)

## Usuarios (superadmin)
- `GET /usuarios` → lista `{id,nombre,email,rol,activo,creado_en}`
- `POST /usuarios` `{nombre,email,password,rol}`
- `PUT /usuarios/:id` `{nombre,email,rol,activo,password?}`
- `DELETE /usuarios/:id` (baja lógica: activo=0)

## Equipos
- `GET /equipos?q=&categoria_id=&ubicacion_id=&estado_id=&disponibles=1`
  → `[{id,codigo,nombre,descripcion,numero_serie,categoria_id,categoria,marca_id,marca,ubicacion_id,ubicacion,estado_id,estado,cantidad_total,cantidad_disponible,activo}]`
- `GET /equipos/:id`
- `POST /equipos` (superadmin/almacen) `{codigo,nombre,categoria_id,marca_id,ubicacion_id,estado_id,numero_serie?,descripcion?,cantidad_total}`
- `PUT /equipos/:id` (superadmin/almacen) mismos campos + `activo`
- `DELETE /equipos/:id` (superadmin)

## Préstamos
Item:
```
{id, folio, solicitante_id, solicitante, encargado_id, encargado,
 estado, fecha_solicitud, fecha_inicio, fecha_fin, fecha_entrega,
 fecha_devolucion, motivo, notas, creado_en,
 items:[{id, equipo_id, equipo, codigo, cantidad, estado_entrada_id, estado_entrada,
         dano, observaciones}]}
```
- `GET /prestamos?estado=` → solicitante: solo los suyos; almacen/superadmin: todos.
- `GET /prestamos/:id`
- `POST /prestamos` `{fecha_inicio, fecha_fin, motivo?, notas?, items:[{equipo_id,cantidad}]}`
  → valida disponibilidad, descuenta al autorizar (no al crear).
- `PUT /prestamos/:id/autorizar` (almacen/superadmin) → descuenta stock, estado `autorizado`.
- `PUT /prestamos/:id/rechazar` `{motivo}` (almacen/superadmin)
- `PUT /prestamos/:id/entregar` (almacen/superadmin) → estado `entregado`, `fecha_entrega`.
- `PUT /prestamos/:id/devolver` (almacen/superadmin)
  `{items:[{detalle_id, estado_entrada_id, dano, observaciones}], penalizacion?:{monto,motivo}}`
  → repone stock, estado `devuelto`, crea penalización si aplica.
- `PUT /prestamos/:id/cancelar` (dueño si `pendiente`, o admin)

## Penalizaciones
- `GET /penalizaciones` (almacen/superadmin) → `{id,usuario,prestamo_folio,motivo,monto,estado,creado_en}`
- `GET /penalizaciones/mias` (todos)
- `PUT /penalizaciones/:id` `{estado}` (almacen/superadmin)

## Dashboard
- `GET /dashboard` → `{equipos_total, equipos_disponibles, prestamos_activos, prestamos_pendientes, vencidos, penalizaciones_pendientes, por_categoria:[{categoria,total}], recientes:[...]}`

## Errores
`{error:"mensaje"}` con status 400/401/403/404/409/500.

## Fechas
ISO `YYYY-MM-DD` para fechas y `YYYY-MM-DD HH:mm:ss` para timestamps (MySQL).
