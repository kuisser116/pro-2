import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { estadoVisual, formatDate, pct, ROL_LABEL } from '../lib/format';
import Badge from '../components/Badge';
import EmptyState from '../components/EmptyState';
import Icon from '../components/Icon';
import Loader from '../components/Loader';

const METRICS = [
  { key: 'equipos_total', label: 'Equipos registrados', icon: 'box', tone: 'teal', to: '/equipos' },
  { key: 'equipos_disponibles', label: 'Disponibles', icon: 'check', tone: 'green', to: '/equipos' },
  { key: 'prestamos_activos', label: 'Préstamos activos', icon: 'loans', tone: 'indigo', to: '/prestamos' },
  { key: 'prestamos_pendientes', label: 'Por autorizar', icon: 'clock', tone: 'amber', to: '/prestamos' },
  { key: 'vencidos', label: 'Vencidos', icon: 'warning', tone: 'red', to: '/prestamos' },
  { key: 'penalizaciones_pendientes', label: 'Penalizaciones pendientes', icon: 'shield', tone: 'violet', to: '/penalizaciones' }
];

export default function Dashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    (async () => {
      setLoading(true);
      setError('');
      try {
        const res = await api.get('/dashboard', { signal: controller.signal });
        setData(res || {});
      } catch (err) {
        if (err?.name === 'AbortError') return;
        setError(err?.message || 'No se pudo cargar el dashboard.');
      } finally {
        setLoading(false);
      }
    })();
    return () => controller.abort();
  }, []);

  const metricValues = useMemo(
    () => ({
      equipos_total: data?.equipos_total ?? 0,
      equipos_disponibles: data?.equipos_disponibles ?? 0,
      prestamos_activos: data?.prestamos_activos ?? 0,
      prestamos_pendientes: data?.prestamos_pendientes ?? 0,
      vencidos: data?.vencidos ?? 0,
      penalizaciones_pendientes: data?.penalizaciones_pendientes ?? 0
    }),
    [data]
  );

  const categorias = Array.isArray(data?.por_categoria) ? data.por_categoria : [];
  const maxCategoria = categorias.reduce((max, item) => Math.max(max, Number(item.total) || 0), 0);
  const recientes = Array.isArray(data?.recientes) ? data.recientes : [];
  const disponiblesPct = data?.equipos_total
    ? pct(data.equipos_disponibles, data.equipos_total)
    : 0;

  const firstName = (user?.nombre || '').split(' ')[0] || '';

  return (
    <div className="page">
      <section className="welcome">
        <div>
          <p className="eyebrow">{ROL_LABEL[user?.rol] || 'Panel'}</p>
          <h2>Hola{firstName ? `, ${firstName}` : ''}</h2>
          <p className="muted">Este es el resumen de tu inventario y préstamos de equipo.</p>
        </div>
        <div className="welcome-actions">
          <Link to="/prestamos/nuevo" className="btn btn-primary">
            <Icon name="plus" size={18} />
            Nuevo préstamo
          </Link>
          <Link to="/equipos" className="btn btn-ghost">
            <Icon name="box" size={18} />
            Ver equipos
          </Link>
        </div>
      </section>

      {error && (
        <div className="alert alert-error" role="alert">
          <Icon name="warning" size={18} />
          <span>{error}</span>
          <button type="button" className="btn btn-sm btn-ghost" onClick={() => window.location.reload()}>
            Reintentar
          </button>
        </div>
      )}

      {loading ? (
        <Loader label="Cargando resumen…" />
      ) : (
        <>
          <section className="metric-grid" aria-label="Métricas principales">
            {METRICS.filter((m) => m.key !== 'penalizaciones_pendientes' || user?.rol !== 'solicitante').map(
              (metric) => (
                <Link key={metric.key} to={metric.to} className={`metric-card tone-${metric.tone}`}>
                  <span className="metric-icon" aria-hidden="true">
                    <Icon name={metric.icon} size={20} />
                  </span>
                  <span className="metric-body">
                    <span className="metric-value">{metricValues[metric.key]}</span>
                    <span className="metric-label">{metric.label}</span>
                  </span>
                </Link>
              )
            )}
          </section>

          <div className="dashboard-grid">
            <section className="card chart-card">
              <div className="card-head">
                <div>
                  <h3>Equipos por categoría</h3>
                  <p className="muted small">Distribución del inventario registrado.</p>
                </div>
                <span className="chip">{categorias.length} categorías</span>
              </div>
              {categorias.length === 0 ? (
                <EmptyState
                  icon="tags"
                  title="Sin categorías todavía"
                  message="Cuando registres equipos verás aquí su distribución."
                />
              ) : (
                <ul className="bar-chart">
                  {categorias.map((item) => {
                    const total = Number(item.total) || 0;
                    const width = maxCategoria > 0 ? Math.max(6, Math.round((total / maxCategoria) * 100)) : 0;
                    return (
                      <li key={item.categoria}>
                        <span className="bar-label">{item.categoria}</span>
                        <span className="bar-track">
                          <span className="bar-fill" style={{ width: `${width}%` }} />
                        </span>
                        <span className="bar-value">{total}</span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            <section className="card availability-card">
              <div className="card-head">
                <h3>Disponibilidad</h3>
                <Icon name="box" size={20} className="muted" />
              </div>
              <div className="donut" style={{ '--value': `${disponiblesPct}%` }} role="img" aria-label={`${disponiblesPct}% disponible`}>
                <span>{disponiblesPct}%</span>
              </div>
              <p className="center muted small">
                {metricValues.equipos_disponibles} de {metricValues.equipos_total} unidades disponibles
              </p>
              <div className="stat-row">
                <span>
                  <strong>{metricValues.prestamos_activos}</strong> activos
                </span>
                <span>
                  <strong>{metricValues.vencidos}</strong> vencidos
                </span>
              </div>
            </section>
          </div>

          <section className="card">
            <div className="card-head">
              <div>
                <h3>Préstamos recientes</h3>
                <p className="muted small">Últimos movimientos registrados.</p>
              </div>
              <Link to="/prestamos" className="btn btn-sm btn-ghost">
                Ver todos
                <Icon name="chevron" size={16} />
              </Link>
            </div>

            {recientes.length === 0 ? (
              <EmptyState
                icon="loans"
                title="Aún no hay préstamos"
                message="Crea el primer préstamo y aparecerá en esta lista."
                action={
                  <Link to="/prestamos/nuevo" className="btn btn-primary btn-sm">
                    <Icon name="plus" size={16} />
                    Nuevo préstamo
                  </Link>
                }
              />
            ) : (
              <ul className="recent-list">
                {recientes.slice(0, 6).map((prestamo) => {
                  const estado = estadoVisual(prestamo);
                  return (
                    <li key={prestamo.id}>
                      <button
                        type="button"
                        className="recent-row"
                        onClick={() => navigate(`/prestamos/${prestamo.id}`)}
                      >
                        <span className="recent-folio" aria-hidden="true">
                          {prestamo.folio || '—'}
                        </span>
                        <span className="recent-main">
                          <strong>{prestamo.solicitante || 'Solicitante'}</strong>
                          <small>
                            {formatDate(prestamo.fecha_inicio)} → {formatDate(prestamo.fecha_fin)}
                            {prestamo.motivo ? ` · ${prestamo.motivo}` : ''}
                          </small>
                        </span>
                        <Badge estado={estado} />
                        <Icon name="chevron" size={16} className="recent-chevron" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
