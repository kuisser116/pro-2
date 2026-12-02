import { useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api';
import { cacheAgeLabel, readCache, writeCache } from '../lib/cache';
import Badge from '../components/Badge';
import ConfirmDialog from '../components/ConfirmDialog';
import EmptyState from '../components/EmptyState';
import Icon from '../components/Icon';
import Loader from '../components/Loader';
import Modal from '../components/Modal';
import Table from '../components/Table';
import { useToast } from '../components/Toast';

const TABS = [
  { key: 'categorias', label: 'Categorías', endpoint: '/categorias', singular: 'categoría' },
  { key: 'marcas', label: 'Marcas', endpoint: '/marcas', singular: 'marca' },
  { key: 'ubicaciones', label: 'Ubicaciones', endpoint: '/ubicaciones', singular: 'ubicación' },
  { key: 'estados', label: 'Estados físicos', endpoint: '/estados', singular: 'estado físico' }
];

const EMPTY_FORM = {
  nombre: '',
  descripcion: '',
  activo: true,
  tipo: '',
  requiere_revision: false
};

export default function Catalogos() {
  const toast = useToast();
  const [active, setActive] = useState('categorias');
  const [data, setData] = useState({ categorias: [], marcas: [], ubicaciones: [], estados: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [cachedInfo, setCachedInfo] = useState(null);
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const tab = TABS.find((item) => item.key === active) || TABS[0];

  async function load() {
    setLoading(true);
    try {
      const results = await Promise.allSettled(
        TABS.map((item) =>
          api.get(item.endpoint).then((res) => (Array.isArray(res) ? res : []))
        )
      );
      const cached = readCache('catalogos-admin');
      const next = {};
      let failed = false;
      let anySuccess = false;
      results.forEach((result, index) => {
        const key = TABS[index].key;
        if (result.status === 'fulfilled') {
          next[key] = result.value;
          anySuccess = true;
        } else {
          failed = true;
          next[key] = Array.isArray(cached?.data?.[key]) ? cached.data[key] : [];
        }
      });
      setData(next);
      if (anySuccess) writeCache('catalogos-admin', next);
      if (failed && cached) setCachedInfo({ savedAt: cached.savedAt });
      else if (failed) setCachedInfo({ savedAt: null });
      else setCachedInfo(null);
      setError('');
    } catch (err) {
      const cached = readCache('catalogos-admin');
      if (cached?.data) {
        setData({ ...data, ...cached.data });
        setCachedInfo({ savedAt: cached.savedAt });
      } else {
        setError(err?.message || 'No se pudieron cargar los catálogos.');
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  const rows = useMemo(() => {
    const list = Array.isArray(data[active]) ? data[active] : [];
    const term = search.trim().toLowerCase();
    if (!term) return list;
    return list.filter(
      (item) =>
        String(item.nombre || '').toLowerCase().includes(term) ||
        String(item.descripcion || '').toLowerCase().includes(term) ||
        String(item.tipo || '').toLowerCase().includes(term)
    );
  }, [data, active, search]);

  function switchTab(key) {
    setActive(key);
    setSearch('');
  }

  function openCreate() {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormError('');
    setModalOpen(true);
  }

  function openEdit(item) {
    setEditing(item);
    setForm({
      nombre: item.nombre || '',
      descripcion: item.descripcion || '',
      activo: item.activo !== 0 && item.activo !== false,
      tipo: item.tipo || '',
      requiere_revision: Boolean(item.requiere_revision)
    });
    setFormError('');
    setModalOpen(true);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!form.nombre.trim()) {
      setFormError('El nombre es obligatorio.');
      return;
    }
    if (active === 'ubicaciones' && !form.tipo.trim()) {
      setFormError('El tipo de ubicación es obligatorio.');
      return;
    }
    setSaving(true);
    setFormError('');
    const payload = {
      nombre: form.nombre.trim(),
      descripcion: form.descripcion.trim() || null,
      activo: form.activo
    };
    if (active === 'ubicaciones') payload.tipo = form.tipo.trim();
    if (active === 'estados') payload.requiere_revision = Boolean(form.requiere_revision);
    try {
      if (editing) {
        await api.put(`${tab.endpoint}/${editing.id}`, payload);
        toast.success(`Se actualizó la ${tab.singular}.`);
      } else {
        await api.post(tab.endpoint, payload);
        toast.success(`Se creó la ${tab.singular}.`);
      }
      setModalOpen(false);
      load();
    } catch (err) {
      setFormError(err?.message || 'No se pudo guardar el registro.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.del(`${tab.endpoint}/${deleteTarget.id}`);
      toast.success('Registro eliminado.');
      setDeleteTarget(null);
      load();
    } catch (err) {
      toast.error(err?.message || 'No se pudo eliminar el registro.');
    } finally {
      setDeleting(false);
    }
  }

  const columns = [
    {
      key: 'nombre',
      label: 'Nombre',
      render: (row) => (
        <div className="cell-main">
          <span className="cell-title">{row.nombre}</span>
          {row.descripcion && <span className="cell-sub">{row.descripcion}</span>}
        </div>
      )
    }
  ];

  if (active === 'ubicaciones') {
    columns.push({
      key: 'tipo',
      label: 'Tipo',
      render: (row) => (row.tipo ? <Badge tone="indigo">{row.tipo}</Badge> : <span className="muted">—</span>)
    });
  }
  if (active === 'estados') {
    columns.push({
      key: 'requiere_revision',
      label: 'Requiere revisión',
      render: (row) =>
        row.requiere_revision ? <Badge tone="amber">Sí</Badge> : <Badge tone="green">No</Badge>
    });
  }

  columns.push(
    {
      key: 'activo',
      label: 'Estado',
      hideSm: true,
      render: (row) =>
        row.activo === 0 || row.activo === false ? (
          <Badge tone="gray">Inactivo</Badge>
        ) : (
          <Badge tone="green">Activo</Badge>
        )
    },
    {
      key: 'acciones',
      label: '',
      width: 100,
      render: (row) => (
        <div className="row-actions">
          <button type="button" className="icon-btn" onClick={() => openEdit(row)} aria-label={`Editar ${row.nombre}`}>
            <Icon name="edit" size={17} />
          </button>
          <button
            type="button"
            className="icon-btn icon-btn-danger"
            onClick={() => setDeleteTarget(row)}
            aria-label={`Eliminar ${row.nombre}`}
          >
            <Icon name="trash" size={17} />
          </button>
        </div>
      )
    }
  );

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h2>Catálogos</h2>
          <p className="muted">Administra las categorías, marcas, ubicaciones y estados físicos.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={openCreate}>
          <Icon name="plus" size={18} />
          Nuevo registro
        </button>
      </div>

      <div className="tabs tabs--boxed" role="tablist" aria-label="Catálogos">
        {TABS.map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={active === item.key}
            className={`tab ${active === item.key ? 'is-active' : ''}`}
            onClick={() => switchTab(item.key)}
          >
            {item.label}
            <span className="tab-count">{(data[item.key] || []).length}</span>
          </button>
        ))}
      </div>

      {cachedInfo && (
        <div className="alert alert-cache" role="status">
          <Icon name="cloudOff" size={18} />
          <span>
            Mostrando datos guardados{cachedInfo.savedAt ? ` (${cacheAgeLabel(cachedInfo.savedAt)})` : ''}. No todos
            los catálogos pudieron actualizarse.
          </span>
        </div>
      )}

      <section className="card card-flush">
        <div className="card-head card-head-pad table-toolbar">
          <h3>{tab.label}</h3>
          <div className="search-field search-field-sm">
            <Icon name="search" size={17} />
            <input
              type="search"
              placeholder={`Buscar ${tab.singular}…`}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              aria-label={`Buscar ${tab.singular}`}
            />
          </div>
        </div>

        {loading ? (
          <Loader label="Cargando catálogos…" />
        ) : error ? (
          <div className="alert alert-error" role="alert">
            <Icon name="warning" size={18} />
            <span>{error}</span>
          </div>
        ) : (
          <Table
            caption={`Catálogo de ${tab.label}`}
            columns={columns}
            rows={rows}
            empty={
              <EmptyState
                icon="tags"
                title={search ? 'Sin coincidencias' : `Sin ${tab.label.toLowerCase()}`}
                message={
                  search
                    ? 'Prueba con otro término de búsqueda.'
                    : `Crea el primer registro de ${tab.label.toLowerCase()} para usarlo en los equipos.`
                }
                action={
                  <button type="button" className="btn btn-primary btn-sm" onClick={openCreate}>
                    <Icon name="plus" size={16} />
                    Nuevo registro
                  </button>
                }
              />
            }
          />
        )}
      </section>

      <Modal
        open={modalOpen}
        title={`${editing ? 'Editar' : 'Nuevo'} ${tab.singular}`}
        onClose={() => (saving ? null : setModalOpen(false))}
        size="md"
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setModalOpen(false)} disabled={saving}>
              Cancelar
            </button>
            <button type="submit" form="catalogo-form" className="btn btn-primary" disabled={saving}>
              {saving ? 'Guardando…' : editing ? 'Guardar cambios' : 'Crear'}
            </button>
          </>
        }
      >
        <form id="catalogo-form" onSubmit={handleSubmit} className="form-grid" noValidate>
          {formError && (
            <div className="alert alert-error form-full" role="alert">
              <Icon name="warning" size={18} />
              <span>{formError}</span>
            </div>
          )}
          <div className="field form-full">
            <label htmlFor="cat-nombre">Nombre *</label>
            <input
              id="cat-nombre"
              value={form.nombre}
              onChange={(event) => setForm((prev) => ({ ...prev, nombre: event.target.value }))}
              placeholder={`Nombre de la ${tab.singular}`}
              required
            />
          </div>
          {active === 'ubicaciones' && (
            <div className="field form-full">
              <label htmlFor="cat-tipo">Tipo *</label>
              <input
                id="cat-tipo"
                value={form.tipo}
                onChange={(event) => setForm((prev) => ({ ...prev, tipo: event.target.value }))}
                placeholder="Ej. Aula, laboratorio, almacén…"
                required
              />
            </div>
          )}
          {active === 'estados' && (
            <label className="switch-control form-full">
              <input
                type="checkbox"
                checked={form.requiere_revision}
                onChange={(event) => setForm((prev) => ({ ...prev, requiere_revision: event.target.checked }))}
              />
              <span className="switch" aria-hidden="true" />
              <span>Requiere revisión al devolver</span>
            </label>
          )}
          <div className="field form-full">
            <label htmlFor="cat-descripcion">Descripción</label>
            <textarea
              id="cat-descripcion"
              rows="3"
              value={form.descripcion}
              onChange={(event) => setForm((prev) => ({ ...prev, descripcion: event.target.value }))}
              placeholder="Opcional"
            />
          </div>
          <label className="switch-control form-full">
            <input
              type="checkbox"
              checked={form.activo}
              onChange={(event) => setForm((prev) => ({ ...prev, activo: event.target.checked }))}
            />
            <span className="switch" aria-hidden="true" />
            <span>Registro activo</span>
          </label>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Eliminar registro"
        message={`¿Eliminar “${deleteTarget?.nombre || ''}”? Verifica que ningún equipo lo esté usando.`}
        confirmLabel="Eliminar"
        danger
        busy={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
