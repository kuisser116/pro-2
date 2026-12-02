import { useEffect, useMemo, useState } from 'react';
import { api, buildQuery } from '../lib/api';
import { cacheAgeLabel, readCache, writeCache } from '../lib/cache';
import { useAuth } from '../lib/auth';
import { labelEstado } from '../lib/format';
import Badge from '../components/Badge';
import ConfirmDialog from '../components/ConfirmDialog';
import EmptyState from '../components/EmptyState';
import Icon from '../components/Icon';
import Loader from '../components/Loader';
import Modal from '../components/Modal';
import Table from '../components/Table';
import { useToast } from '../components/Toast';

const EMPTY_FORM = {
  codigo: '',
  nombre: '',
  categoria_id: '',
  marca_id: '',
  ubicacion_id: '',
  estado_id: '',
  numero_serie: '',
  descripcion: '',
  cantidad_total: 1,
  activo: true
};

const EMPTY_CATALOGS = { categorias: [], marcas: [], ubicaciones: [], estados: [] };

export default function Equipos() {
  const { user } = useAuth();
  const toast = useToast();
  const canManage = user?.rol === 'superadmin' || user?.rol === 'almacen';
  const canDelete = user?.rol === 'superadmin';

  const [equipos, setEquipos] = useState([]);
  const [catalogos, setCatalogos] = useState(EMPTY_CATALOGS);
  const [filters, setFilters] = useState({
    q: '',
    categoria_id: '',
    ubicacion_id: '',
    estado_id: '',
    disponibles: false
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [cachedInfo, setCachedInfo] = useState(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);


  const query = useMemo(
    () =>
      buildQuery({
        q: filters.q.trim(),
        categoria_id: filters.categoria_id,
        ubicacion_id: filters.ubicacion_id,
        estado_id: filters.estado_id,
        disponibles: filters.disponibles ? 1 : ''
      }),
    [filters]
  );

  useEffect(() => {
    let active = true;
    setLoading(true);
    (async () => {
      const cacheKey = `equipos${query}`;
      try {
        const [cats, marcas, ubicaciones, estados] = await Promise.all([
          api.get('/categorias'),
          api.get('/marcas'),
          api.get('/ubicaciones'),
          api.get('/estados')
        ]);
        if (!active) return;
        const next = {
          categorias: Array.isArray(cats) ? cats : [],
          marcas: Array.isArray(marcas) ? marcas : [],
          ubicaciones: Array.isArray(ubicaciones) ? ubicaciones : [],
          estados: Array.isArray(estados) ? estados : []
        };
        setCatalogos(next);
        writeCache('catalogos', next);
      } catch {
        const cached = readCache('catalogos');
        if (active && cached?.data) setCatalogos({ ...EMPTY_CATALOGS, ...cached.data });
      }

      try {
        const res = await api.get(`/equipos${query}`);
        if (!active) return;
        const list = Array.isArray(res) ? res : [];
        setEquipos(list);
        setCachedInfo(null);
        setError('');
        writeCache(cacheKey, list);
        writeCache('equipos', list);
      } catch (err) {
        if (!active) return;
        const cached = readCache(cacheKey) || readCache('equipos');
        if (cached?.data) {
          setEquipos(Array.isArray(cached.data) ? cached.data : []);
          setCachedInfo({ savedAt: cached.savedAt });
          setError('');
        } else {
          setEquipos([]);
          setCachedInfo(null);
          setError(err?.message || 'No se pudo cargar el inventario.');
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [query]);

  function updateFilter(key, value) {
    setFilters((prev) => ({ ...prev, [key]: value }));
  }

  function resetFilters() {
    setFilters({ q: '', categoria_id: '', ubicacion_id: '', estado_id: '', disponibles: false });
  }

  function openCreate() {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormError('');
    setModalOpen(true);
  }

  function openEdit(equipo) {
    setEditing(equipo);
    setForm({
      codigo: equipo.codigo || '',
      nombre: equipo.nombre || '',
      categoria_id: equipo.categoria_id ? String(equipo.categoria_id) : '',
      marca_id: equipo.marca_id ? String(equipo.marca_id) : '',
      ubicacion_id: equipo.ubicacion_id ? String(equipo.ubicacion_id) : '',
      estado_id: equipo.estado_id ? String(equipo.estado_id) : '',
      numero_serie: equipo.numero_serie || '',
      descripcion: equipo.descripcion || '',
      cantidad_total: equipo.cantidad_total ?? 1,
      activo: equipo.activo !== 0 && equipo.activo !== false
    });
    setFormError('');
    setModalOpen(true);
  }

  function validate() {
    if (!form.codigo.trim()) return 'El código es obligatorio.';
    if (!form.nombre.trim()) return 'El nombre es obligatorio.';
    if (!form.categoria_id) return 'Selecciona una categoría.';
    if (!form.marca_id) return 'Selecciona una marca.';
    if (!form.ubicacion_id) return 'Selecciona una ubicación.';
    if (!form.estado_id) return 'Selecciona un estado físico.';
    const total = Number(form.cantidad_total);
    if (!Number.isInteger(total) || total < 1) return 'La cantidad total debe ser un entero mayor o igual a 1.';
    return '';
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const validation = validate();
    if (validation) {
      setFormError(validation);
      return;
    }
    setSaving(true);
    setFormError('');
    const payload = {
      codigo: form.codigo.trim(),
      nombre: form.nombre.trim(),
      categoria_id: Number(form.categoria_id),
      marca_id: Number(form.marca_id),
      ubicacion_id: Number(form.ubicacion_id),
      estado_id: Number(form.estado_id),
      numero_serie: form.numero_serie.trim() || null,
      descripcion: form.descripcion.trim() || null,
      cantidad_total: Number(form.cantidad_total)
    };
    try {
      if (editing) {
        await api.put(`/equipos/${editing.id}`, { ...payload, activo: form.activo });
        toast.success('Equipo actualizado correctamente.');
      } else {
        await api.post('/equipos', payload);
        toast.success('Equipo registrado correctamente.');
      }
      setModalOpen(false);
      refresh();
    } catch (err) {
      setFormError(err?.message || 'No se pudo guardar el equipo.');
    } finally {
      setSaving(false);
    }
  }

  function refresh() {
    setLoading(true);
    api
      .get(`/equipos${query}`)
      .then((res) => {
        const list = Array.isArray(res) ? res : [];
        setEquipos(list);
        setCachedInfo(null);
        writeCache(`equipos${query}`, list);
        writeCache('equipos', list);
      })
      .catch((err) => {
        const cached = readCache(`equipos${query}`) || readCache('equipos');
        if (cached?.data) {
          setEquipos(Array.isArray(cached.data) ? cached.data : []);
          setCachedInfo({ savedAt: cached.savedAt });
        } else {
          toast.error(err?.message || 'No se pudo actualizar la lista.');
        }
      })
      .finally(() => setLoading(false));
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.del(`/equipos/${deleteTarget.id}`);
      toast.success('Equipo eliminado.');
      setDeleteTarget(null);
      refresh();
    } catch (err) {
      toast.error(err?.message || 'No se pudo eliminar el equipo.');
    } finally {
      setDeleting(false);
    }
  }

  const activeFilters =
    Boolean(filters.q.trim()) ||
    Boolean(filters.categoria_id) ||
    Boolean(filters.ubicacion_id) ||
    Boolean(filters.estado_id) ||
    filters.disponibles;

  const columns = [
    {
      key: 'nombre',
      label: 'Equipo',
      render: (row) => (
        <div className="cell-main">
          <span className="cell-title">{row.nombre}</span>
          <span className="cell-sub">
            {row.codigo}
            {row.numero_serie ? ` · S/N ${row.numero_serie}` : ''}
          </span>
        </div>
      )
    },
    {
      key: 'categoria',
      label: 'Categoría / Marca',
      hideSm: true,
      render: (row) => (
        <div className="cell-main">
          <span>{row.categoria || '—'}</span>
          <span className="cell-sub">{row.marca || 'Sin marca'}</span>
        </div>
      )
    },
    {
      key: 'ubicacion',
      label: 'Ubicación',
      hideSm: true,
      render: (row) => row.ubicacion || '—'
    },
    {
      key: 'estado',
      label: 'Estado',
      render: (row) => <Badge tone="info">{row.estado || labelEstado(row.estado)}</Badge>
    },
    {
      key: 'disponible',
      label: 'Disponible',
      render: (row) => {
        const disponible = Number(row.cantidad_disponible) || 0;
        const total = Number(row.cantidad_total) || 0;
        const tone = disponible === 0 ? 'red' : disponible < total ? 'amber' : 'green';
        return (
          <span className="stock">
            <Badge tone={tone}>{disponible}</Badge>
            <span className="muted small">de {total}</span>
          </span>
        );
      }
    },
    {
      key: 'activo',
      label: 'Registro',
      hideSm: true,
      render: (row) =>
        row.activo === 0 || row.activo === false ? (
          <Badge tone="gray">Inactivo</Badge>
        ) : (
          <Badge tone="green">Activo</Badge>
        )
    }
  ];

  if (canManage) {
    columns.push({
      key: 'acciones',
      label: '',
      width: 110,
      render: (row) => (
        <div className="row-actions" onClick={(event) => event.stopPropagation()}>
          <button type="button" className="icon-btn" onClick={() => openEdit(row)} aria-label={`Editar ${row.nombre}`}>
            <Icon name="edit" size={17} />
          </button>
          {canDelete && (
            <button
              type="button"
              className="icon-btn icon-btn-danger"
              onClick={() => setDeleteTarget(row)}
              aria-label={`Eliminar ${row.nombre}`}
            >
              <Icon name="trash" size={17} />
            </button>
          )}
        </div>
      )
    });
  }

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h2>Equipos</h2>
          <p className="muted">Consulta la disponibilidad y administra el inventario.</p>
        </div>
        {canManage && (
          <button type="button" className="btn btn-primary" onClick={openCreate}>
            <Icon name="plus" size={18} />
            Nuevo equipo
          </button>
        )}
      </div>

      <section className="card filters">
        <div className="search-field">
          <Icon name="search" size={18} />
          <input
            type="search"
            placeholder="Buscar por nombre, código o serie…"
            value={filters.q}
            onChange={(event) => updateFilter('q', event.target.value)}
            aria-label="Buscar equipos"
          />
        </div>
        <div className="filter-grid">
          <label className="filter-control">
            <span>Categoría</span>
            <select value={filters.categoria_id} onChange={(event) => updateFilter('categoria_id', event.target.value)}>
              <option value="">Todas</option>
              {catalogos.categorias.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.nombre}
                </option>
              ))}
            </select>
          </label>
          <label className="filter-control">
            <span>Ubicación</span>
            <select value={filters.ubicacion_id} onChange={(event) => updateFilter('ubicacion_id', event.target.value)}>
              <option value="">Todas</option>
              {catalogos.ubicaciones.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.nombre}
                </option>
              ))}
            </select>
          </label>
          <label className="filter-control">
            <span>Estado físico</span>
            <select value={filters.estado_id} onChange={(event) => updateFilter('estado_id', event.target.value)}>
              <option value="">Todos</option>
              {catalogos.estados.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.nombre}
                </option>
              ))}
            </select>
          </label>
          <label className="switch-control">
            <input
              type="checkbox"
              checked={filters.disponibles}
              onChange={(event) => updateFilter('disponibles', event.target.checked)}
            />
            <span className="switch" aria-hidden="true" />
            <span>Solo disponibles</span>
          </label>
          {activeFilters && (
            <button type="button" className="btn btn-sm btn-ghost filter-reset" onClick={resetFilters}>
              <Icon name="close" size={15} />
              Limpiar
            </button>
          )}
        </div>
      </section>

      {cachedInfo && (
        <div className="alert alert-cache" role="status">
          <Icon name="cloudOff" size={18} />
          <span>
            Mostrando datos guardados ({cacheAgeLabel(cachedInfo.savedAt)}). Los datos pueden no estar
            actualizados.
          </span>
        </div>
      )}

      <section className="card card-flush">
        <div className="card-head card-head-pad">
          <h3>Inventario</h3>
          <span className="chip">{equipos.length} equipos</span>
        </div>
        {loading ? (
          <Loader label="Cargando equipos…" />
        ) : error ? (
          <div className="alert alert-error" role="alert">
            <Icon name="warning" size={18} />
            <span>{error}</span>
          </div>
        ) : (
          <Table
            caption="Lista de equipos"
            columns={columns}
            rows={equipos}
            empty={
              <EmptyState
                icon="box"
                title={activeFilters ? 'Sin coincidencias' : 'Todavía no hay equipos'}
                message={
                  activeFilters
                    ? 'Prueba con otros filtros o limpia la búsqueda.'
                    : 'Registra el primer equipo para empezar a controlar el inventario.'
                }
                action={
                  activeFilters ? (
                    <button type="button" className="btn btn-ghost btn-sm" onClick={resetFilters}>
                      Limpiar filtros
                    </button>
                  ) : canManage ? (
                    <button type="button" className="btn btn-primary btn-sm" onClick={openCreate}>
                      <Icon name="plus" size={16} />
                      Nuevo equipo
                    </button>
                  ) : null
                }
              />
            }
          />
        )}
      </section>

      <Modal
        open={modalOpen}
        title={editing ? 'Editar equipo' : 'Nuevo equipo'}
        onClose={() => (saving ? null : setModalOpen(false))}
        size="lg"
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setModalOpen(false)} disabled={saving}>
              Cancelar
            </button>
            <button type="submit" form="equipo-form" className="btn btn-primary" disabled={saving}>
              {saving ? 'Guardando…' : editing ? 'Guardar cambios' : 'Registrar equipo'}
            </button>
          </>
        }
      >
        <form id="equipo-form" onSubmit={handleSubmit} className="form-grid" noValidate>
          {formError && (
            <div className="alert alert-error form-full" role="alert">
              <Icon name="warning" size={18} />
              <span>{formError}</span>
            </div>
          )}
          <div className="field">
            <label htmlFor="eq-codigo">Código *</label>
            <input
              id="eq-codigo"
              value={form.codigo}
              onChange={(event) => setForm((prev) => ({ ...prev, codigo: event.target.value }))}
              placeholder="EQ-001"
              required
            />
          </div>
          <div className="field">
            <label htmlFor="eq-nombre">Nombre *</label>
            <input
              id="eq-nombre"
              value={form.nombre}
              onChange={(event) => setForm((prev) => ({ ...prev, nombre: event.target.value }))}
              placeholder="Laptop Dell Latitude"
              required
            />
          </div>
          <div className="field">
            <label htmlFor="eq-categoria">Categoría *</label>
            <select
              id="eq-categoria"
              value={form.categoria_id}
              onChange={(event) => setForm((prev) => ({ ...prev, categoria_id: event.target.value }))}
              required
            >
              <option value="">Selecciona…</option>
              {catalogos.categorias.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.nombre}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="eq-marca">Marca *</label>
            <select
              id="eq-marca"
              value={form.marca_id}
              onChange={(event) => setForm((prev) => ({ ...prev, marca_id: event.target.value }))}
              required
            >
              <option value="">Selecciona…</option>
              {catalogos.marcas.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.nombre}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="eq-ubicacion">Ubicación *</label>
            <select
              id="eq-ubicacion"
              value={form.ubicacion_id}
              onChange={(event) => setForm((prev) => ({ ...prev, ubicacion_id: event.target.value }))}
              required
            >
              <option value="">Selecciona…</option>
              {catalogos.ubicaciones.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.nombre}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="eq-estado">Estado físico *</label>
            <select
              id="eq-estado"
              value={form.estado_id}
              onChange={(event) => setForm((prev) => ({ ...prev, estado_id: event.target.value }))}
              required
            >
              <option value="">Selecciona…</option>
              {catalogos.estados.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.nombre}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="eq-serie">Número de serie</label>
            <input
              id="eq-serie"
              value={form.numero_serie}
              onChange={(event) => setForm((prev) => ({ ...prev, numero_serie: event.target.value }))}
              placeholder="Opcional"
            />
          </div>
          <div className="field">
            <label htmlFor="eq-cantidad">Cantidad total *</label>
            <input
              id="eq-cantidad"
              type="number"
              min="1"
              step="1"
              value={form.cantidad_total}
              onChange={(event) => setForm((prev) => ({ ...prev, cantidad_total: event.target.value }))}
              required
            />
          </div>
          <div className="field form-full">
            <label htmlFor="eq-descripcion">Descripción</label>
            <textarea
              id="eq-descripcion"
              rows="3"
              value={form.descripcion}
              onChange={(event) => setForm((prev) => ({ ...prev, descripcion: event.target.value }))}
              placeholder="Detalles, accesorios incluidos, etc."
            />
          </div>
          {editing && (
            <label className="switch-control form-full">
              <input
                type="checkbox"
                checked={form.activo}
                onChange={(event) => setForm((prev) => ({ ...prev, activo: event.target.checked }))}
              />
              <span className="switch" aria-hidden="true" />
              <span>Registro activo</span>
            </label>
          )}
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Eliminar equipo"
        message={`¿Eliminar “${deleteTarget?.nombre || ''}”? Esta acción no se puede deshacer.`}
        confirmLabel="Eliminar"
        danger
        busy={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
