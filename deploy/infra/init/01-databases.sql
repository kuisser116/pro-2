-- Bases de datos de los 3 proyectos (test y produccion)
CREATE DATABASE IF NOT EXISTS pro2_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE DATABASE IF NOT EXISTS pro2_prod CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Usuario de aplicacion para pro-2
CREATE USER IF NOT EXISTS 'pro2'@'%' IDENTIFIED BY 'pro2-cambiar-esta-clave';
GRANT ALL PRIVILEGES ON pro2_test.* TO 'pro2'@'%';
GRANT ALL PRIVILEGES ON pro2_prod.* TO 'pro2'@'%';
FLUSH PRIVILEGES;
