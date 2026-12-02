import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { estadoVisual, formatDate, formatDateTime, labelEstado } from '../lib/format';
import Badge from '../components/Badge';
import ConfirmDialog from '../components/ConfirmDialog';
import EmptyState from '../components/EmptyState';
import Icon from '../components/Icon';
import Loader from '../components/Loader';
import Modal from '../components/Modal';
import Table from '../components/Table';
import { useToast } from '../components/Toast';

const STEPS = [
  { key: 'pendiente', label: 'Solicitado' },
  { key: 'autorizado', label: 'Autorizado' },
  { key: 'entregado', label: 'Entregado' },
  { key: 'devuelto', label: 'Devuelto' }
];

function stepIndex(estado) {
  if (estado === 'devuelto') return 3;
  if (estado === 'entregado' || estado === 'vencido') return 2;
  if (estado === 'autorizado') return 1;
  if (estado === 'pendiente') return 0;
  return -1;
}

export default function PrestamoDetalle() {
  const { id } = useParams();
  const toast = useToast();
  const { user } = useAuth();
  const canManage = user?.rol === 'superadmin' || user?.rol === 'almacen';

  const [prestamo, setPrestamo] = useState(null);
  const [estados, setEstados] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionBusy, setActionBusy] = useState('');
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectMotivo, setRejectMotivo] = useState('');
  const [rejectError, setRejectError] = useState('');
  const [cancelOpen, setCancelOpen] = useState(false);
  const [returnOpen, setReturnOpen] = useState(false);
  const [returnItems, setReturnItems] = useState({});
  const [penalty, setPenalty] = useState({ monto: '', motivo: '' });
  const [returnError, setReturnError] = useState('');
  const [submittingReturn, setSubmittingReturn] = useState(false);

  async function load(showSpinner = true) {
    if (showSpinner) setLoading(true);
    try {
      const res = await api.get(`/prestamos/${id}`);
      setPrestamo(res || null);
      setError('');
    } catch (err) {
      setError(err?.message || 'No se pudo cargar el préstamo.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    api
      .get('/estados')
      .then((res) => setEstados(Array.isArray(res) ? res.filter((e) => e.activo !== 0) : []))
      .catch(() => setEstados([]));
  }, [id]);

  const visual = useMemo(() => (prestamo ? estadoVisual(prestamo) : ''), [prestamo]);
  const owner = prestamo && user && prestamo.solicitante_id === user.id;
  const items = Array.isArray(prestamo?.items) ? prestamo.items : [];

  async function runAction(action, successMessage, body) {
    setActionBusy(action);
    try {
      await api.put(`/prestamos/${id}/${action}`, body);
      toast.success(successMessage);
      await load(false);
      return true;
    } catch (err) {
      toast.error(err?.message || 'No se pudo completar la acción.');
      return false;
    } finally {
      setActionBusy('');
    }
  }

  async function handleReject() {
    if (!rejectMotivo.trim()) {
      setRejectError('Escribe el motivo del rechazo.');
      return;
    }
    const ok = await runAction('rechazar', 'Préstamo rechazado.', { motivo: rejectMotivo.trim() });
    if (ok) {
      setRejectOpen(false);
      setRejectMotivo('');
      setRejectError('');
    }
  }

  function openReturn() {
    const next = {};
    items.forEach((item) => {
      const preferred =
        estados.find((estado) => estado.id === item.estado_entrada_id)?.id ||
        estados[0]?.id ||
        '';
      next[item.id] = {
        estado_entrada_id: preferred ? String(preferred) : '',
        dano: false,
        observaciones: ''
      };
    });
    setReturnItems(next);
    setPenalty({ monto: '', motivo: '' });
    setReturnError('');
    setReturnOpen(true);
  }

  function updateReturn(detalleId, key, value) {
    setReturnItems((prev) => ({
      ...prev,
      [detalleId]: { ...prev[detalleId], [key]: value }
    }));
  }

  async function handleReturn(event) {
    event.preventDefault();
    setReturnError('');
    const faltantes = items.some((item) => !returnItems[item.id]?.estado_entrada_id);
    if (faltantes) {
      setReturnError('Selecciona el estado físico de entrada para cada equipo.');
      return;
    }
    const monto = Number(penalty.monto);
    if (penalty.monto !== '' && (!Number.isFinite(monto) || monto < 0)) {
      setReturnError('El monto de la penalización no es válido.');
      return;
    }
    if (Number.isFinite(monto) && monto > 0 && !penalty.motivo.trim()) {
      setReturnError('Indica el motivo de la penalización.');
      return;
    }
    const body = {
      items: items.map((item) => ({
        detalle_id: item.id,
        estado_entrada_id: Number(returnItems[item.id].estado_entrada_id),
        dano: Boolean(returnItems[item.id].dano),
        observaciones: returnItems[item.id].observaciones.trim() || null
      }))
    };
    if (Number.isFinite(monto) && monto > 0) {
      body.penalizacion = { monto, motivo: penalty.motivo.trim() };
    }
    setSubmittingReturn(true);
    const ok = await runAction('devolver', 'Devolución registrada correctamente.', body);
    setSubmittingReturn(false);
    if (ok) setReturnOpen(false);
  }

  const itemColumns = [
    {
      key: 'equipo',
      label: 'Equipo',
      render: (row) => (
        <div className="cell-main">
          <span className="cell-title">{row.equipo || `Equipo #${row.equipo_id}`}</span>
          <span className="cell-sub mono">{row.codigo || '—'}</span>
        </div>
      )
    },
    {
      key: 'cantidad',
      label: 'Cantidad',
      render: (row) => <Badge tone="indigo">{row.cantidad}</Badge>
    },
    {
      key: 'estado_entrada',
      label: 'Estado de entrada',
      hideSm: true,
      render: (row) => row.estado_entrada || '—'
    },
    {
      key: 'dano',
      label: 'Daño',
      render: (row) =>
        row.dano ? <Badge tone="red">Con daño</Badge> : <Badge tone="green">Sin daño</Badge>
    },
    {
      key: 'observaciones',
      label: 'Observaciones',
      hideSm: true,
      render: (row) => row.observaciones || <span className="muted">—</span>
    }
  ];

  if (loading) {
    return (
      <div className="page">
        <Loader label="Cargando préstamo…" />
      </div>
    );
  }

  if (error || !prestamo) {
    return (
      <div className="page">
        <div className="page-head-with-back">
          <Link to="/prestamos" className="btn btn-icon btn-ghost" aria-label="Volver">
            <Icon name="arrowLeft" size={18} />
          </Link>
          <h2>Préstamo</h2>
        </div>
        <div className="alert alert-error" role="alert">
          <Icon name="warning" size={18} />
          <span>{error || 'Este préstamo no existe o no tienes acceso.'}</span>
        </div>
        <div>
          <Link to="/prestamos" className="btn btn-ghost">
            Volver a préstamos
          </Link>
        </div>
      </div>
    );
  }

  const canCancel = (visual === 'pendiente' && (owner || canManage)) || (canManage && visual === 'autorizado');
  const idx = stepIndex(visual);
  const terminal = ['rechazado', 'cancelado'].includes(visual);

  return (
    <div className="page">
      <div className="page-head">
        <div className="page-head-with-back">
          <Link to="/prestamos" className="btn btn-icon btn-ghost" aria-label="Volver a préstamos">
            <Icon name="arrowLeft" size={18} />
          </Link>
          <div>
            <div className="title-row">
              <h2>
                Préstamo <span className="mono">{prestamo.folio || `#${prestamo.id}`}</span>
              </h2>
              <Badge estado={visual} dot />
            </div>
            <p className="muted">
              Solicitado por {prestamo.solicitante || '—'} · {formatDateTime(prestamo.fecha_solicitud)}
            </p>
          </div>
        </div>

        <div className="page-actions">
          {canManage && visual === 'pendiente' && (
            <>
              <button
                type="button"
                className="btn btn-primary"
                disabled={Boolean(actionBusy)}
                onClick={() => runAction('autorizar', 'Préstamo autorizado.')}
              >
                <Icon name="check" size={17} />
                {actionBusy === 'autorizar' ? 'Autorizando…' : 'Autorizar'}
              </button>
              <button type="button" className="btn btn-danger-ghost" onClick={() => setRejectOpen(true)}>
                <Icon name="close" size={17} />
                Rechazar
              </button>
            </>
          )}
          {canManage && visual === 'autorizado' && (
            <button
              type="button"
              className="btn btn-primary"
              disabled={Boolean(actionBusy)}
              onClick={() => runAction('entregar', 'Equipo entregado.')}
            >
              <Icon name="loans" size={17} />
              {actionBusy === 'entregar' ? 'Registrando…' : 'Marcar entregado'}
            </button>
          )}
          {canManage && (visual === 'entregado' || visual === 'vencido') && (
            <button type="button" className="btn btn-primary" onClick={openReturn}>
              <Icon name="refresh" size={17} />
              Registrar devolución
            </button>
          )}
          {canCancel && (
            <button
              type="button"
              className="btn btn-ghost"
              disabled={Boolean(actionBusy)}
              onClick={() => setCancelOpen(true)}
            >
              Cancelar préstamo
            </button>
          )}
        </div>
      </div>

      {!terminal && (
        <section className="card timeline-card">
          <ol className="timeline">
            {STEPS.map((step, index) => {
              const done = idx >= index;
              const active = idx === index;
              return (
                <li key={step.key} className={`timeline-step ${done ? 'is-done' : ''} ${active ? 'is-active' : ''}`}>
                  <span className="timeline-dot" aria-hidden="true">
                    {done ? <Icon name="check" size={13} strokeWidth={3} /> : index + 1}
                  </span>
                  <span className="timeline-label">{step.label}</span>
                  {step.key === 'entregado' && prestamo.fecha_entrega && (
                    <span className="timeline-date">{formatDate(prestamo.fecha_entrega)}</span>
                  )}
                  {step.key === 'devuelto' && prestamo.fecha_devolucion && (
                    <span className="timeline-date">{formatDate(prestamo.fecha_devolucion)}</span>
                  )}
                </li>
              );
            })}
          </ol>
        </section>
      )}

      {visual === 'vencido' && (
        <div className="alert alert-warning" role="status">
          <Icon name="warning" size={18} />
          <span>
            Este préstamo está vencido desde el {formatDate(prestamo.fecha_fin)}. Registra la devolución
            cuanto antes.
          </span>
        </div>
      )}

      <div className="detail-grid">
        <section className="card">
          <div className="card-head">
            <h3>Información</h3>
          </div>
          <dl className="info-grid">
            <div>
              <dt>Solicitante</dt>
              <dd>{prestamo.solicitante || '—'}</dd>
            </div>
            <div>
              <dt>Encargado</dt>
              <dd>{prestamo.encargado || 'Sin asignar'}</dd>
            </div>
            <div>
              <dt>Fecha de inicio</dt>
              <dd>{formatDate(prestamo.fecha_inicio)}</dd>
            </div>
            <div>
              <dt>Fecha de fin</dt>
              <dd>{formatDate(prestamo.fecha_fin)}</dd>
            </div>
            <div>
              <dt>Entrega</dt>
              <dd>{formatDateTime(prestamo.fecha_entrega)}</dd>
            </div>
            <div>
              <dt>Devolución</dt>
              <dd>{formatDateTime(prestamo.fecha_devolucion)}</dd>
            </div>
            <div className="info-full">
              <dt>Motivo</dt>
              <dd>{prestamo.motivo || 'Sin motivo registrado'}</dd>
            </div>
            <div className="info-full">
              <dt>Notas</dt>
              <dd>{prestamo.notas || 'Sin notas'}</dd>
            </div>
          </dl>
        </section>

        <section className="card detail-side">
          <div className="card-head">
            <h3>Estado</h3>
            <Badge estado={visual} />
          </div>
          <p className="muted small">
            {labelEstado(visual)} · {items.length} equipo(s), {items.reduce((s, i) => s + (Number(i.cantidad) || 0), 0)}{' '}
            unidad(es)
          </p>
          <div className="detail-flag">
            <Icon name={canManage ? 'shield' : 'user'} size={18} />
            <span>{canManage ? 'Vista de almacén' : 'Vista de solicitante'}</span>
          </div>
        </section>
      </div>

      <section className="card card-flush">
        <div className="card-head card-head-pad">
          <h3>Equipos del préstamo</h3>
          <span className="chip">{items.length} artículos</span>
        </div>
        <Table
          caption="Equipos del préstamo"
          columns={itemColumns}
          rows={items}
          empty={<EmptyState icon="box" title="Sin artículos" message="Este préstamo no tiene equipos registrados." />}
        />
      </section>

      <Modal
        open={rejectOpen}
        title="Rechazar préstamo"
        onClose={() => setRejectOpen(false)}
        size="sm"
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setRejectOpen(false)}>
              Cancelar
            </button>
            <button type="button" className="btn btn-danger" onClick={handleReject} disabled={actionBusy === 'rechazar'}>
              {actionBusy === 'rechazar' ? 'Rechazando…' : 'Rechazar'}
            </button>
          </>
        }
      >
        <div className="field">
          <label htmlFor="reject-motivo-detalle">Motivo del rechazo *</label>
          <textarea
            id="reject-motivo-detalle"
            rows="3"
            value={rejectMotivo}
            onChange={(event) => setRejectMotivo(event.target.value)}
            placeholder="Explica al solicitante por qué no se autoriza…"
            required
          />
          {rejectError && <span className="field-error">{rejectError}</span>}
        </div>
      </Modal>

      <Modal
        open={returnOpen}
        title="Registrar devolución"
        onClose={() => (submittingReturn ? null : setReturnOpen(false))}
        size="lg"
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setReturnOpen(false)} disabled={submittingReturn}>
              Cancelar
            </button>
            <button type="submit" form="devolucion-form" className="btn btn-primary" disabled={submittingReturn}>
              {submittingReturn ? 'Guardando…' : 'Confirmar devolución'}
            </button>
          </>
        }
      >
        <form id="devolucion-form" onSubmit={handleReturn} className="return-form" noValidate>
          <p className="muted">
            Registra cómo regresa cada equipo. La devolución repone el stock automáticamente.
          </p>

          {items.map((item) => (
            <fieldset key={item.id} className="return-item">
              <legend>
                {item.equipo} <span className="mono muted">({item.codigo})</span> · {item.cantidad} unidad(es)
              </legend>
              <div className="form-grid">
                <div className="field">
                  <label htmlFor={`estado-${item.id}`}>Estado físico de entrada *</label>
                  <select
                    id={`estado-${item.id}`}
                    value={returnItems[item.id]?.estado_entrada_id || ''}
                    onChange={(event) => updateReturn(item.id, 'estado_entrada_id', event.target.value)}
                    required
                  >
                    <option value="">Selecciona…</option>
                    {estados.map((estado) => (
                      <option key={estado.id} value={estado.id}>
                        {estado.nombre}
                      </option>
                    ))}
                  </select>
                </div>
                <label className="switch-control return-switch">
                  <input
                    type="checkbox"
                    checked={Boolean(returnItems[item.id]?.dano)}
                    onChange={(event) => updateReturn(item.id, 'dano', event.target.checked)}
                  />
                  <span className="switch" aria-hidden="true" />
                  <span>Presenta daño</span>
                </label>
                <div className="field form-full">
                  <label htmlFor={`obs-${item.id}`}>Observaciones</label>
                  <input
                    id={`obs-${item.id}`}
                    value={returnItems[item.id]?.observaciones || ''}
                    onChange={(event) => updateReturn(item.id, 'observaciones', event.target.value)}
                    placeholder="Detalles del estado en que regresa…"
                  />
                </div>
              </div>
            </fieldset>
          ))}

          <fieldset className="return-item">
            <legend>Penalización (opcional)</legend>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="penalty-monto">Monto</label>
                <input
                  id="penalty-monto"
                  type="number"
                  min="0"
                  step="0.01"
                  value={penalty.monto}
                  onChange={(event) => setPenalty((prev) => ({ ...prev, monto: event.target.value }))}
                  placeholder="0.00"
                />
              </div>
              <div className="field">
                <label htmlFor="penalty-motivo">Motivo</label>
                <input
                  id="penalty-motivo"
                  value={penalty.motivo}
                  onChange={(event) => setPenalty((prev) => ({ ...prev, motivo: event.target.value }))}
                  placeholder="Daño, retraso…"
                />
              </div>
            </div>
          </fieldset>

          {returnError && (
            <div className="alert alert-error" role="alert">
              <Icon name="warning" size={18} />
              <span>{returnError}</span>
            </div>
          )}
        </form>
      </Modal>

      <ConfirmDialog
        open={cancelOpen}
        title="Cancelar préstamo"
        message="¿Seguro que deseas cancelar este préstamo? La acción no se puede deshacer."
        confirmLabel="Sí, cancelar"
        cancelLabel="Volver"
        danger
        busy={actionBusy === 'cancelar'}
        onCancel={() => setCancelOpen(false)}
        onConfirm={async () => {
          const ok = await runAction('cancelar', 'Préstamo cancelado.');
          if (ok) setCancelOpen(false);
        }}
      />
    </div>
  );
}
