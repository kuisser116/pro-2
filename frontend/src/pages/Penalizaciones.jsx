import { useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { formatDate, labelEstado, money } from '../lib/format';
import Badge from '../components/Badge';
import EmptyState from '../components/EmptyState';
import Icon from '../components/Icon';
import Loader from '../components/Loader';
import Table from '../components/Table';
import { useToast } from '../components/Toast';

const ESTADOS_PENALIZACION = ['pendiente', 'pagada', 'cancelada'];

const TONE = { pendiente: 'amber', pagada: 'green', cancelada: 'gray' };

export default function Penalizaciones() {
  const { user } = useAuth();
  const toast = useToast();
  const canManage = user?.rol === 'superadmin' || user?.rol === 'almacen';

  const [penalizaciones, setPenalizaciones] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('todas');
  const [busyId, setBusyId] = useState(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await api.get(canManage ? '/penalizaciones' : '/penalizaciones/mias');
        if (!active) return;
        setPenalizaciones(Array.isArray(res) ? res : []);
        setError('');
      } catch (err) {
        if (!active) return;
        setError(err?.message || 'No se pudieron cargar las penalizaciones.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [canManage]);

  const stats = useMemo(() => {
    const pendientes = penalizaciones.filter((p) => p.estado === 'pendiente');
    const totalPendiente = pendientes.reduce((sum, p) => sum + (Number(p.monto) || 0), 0);
    const total = penalizaciones.reduce((sum, p) => sum + (Number(p.monto) || 0), 0);
    return { count: penalizaciones.length, pendientes: pendientes.length, totalPendiente, total };
  }, [penalizaciones]);

  const visible = useMemo(() => {
    if (filter === 'todas') return penalizaciones;
    return penalizaciones.filter((item) => item.estado === filter);
  }, [penalizaciones, filter]);

  async function changeEstado(item, estado) {
    if (!estado || estado === item.estado) return;
    setBusyId(item.id);
    try {
      await api.put(`/penalizaciones/${item.id}`, { estado });
      setPenalizaciones((prev) =>
        prev.map((row) => (row.id === item.id ? { ...row, estado } : row))
      );
      toast.success('Estado de la penalización actualizado.');
    } catch (err) {
      toast.error(err?.message || 'No se pudo actualizar la penalización.');
    } finally {
      setBusyId(null);
    }
  }

  const columns = [
    {
      key: 'prestamo',
      label: 'Préstamo / Usuario',
      render: (row) => (
        <div className="cell-main">
          <span className="cell-title mono">{row.prestamo_folio || '—'}</span>
          <span className="cell-sub">{row.usuario || '—'}</span>
        </div>
      )
    },
    {
      key: 'motivo',
      label: 'Motivo',
      render: (row) => row.motivo || '—'
    },
    {
      key: 'monto',
      label: 'Monto',
      render: (row) => <strong className="amount">{money(row.monto)}</strong>
    },
    {
      key: 'creado_en',
      label: 'Fecha',
      hideSm: true,
      render: (row) => formatDate(row.creado_en)
    },
    {
      key: 'estado',
      label: 'Estado',
      render: (row) =>
        canManage ? (
          <select
            className="select-inline"
            value={row.estado || 'pendiente'}
            onChange={(event) => changeEstado(row, event.target.value)}
            disabled={busyId === row.id}
            aria-label={`Estado de penalización ${row.prestamo_folio || row.id}`}
          >
            {ESTADOS_PENALIZACION.map((estado) => (
              <option key={estado} value={estado}>
                {labelEstado(estado)}
              </option>
            ))}
            {!ESTADOS_PENALIZACION.includes(row.estado) && row.estado && (
              <option value={row.estado}>{labelEstado(row.estado)}</option>
            )}
          </select>
        ) : (
          <Badge tone={TONE[row.estado] || 'gray'}>{labelEstado(row.estado)}</Badge>
        )
    }
  ];

  const title = canManage ? 'Penalizaciones' : 'Mis penalizaciones';

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h2>{title}</h2>
          <p className="muted">
            {canManage
              ? 'Da seguimiento a los cargos generados por daños o retrasos.'
              : 'Consulta los cargos asociados a tus préstamos.'}
          </p>
        </div>
      </div>

      <section className="metric-grid metric-grid-3" aria-label="Resumen de penalizaciones">
        <div className="metric-card tone-amber">
          <span className="metric-icon" aria-hidden="true">
            <Icon name="clock" size={20} />
          </span>
          <span className="metric-body">
            <span className="metric-value">{stats.pendientes}</span>
            <span className="metric-label">Pendientes</span>
          </span>
        </div>
        <div className="metric-card tone-red">
          <span className="metric-icon" aria-hidden="true">
            <Icon name="shield" size={20} />
          </span>
          <span className="metric-body">
            <span className="metric-value">{money(stats.totalPendiente)}</span>
            <span className="metric-label">Monto por cobrar</span>
          </span>
        </div>
        <div className="metric-card tone-indigo">
          <span className="metric-icon" aria-hidden="true">
            <Icon name="history" size={20} />
          </span>
          <span className="metric-body">
            <span className="metric-value">{stats.count}</span>
            <span className="metric-label">Registros totales</span>
          </span>
        </div>
      </section>

      <div className="tabs" role="tablist" aria-label="Filtrar penalizaciones">
        {['todas', 'pendiente', 'pagada', 'cancelada'].map((key) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={filter === key}
            className={`tab ${filter === key ? 'is-active' : ''}`}
            onClick={() => setFilter(key)}
          >
            {key === 'todas' ? 'Todas' : labelEstado(key)}
            <span className="tab-count">
              {key === 'todas'
                ? penalizaciones.length
                : penalizaciones.filter((item) => item.estado === key).length}
            </span>
          </button>
        ))}
      </div>

      <section className="card card-flush">
        <div className="card-head card-head-pad">
          <h3>{canManage ? 'Cargos registrados' : 'Mis cargos'}</h3>
          <span className="chip">{visible.length} registros</span>
        </div>
        {loading ? (
          <Loader label="Cargando penalizaciones…" />
        ) : error ? (
          <div className="alert alert-error" role="alert">
            <Icon name="warning" size={18} />
            <span>{error}</span>
          </div>
        ) : (
          <Table
            caption="Lista de penalizaciones"
            columns={columns}
            rows={visible}
            empty={
              <EmptyState
                icon="shield"
                title="Sin penalizaciones"
                message={
                  filter === 'todas'
                    ? 'No hay cargos registrados. ¡Todo en orden!'
                    : 'No hay penalizaciones con ese estado.'
                }
              />
            }
          />
        )}
      </section>
    </div>
  );
}
