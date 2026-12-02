import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { cacheAgeLabel, readCache, writeCache } from '../lib/cache';
import { useAuth } from '../lib/auth';
import { estadoVisual, formatDate, labelEstado } from '../lib/format';
import Badge from '../components/Badge';
import EmptyState from '../components/EmptyState';
import Icon from '../components/Icon';
import Loader from '../components/Loader';
import Modal from '../components/Modal';
import Table from '../components/Table';
import { useToast } from '../components/Toast';

const FILTERS = [
  { key: 'todos', label: 'Todos' },
  { key: 'pendiente', label: 'Pendientes' },
  { key: 'autorizado', label: 'Autorizados' },
  { key: 'entregado', label: 'Entregados' },
  { key: 'vencido', label: 'Vencidos' },
  { key: 'devuelto', label: 'Devueltos' },
  { key: 'rechazado', label: 'Rechazados' },
  { key: 'cancelado', label: 'Cancelados' }
];

function itemCount(prestamo) {
  if (!Array.isArray(prestamo?.items)) return 0;
  return prestamo.items.reduce((sum, item) => sum + (Number(item.cantidad) || 0), 0);
}

export default function Prestamos() {
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const canManage = user?.rol === 'superadmin' || user?.rol === 'almacen';

  const [prestamos, setPrestamos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [cachedInfo, setCachedInfo] = useState(null);
  const [filter, setFilter] = useState('todos');
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectMotivo, setRejectMotivo] = useState('');
  const [rejectError, setRejectError] = useState('');

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await api.get('/prestamos');
        if (!active) return;
        const list = Array.isArray(res) ? res : [];
        setPrestamos(list);
        setError('');
        setCachedInfo(null);
        writeCache('prestamos', list);
      } catch (err) {
        if (!active) return;
        const cached = readCache('prestamos');
        if (cached?.data) {
          setPrestamos(Array.isArray(cached.data) ? cached.data : []);
          setCachedInfo({ savedAt: cached.savedAt });
          setError('');
        } else {
          setError(err?.message || 'No se pudieron cargar los préstamos.');
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const enriched = useMemo(
    () =>
      prestamos
        .map((item) => ({ ...item, visual: estadoVisual(item) }))
        .sort((a, b) => {
          const da = a.creado_en || a.fecha_solicitud || '';
          const db = b.creado_en || b.fecha_solicitud || '';
          return String(db).localeCompare(String(da));
        }),
    [prestamos]
  );

  const counts = useMemo(() => {
    const result = { todos: enriched.length };
    enriched.forEach((item) => {
      result[item.visual] = (result[item.visual] || 0) + 1;
    });
    return result;
  }, [enriched]);

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    return enriched.filter((item) => {
      if (filter !== 'todos' && item.visual !== filter) return false;
      if (!term) return true;
      return (
        String(item.folio || '').toLowerCase().includes(term) ||
        String(item.solicitante || '').toLowerCase().includes(term) ||
        String(item.motivo || '').toLowerCase().includes(term)
      );
    });
  }, [enriched, filter, search]);

  async function doAction(id, action, successMessage, body) {
    setBusyId(id);
    try {
      await api.put(`/prestamos/${id}/${action}`, body);
      toast.success(successMessage);
      const res = await api.get('/prestamos');
      const list = Array.isArray(res) ? res : [];
      setPrestamos(list);
      writeCache('prestamos', list);
    } catch (err) {
      toast.error(err?.message || 'No se pudo completar la acción.');
    } finally {
      setBusyId(null);
    }
  }

  function handleReject() {
    if (!rejectTarget) return;
    if (!rejectMotivo.trim()) {
      setRejectError('Escribe el motivo del rechazo.');
      return;
    }
    const target = rejectTarget;
    setRejectTarget(null);
    setRejectMotivo('');
    setRejectError('');
    doAction(target.id, 'rechazar', 'Préstamo rechazado.', { motivo: rejectMotivo.trim() });
  }

  const columns = [
    {
      key: 'folio',
      label: 'Folio',
      render: (row) => (
        <div className="cell-main">
          <span className="cell-title mono">{row.folio || `#${row.id}`}</span>
          <span className="cell-sub">{itemCount(row)} artículo(s)</span>
        </div>
      )
    },
    {
      key: 'solicitante',
      label: 'Solicitante',
      render: (row) => (
        <div className="cell-main">
          <span>{row.solicitante || '—'}</span>
          <span className="cell-sub">{row.motivo || 'Sin motivo'}</span>
        </div>
      )
    },
    {
      key: 'fechas',
      label: 'Periodo',
      hideSm: true,
      render: (row) => (
        <div className="cell-main">
          <span>
            {formatDate(row.fecha_inicio)} → {formatDate(row.fecha_fin)}
          </span>
          {row.fecha_entrega && <span className="cell-sub">Entregado {formatDate(row.fecha_entrega)}</span>}
        </div>
      )
    },
    {
      key: 'estado',
      label: 'Estado',
      render: (row) => <Badge estado={row.visual} />
    }
  ];

  columns.push({
    key: 'acciones',
    label: 'Acciones',
    width: 210,
    render: (row) => {
      const busy = busyId === row.id;
      const pendiente = row.visual === 'pendiente';
      const autorizado = row.visual === 'autorizado';
      const entregado = row.visual === 'entregado';
      const devuelto = row.visual === 'devuelto';
      const puedeCancelar = pendiente && (canManage || row.solicitante_id === user?.id);
      return (
        <div className="row-actions" onClick={(event) => event.stopPropagation()}>
          <Link to={`/prestamos/${row.id}`} className="icon-btn" aria-label={`Ver ${row.folio}`}>
            <Icon name="chevron" size={18} />
          </Link>
          {canManage && pendiente && (
            <>
              <button
                type="button"
                className="btn btn-xs btn-primary"
                disabled={busy}
                onClick={() => doAction(row.id, 'autorizar', 'Préstamo autorizado.')}
              >
                Autorizar
              </button>
              <button
                type="button"
                className="btn btn-xs btn-danger-ghost"
                disabled={busy}
                onClick={() => {
                  setRejectTarget(row);
                  setRejectMotivo('');
                  setRejectError('');
                }}
              >
                Rechazar
              </button>
            </>
          )}
          {canManage && autorizado && (
            <button
              type="button"
              className="btn btn-xs btn-primary"
              disabled={busy}
              onClick={() => doAction(row.id, 'entregar', 'Equipo marcado como entregado.')}
            >
              Entregar
            </button>
          )}
          {canManage && (entregado || row.visual === 'vencido') && (
            <button type="button" className="btn btn-xs btn-ghost" onClick={() => navigate(`/prestamos/${row.id}`)}>
              Devolver
            </button>
          )}
          {puedeCancelar && !canManage && (
            <button
              type="button"
              className="btn btn-xs btn-danger-ghost"
              disabled={busy}
              onClick={() => doAction(row.id, 'cancelar', 'Préstamo cancelado.')}
            >
              Cancelar
            </button>
          )}
          {puedeCancelar && canManage && (
            <button
              type="button"
              className="icon-btn icon-btn-danger"
              disabled={busy}
              title="Cancelar préstamo"
              aria-label={`Cancelar ${row.folio}`}
              onClick={() => doAction(row.id, 'cancelar', 'Préstamo cancelado.')}
            >
              <Icon name="close" size={16} />
            </button>
          )}
          {devuelto && <span className="muted small">Finalizado</span>}
        </div>
      );
    }
  });

  const title = user?.rol === 'solicitante' ? 'Mis préstamos' : 'Préstamos';

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h2>{title}</h2>
          <p className="muted">
            {user?.rol === 'solicitante'
              ? 'Consulta el estado de tus solicitudes y devoluciones.'
              : 'Autoriza, entrega y registra la devolución de los equipos.'}
          </p>
        </div>
        <Link to="/prestamos/nuevo" className="btn btn-primary">
          <Icon name="plus" size={18} />
          Nuevo préstamo
        </Link>
      </div>

      {cachedInfo && (
        <div className="alert alert-cache" role="status">
          <Icon name="cloudOff" size={18} />
          <span>Mostrando datos guardados ({cacheAgeLabel(cachedInfo.savedAt)}).</span>
        </div>
      )}

      <div className="tabs" role="tablist" aria-label="Filtrar por estado">
        {FILTERS.map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={filter === item.key}
            className={`tab ${filter === item.key ? 'is-active' : ''}`}
            onClick={() => setFilter(item.key)}
          >
            {item.label}
            <span className="tab-count">{counts[item.key] || 0}</span>
          </button>
        ))}
      </div>

      <section className="card card-flush">
        <div className="card-head card-head-pad table-toolbar">
          <h3>
            {filter === 'todos' ? 'Todos los préstamos' : `Préstamos ${labelEstado(filter).toLowerCase()}`}
          </h3>
          <div className="search-field search-field-sm">
            <Icon name="search" size={17} />
            <input
              type="search"
              placeholder="Buscar folio o solicitante…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              aria-label="Buscar préstamos"
            />
          </div>
        </div>

        {loading ? (
          <Loader label="Cargando préstamos…" />
        ) : error ? (
          <div className="alert alert-error" role="alert">
            <Icon name="warning" size={18} />
            <span>{error}</span>
          </div>
        ) : (
          <Table
            caption="Lista de préstamos"
            columns={columns}
            rows={visible}
            onRowClick={(row) => navigate(`/prestamos/${row.id}`)}
            empty={
              <EmptyState
                icon="loans"
                title="Sin préstamos"
                message={
                  filter === 'todos' && !search
                    ? 'Cuando se registre un préstamo aparecerá aquí.'
                    : 'No hay préstamos que coincidan con el filtro.'
                }
                action={
                  <Link to="/prestamos/nuevo" className="btn btn-primary btn-sm">
                    <Icon name="plus" size={16} />
                    Nuevo préstamo
                  </Link>
                }
              />
            }
          />
        )}
      </section>

      <Modal
        open={Boolean(rejectTarget)}
        title="Rechazar préstamo"
        onClose={() => setRejectTarget(null)}
        size="sm"
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setRejectTarget(null)}>
              Cancelar
            </button>
            <button type="button" className="btn btn-danger" onClick={handleReject}>
              Rechazar
            </button>
          </>
        }
      >
        <p className="muted">
          Rechazarás el préstamo <strong className="mono">{rejectTarget?.folio}</strong> de{' '}
          {rejectTarget?.solicitante}.
        </p>
        <div className="field">
          <label htmlFor="reject-motivo">Motivo del rechazo *</label>
          <textarea
            id="reject-motivo"
            rows="3"
            value={rejectMotivo}
            onChange={(event) => setRejectMotivo(event.target.value)}
            placeholder="Explica por qué no se autoriza la solicitud…"
            required
          />
          {rejectError && <span className="field-error">{rejectError}</span>}
        </div>
      </Modal>
    </div>
  );
}
