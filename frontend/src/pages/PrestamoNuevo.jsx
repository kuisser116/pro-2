import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { readCache, writeCache } from '../lib/cache';
import { todayISO } from '../lib/format';
import Badge from '../components/Badge';
import EmptyState from '../components/EmptyState';
import Icon from '../components/Icon';
import Loader from '../components/Loader';
import { useToast } from '../components/Toast';

function addDays(iso, days) {
  const date = new Date(`${iso}T00:00:00`);
  date.setDate(date.getDate() + days);
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60000).toISOString().slice(0, 10);
}

export default function PrestamoNuevo() {
  const navigate = useNavigate();
  const toast = useToast();
  const today = todayISO();

  const [equipos, setEquipos] = useState([]);
  const [categorias, setCategorias] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [categoria, setCategoria] = useState('');
  const [seleccion, setSeleccion] = useState({});
  const [fechaInicio, setFechaInicio] = useState(today);
  const [fechaFin, setFechaFin] = useState(addDays(today, 7));
  const [motivo, setMotivo] = useState('');
  const [notas, setNotas] = useState('');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [eqRes, catRes] = await Promise.all([
          api.get('/equipos?disponibles=1'),
          api.get('/categorias').catch(() => [])
        ]);
        if (!active) return;
        const list = Array.isArray(eqRes) ? eqRes : [];
        setEquipos(list);
        setCategorias(Array.isArray(catRes) ? catRes : []);
        writeCache('equipos-disponibles', list);
      } catch (err) {
        if (!active) return;
        const cached = readCache('equipos-disponibles');
        if (cached?.data) {
          setEquipos(Array.isArray(cached.data) ? cached.data : []);
        } else {
          setEquipos([]);
          setError(err?.message || 'No se pudieron cargar los equipos disponibles.');
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const disponibles = useMemo(
    () =>
      equipos.filter((item) => {
        if ((Number(item.cantidad_disponible) || 0) <= 0) return false;
        if (item.activo === 0 || item.activo === false) return false;
        if (categoria && String(item.categoria_id) !== String(categoria)) return false;
        const term = search.trim().toLowerCase();
        if (!term) return true;
        return (
          String(item.nombre || '').toLowerCase().includes(term) ||
          String(item.codigo || '').toLowerCase().includes(term) ||
          String(item.marca || '').toLowerCase().includes(term)
        );
      }),
    [equipos, categoria, search]
  );

  const seleccionados = useMemo(
    () =>
      Object.entries(seleccion)
        .map(([id, cantidad]) => {
          const equipo = equipos.find((item) => String(item.id) === String(id));
          if (!equipo || cantidad <= 0) return null;
          return { ...equipo, cantidad };
        })
        .filter(Boolean),
    [seleccion, equipos]
  );

  const totalUnidades = seleccionados.reduce((sum, item) => sum + item.cantidad, 0);

  function setCantidad(equipo, cantidad) {
    const max = Number(equipo.cantidad_disponible) || 0;
    const next = Math.max(0, Math.min(max, Number(cantidad) || 0));
    setSeleccion((prev) => {
      const copy = { ...prev };
      if (next <= 0) delete copy[equipo.id];
      else copy[equipo.id] = next;
      return copy;
    });
  }

  function quitar(id) {
    setSeleccion((prev) => {
      const copy = { ...prev };
      delete copy[id];
      return copy;
    });
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError('');
    if (seleccionados.length === 0) {
      setFormError('Selecciona al menos un equipo para el préstamo.');
      return;
    }
    if (!fechaInicio || !fechaFin) {
      setFormError('Indica las fechas de inicio y fin.');
      return;
    }
    if (fechaFin < fechaInicio) {
      setFormError('La fecha de fin no puede ser anterior a la fecha de inicio.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.post('/prestamos', {
        fecha_inicio: fechaInicio,
        fecha_fin: fechaFin,
        motivo: motivo.trim() || null,
        notas: notas.trim() || null,
        items: seleccionados.map((item) => ({ equipo_id: item.id, cantidad: item.cantidad }))
      });
      toast.success('Solicitud de préstamo creada.');
      if (res?.id) navigate(`/prestamos/${res.id}`);
      else navigate('/prestamos');
    } catch (err) {
      setFormError(err?.message || 'No se pudo crear el préstamo.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="page">
      <div className="page-head">
        <div className="page-head-with-back">
          <Link to="/prestamos" className="btn btn-icon btn-ghost" aria-label="Volver a préstamos">
            <Icon name="arrowLeft" size={18} />
          </Link>
          <div>
            <h2>Nuevo préstamo</h2>
            <p className="muted">Selecciona equipos disponibles y define el periodo de uso.</p>
          </div>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="loan-layout" noValidate>
        <div className="loan-main">
          <section className="card">
            <div className="card-head">
              <div>
                <h3>1. Elige los equipos</h3>
                <p className="muted small">Solo se muestran equipos con existencias disponibles.</p>
              </div>
              <span className="chip">{disponibles.length} disponibles</span>
            </div>

            <div className="loan-filters">
              <div className="search-field">
                <Icon name="search" size={18} />
                <input
                  type="search"
                  placeholder="Buscar equipo, código o marca…"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  aria-label="Buscar equipos disponibles"
                />
              </div>
              <label className="filter-control">
                <span>Categoría</span>
                <select value={categoria} onChange={(event) => setCategoria(event.target.value)}>
                  <option value="">Todas</option>
                  {categorias.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.nombre}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {loading ? (
              <Loader label="Cargando equipos disponibles…" />
            ) : error ? (
              <div className="alert alert-error" role="alert">
                <Icon name="warning" size={18} />
                <span>{error}</span>
              </div>
            ) : disponibles.length === 0 ? (
              <EmptyState
                icon="box"
                title="No hay equipos disponibles"
                message="Ajusta la búsqueda o vuelve más tarde cuando haya existencias."
              />
            ) : (
              <ul className="equipment-picker">
                {disponibles.map((equipo) => {
                  const cantidad = seleccion[equipo.id] || 0;
                  const max = Number(equipo.cantidad_disponible) || 0;
                  return (
                    <li key={equipo.id} className={`picker-item ${cantidad > 0 ? 'is-selected' : ''}`}>
                      <div className="picker-info">
                        <span className="picker-title">{equipo.nombre}</span>
                        <span className="picker-meta">
                          <span className="mono">{equipo.codigo}</span> · {equipo.categoria}
                          {equipo.marca ? ` · ${equipo.marca}` : ''}
                        </span>
                      </div>
                      <div className="picker-side">
                        <Badge tone="green">{max} disp.</Badge>
                        {cantidad > 0 ? (
                          <div className="stepper" role="group" aria-label={`Cantidad de ${equipo.nombre}`}>
                            <button
                              type="button"
                              className="stepper-btn"
                              onClick={() => setCantidad(equipo, cantidad - 1)}
                              aria-label="Quitar una unidad"
                            >
                              −
                            </button>
                            <span className="stepper-value">{cantidad}</span>
                            <button
                              type="button"
                              className="stepper-btn"
                              onClick={() => setCantidad(equipo, cantidad + 1)}
                              disabled={cantidad >= max}
                              aria-label="Agregar una unidad"
                            >
                              +
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-sm btn-ghost"
                            onClick={() => setCantidad(equipo, 1)}
                          >
                            <Icon name="plus" size={15} />
                            Agregar
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="card">
            <div className="card-head">
              <div>
                <h3>2. Datos del préstamo</h3>
                <p className="muted small">Define cuándo usarás el equipo y para qué.</p>
              </div>
            </div>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="fecha-inicio">Fecha de inicio *</label>
                <input
                  id="fecha-inicio"
                  type="date"
                  value={fechaInicio}
                  onChange={(event) => setFechaInicio(event.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="fecha-fin">Fecha de fin *</label>
                <input
                  id="fecha-fin"
                  type="date"
                  value={fechaFin}
                  min={fechaInicio || undefined}
                  onChange={(event) => setFechaFin(event.target.value)}
                  required
                />
              </div>
              <div className="field form-full">
                <label htmlFor="motivo">Motivo</label>
                <input
                  id="motivo"
                  value={motivo}
                  onChange={(event) => setMotivo(event.target.value)}
                  placeholder="Ej. Práctica de laboratorio, evento escolar…"
                />
              </div>
              <div className="field form-full">
                <label htmlFor="notas">Notas adicionales</label>
                <textarea
                  id="notas"
                  rows="3"
                  value={notas}
                  onChange={(event) => setNotas(event.target.value)}
                  placeholder="Accesorios requeridos, indicaciones especiales…"
                />
              </div>
            </div>
          </section>
        </div>

        <aside className="loan-summary card">
          <div className="card-head">
            <h3>Resumen</h3>
            <span className="chip">{totalUnidades} unidad(es)</span>
          </div>

          {seleccionados.length === 0 ? (
            <EmptyState
              icon="loans"
              title="Sin equipos"
              message="Agrega equipos desde la lista para armar tu solicitud."
            />
          ) : (
            <ul className="summary-list">
              {seleccionados.map((item) => (
                <li key={item.id}>
                  <div className="summary-info">
                    <strong>{item.nombre}</strong>
                    <small>
                      {item.codigo} · {item.cantidad} de {item.cantidad_disponible}
                    </small>
                  </div>
                  <button
                    type="button"
                    className="icon-btn icon-btn-danger"
                    onClick={() => quitar(item.id)}
                    aria-label={`Quitar ${item.nombre}`}
                  >
                    <Icon name="close" size={16} />
                  </button>
                </li>
              ))}
            </ul>
          )}

          <dl className="summary-dates">
            <div>
              <dt>Inicio</dt>
              <dd>{fechaInicio || '—'}</dd>
            </div>
            <div>
              <dt>Fin</dt>
              <dd>{fechaFin || '—'}</dd>
            </div>
          </dl>

          {formError && (
            <div className="alert alert-error" role="alert">
              <Icon name="warning" size={18} />
              <span>{formError}</span>
            </div>
          )}

          <button type="submit" className="btn btn-primary btn-block btn-lg" disabled={submitting}>
            {submitting ? <span className="spinner" aria-hidden="true" /> : <Icon name="check" size={18} />}
            {submitting ? 'Enviando…' : 'Solicitar préstamo'}
          </button>
          <p className="muted small center summary-note">
            La disponibilidad se descuenta cuando el almacén autoriza la solicitud.
          </p>
        </aside>
      </form>
    </div>
  );
}
