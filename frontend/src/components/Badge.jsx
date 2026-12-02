import { labelEstado } from '../lib/format';

const TONES = {
  pendiente: 'amber',
  autorizado: 'blue',
  entregado: 'indigo',
  devuelto: 'green',
  rechazado: 'gray',
  cancelado: 'gray',
  vencido: 'red',
  activo: 'green',
  inactivo: 'gray',
  pagada: 'green',
  cancelada: 'gray',
  info: 'blue',
  success: 'green',
  warning: 'amber',
  danger: 'red'
};

export default function Badge({ children, estado, tone, dot = false, className = '' }) {
  const key = tone || estado;
  const variant = TONES[key] || 'gray';
  return (
    <span className={`badge badge-${variant} ${className}`.trim()}>
      {dot && <span className="badge-dot" aria-hidden="true" />}
      {children ?? labelEstado(estado)}
    </span>
  );
}
