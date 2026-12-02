# Guía de entrega — pro-2 en el EC2

Esta guía deja todo listo para que el proyecto se monte en el EC2 compartido con los otros dos proyectos.

## 1. Requisitos del EC2

- Ubuntu 24.04 (o similar) con Docker y Docker Compose.
- Jenkins escuchando en el puerto **8080**.
- Puertos abiertos en el Security Group: **80, 443, 8080 y 3306** únicamente.
- DuckDNS `kuisser.duckdns.org` apuntando a la IP pública del EC2.

## 2. Infraestructura compartida (una sola vez)

```bash
cd pro-2
docker compose -f deploy/infra/docker-compose.yml up -d
```

Esto crea:

- La red `proyectos-net` (los tres proyectos se conectan a ella).
- El contenedor `proyectos-mysql` con MySQL 8 en el puerto 3306.
- Las bases `pro2_test` y `pro2_prod` y el usuario `pro2`.

> Cambiar `MYSQL_ROOT_PASSWORD` y la contraseña de `pro2` en `deploy/infra/init/01-databases.sql` antes de producción.

## 3. Credenciales en Jenkins

Crear dos credenciales de tipo **Secret file**:

| ID | Contenido |
| --- | --- |
| `pro-2-env-test` | variables de `deploy/env.test.example` |
| `pro-2-env-prod` | variables de `deploy/env.prod.example` |

Nunca subir los `.env` reales al repositorio.

## 4. Job de Jenkins

1. Nuevo item → **Pipeline** (o Multibranch Pipeline).
2. SCM: el repositorio de GitHub de `pro-2`.
3. Script path: `Jenkinsfile`.
4. Webhook de GitHub → `http://<IP-EC2>:8080/github-webhook/`.
5. El pipeline:
   - Instala dependencias y corre pruebas del backend.
   - Construye el frontend.
   - En la rama `test` despliega `docker-compose.test.yml`.
   - En la rama `prod` despliega `docker-compose.prod.yml`.

## 5. Reverse proxy + HTTPS

1. Instalar Nginx y certbot:

```bash
sudo apt install -y nginx certbot python3-certbot-nginx
```

2. Crear el sitio con el dominio de DuckDNS:

```nginx
server {
    listen 80;
    server_name kuisser.duckdns.org;
    location / { return 301 https://$host$request_uri; }
}

server {
    listen 443 ssl;
    server_name kuisser.duckdns.org;

    ssl_certificate     /etc/letsencrypt/live/kuisser.duckdns.org/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/kuisser.duckdns.org/privkey.pem;

    client_max_body_size 10m;

    # pegar aquí el contenido de deploy/nginx/pro-2.conf
}
```

3. Generar el certificado:

```bash
sudo certbot --nginx -d kuisser.duckdns.org
sudo certbot renew --dry-run
```

4. Recargar Nginx:

```bash
sudo nginx -t && sudo systemctl reload nginx
```

## 6. Verificación

```bash
curl -I https://kuisser.duckdns.org/pro-2/
curl https://kuisser.duckdns.org/pro-2-api/api/health
```

Debe responder `200` el frontend y `{"ok":true,...}` la API.

## 7. Checklist de la rúbrica

- [x] Objetivo alcanzable: control de inventario y préstamos.
- [x] Backend, frontend y base de datos.
- [x] Montado en AWS EC2 con Docker.
- [x] Contexto de seguridad: login, JWT, bcrypt, validación, roles y permisos.
- [x] Módulos por rol: SuperAdmin, Almacén y Solicitante.
- [x] SuperAdmin con CRUD de catálogos principales.
- [x] Mínimo 2 roles (hay 3).
- [x] Interfaz funcional y atractiva (UI/UX).
- [x] Dockerfile, Jenkinsfile, docker-compose.yml y .env por proyecto.
- [x] Sin puertos de contenedores expuestos (solo 80/443/8080/3306).
- [x] Reverse proxy y HTTPS con certbot.
- [x] DuckDNS apuntando al EC2.
- [x] Pipelines de test y producción con webhooks.
- [x] Credenciales como *credentials* de Jenkins.
- [x] Historial de desarrollo con flujo `main → develop → test → prod`.
- [x] **PWA instalable con modo offline** (puntos extra).
