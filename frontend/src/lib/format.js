export const ROL_LABEL = {
  superadmin: 'Superadministrador',
  almacen: 'Almacén',
  solicitante: 'Solicitante'
};

export const ESTADO_LABEL = {
  pendiente: 'Pendiente',
  autorizado: 'Autorizado',
  entregado: 'Entregado',
  devuelto: 'Devuelto',
  rechazado: 'Rechazado',
  cancelado: 'Cancelado',
  vencido: 'Vencido',
  activo: 'Activo',
  inactivo: 'Inactivo',
  pagada: 'Pagada',
  cancelada: 'Cancelada'
};

export function labelEstado(value) {
  if (!value) return '—';
  return ESTADO_LABEL[value] || value.charAt(0).toUpperCase() + value.slice(1);
}

export function money(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return '—';
  return num.toLocaleString('es-MX', { style: 'currency', currency: 'MXN' });
}

export function formatDate(value) {
  if (!value) return '—';
  const raw = String(value);
  const datePart = raw.length > 10 ? raw.slice(0, 10) : raw;
  const [y, m, d] = datePart.split('-');
  if (!y || !m || !d) return raw;
  return `${d}/${m}/${y}`;
}

export function formatDateTime(value) {
  if (!value) return '—';
  const raw = String(value).replace('T', ' ');
  const [datePart, timePart = ''] = raw.split(' ');
  const time = timePart.slice(0, 5);
  return `${formatDate(datePart)}${time ? ` ${time}` : ''}`;
}

export function todayISO() {
  const now = new Date();
  const offset = now.getTimezoneOffset();
  return new Date(now.getTime() - offset * 60000).toISOString().slice(0, 10);
}

export function isVencido(prestamo) {
  if (!prestamo || !prestamo.fecha_fin) return false;
  if (!['entregado', 'autorizado'].includes(prestamo.estado)) return false;
  return String(prestamo.fecha_fin).slice(0, 10) < todayISO();
}

export function estadoVisual(prestamo) {
  if (isVencido(prestamo)) return 'vencido';
  return prestamo?.estado || '';
}

export function initials(name) {
  if (!name) return '?';
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('');
}

export function pct(part, total) {
  const p = Number(part) || 0;
  const t = Number(total) || 0;
  if (t <= 0) return 0;
  return Math.round((p / t) * 100);
}
