import { useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { formatDate, ROL_LABEL } from '../lib/format';
import Badge from '../components/Badge';
import ConfirmDialog from '../components/ConfirmDialog';
import EmptyState from '../components/EmptyState';
import Icon from '../components/Icon';
import Loader from '../components/Loader';
import Modal from '../components/Modal';
import Table from '../components/Table';
import { useToast } from '../components/Toast';

const ROLES = [
  { value: 'superadmin', label: 'Superadministrador' },
  { value: 'almacen', label: 'Almacén' },
  { value: 'solicitante', label: 'Solicitante' }
];

const EMPTY_FORM = { nombre: '', email: '', password: '', rol: 'solicitante', activo: true };

const ROLE_TONE = { superadmin: 'indigo', almacen: 'teal', solicitante: 'blue' };

export default function Usuarios() {
  const { user } = useAuth();
  const toast = useToast();
  const [usuarios, setUsuarios] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [rolFilter, setRolFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const res = await api.get('/usuarios');
      setUsuarios(Array.isArray(res) ? res : []);
      setError('');
    } catch (err) {
      setError(err?.message || 'No se pudieron cargar los usuarios.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    return usuarios.filter((item) => {
      if (rolFilter && item.rol !== rolFilter) return false;
      if (!term) return true;
      return (
        String(item.nombre || '').toLowerCase().includes(term) ||
        String(item.email || '').toLowerCase().includes(term)
      );
    });
  }, [usuarios, search, rolFilter]);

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
      email: item.email || '',
      password: '',
      rol: item.rol || 'solicitante',
      activo: item.activo !== 0 && item.activo !== false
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
    if (!form.email.trim() || !/^\S+@\S+\.\S+$/.test(form.email.trim())) {
      setFormError('Escribe un correo electrónico válido.');
      return;
    }
    if (!editing && form.password.length < 8) {
      setFormError('La contraseña debe tener al menos 8 caracteres.');
      return;
    }
    if (editing && form.password && form.password.length < 8) {
      setFormError('La nueva contraseña debe tener al menos 8 caracteres.');
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      if (editing) {
        const payload = {
          nombre: form.nombre.trim(),
          email: form.email.trim(),
          rol: form.rol,
          activo: form.activo
        };
        if (form.password) payload.password = form.password;
        await api.put(`/usuarios/${editing.id}`, payload);
        toast.success('Usuario actualizado.');
      } else {
        await api.post('/usuarios', {
          nombre: form.nombre.trim(),
          email: form.email.trim(),
          password: form.password,
          rol: form.rol
        });
        toast.success('Usuario creado.');
      }
      setModalOpen(false);
      load();
    } catch (err) {
      setFormError(err?.message || 'No se pudo guardar el usuario.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.del(`/usuarios/${deleteTarget.id}`);
      toast.success('Usuario dado de baja.');
      setDeleteTarget(null);
      load();
    } catch (err) {
      toast.error(err?.message || 'No se pudo dar de baja al usuario.');
    } finally {
      setDeleting(false);
    }
  }

  const columns = [
    {
      key: 'nombre',
      label: 'Usuario',
      render: (row) => (
        <div className="cell-main">
          <span className="cell-title">{row.nombre}</span>
          <span className="cell-sub">{row.email}</span>
        </div>
      )
    },
    {
      key: 'rol',
      label: 'Rol',
      render: (row) => <Badge tone={ROLE_TONE[row.rol] || 'gray'}>{ROL_LABEL[row.rol] || row.rol}</Badge>
    },
    {
      key: 'activo',
      label: 'Estado',
      render: (row) =>
        row.activo === 0 || row.activo === false ? (
          <Badge tone="gray">Inactivo</Badge>
        ) : (
          <Badge tone="green">Activo</Badge>
        )
    },
    {
      key: 'creado_en',
      label: 'Alta',
      hideSm: true,
      render: (row) => formatDate(row.creado_en)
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
            aria-label={`Dar de baja a ${row.nombre}`}
            disabled={row.id === user?.id}
            title={row.id === user?.id ? 'No puedes darte de baja a ti mismo' : 'Dar de baja'}
          >
            <Icon name="trash" size={17} />
          </button>
        </div>
      )
    }
  ];

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h2>Usuarios</h2>
          <p className="muted">Gestiona las cuentas y los roles del sistema.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={openCreate}>
          <Icon name="plus" size={18} />
          Nuevo usuario
        </button>
      </div>

      <section className="card">
        <div className="loan-filters">
          <div className="search-field">
            <Icon name="search" size={18} />
            <input
              type="search"
              placeholder="Buscar por nombre o correo…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              aria-label="Buscar usuarios"
            />
          </div>
          <label className="filter-control">
            <span>Rol</span>
            <select value={rolFilter} onChange={(event) => setRolFilter(event.target.value)}>
              <option value="">Todos</option>
              {ROLES.map((rol) => (
                <option key={rol.value} value={rol.value}>
                  {rol.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>

      <section className="card card-flush">
        <div className="card-head card-head-pad">
          <h3>Cuentas</h3>
          <span className="chip">{visible.length} de {usuarios.length}</span>
        </div>
        {loading ? (
          <Loader label="Cargando usuarios…" />
        ) : error ? (
          <div className="alert alert-error" role="alert">
            <Icon name="warning" size={18} />
            <span>{error}</span>
          </div>
        ) : (
          <Table
            caption="Lista de usuarios"
            columns={columns}
            rows={visible}
            empty={
              <EmptyState
                icon="users"
                title={search || rolFilter ? 'Sin coincidencias' : 'Todavía no hay usuarios'}
                message={
                  search || rolFilter
                    ? 'Ajusta la búsqueda o el filtro de rol.'
                    : 'Crea la primera cuenta para que el equipo pueda usar el sistema.'
                }
                action={
                  <button type="button" className="btn btn-primary btn-sm" onClick={openCreate}>
                    <Icon name="plus" size={16} />
                    Nuevo usuario
                  </button>
                }
              />
            }
          />
        )}
      </section>

      <Modal
        open={modalOpen}
        title={editing ? 'Editar usuario' : 'Nuevo usuario'}
        onClose={() => (saving ? null : setModalOpen(false))}
        size="md"
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setModalOpen(false)} disabled={saving}>
              Cancelar
            </button>
            <button type="submit" form="usuario-form" className="btn btn-primary" disabled={saving}>
              {saving ? 'Guardando…' : editing ? 'Guardar cambios' : 'Crear usuario'}
            </button>
          </>
        }
      >
        <form id="usuario-form" onSubmit={handleSubmit} className="form-grid" noValidate>
          {formError && (
            <div className="alert alert-error form-full" role="alert">
              <Icon name="warning" size={18} />
              <span>{formError}</span>
            </div>
          )}
          <div className="field form-full">
            <label htmlFor="usr-nombre">Nombre completo *</label>
            <input
              id="usr-nombre"
              value={form.nombre}
              onChange={(event) => setForm((prev) => ({ ...prev, nombre: event.target.value }))}
              placeholder="Nombre y apellidos"
              required
            />
          </div>
          <div className="field">
            <label htmlFor="usr-email">Correo electrónico *</label>
            <input
              id="usr-email"
              type="email"
              value={form.email}
              onChange={(event) => setForm((prev) => ({ ...prev, email: event.target.value }))}
              placeholder="usuario@correo.com"
              autoComplete="off"
              required
            />
          </div>
          <div className="field">
            <label htmlFor="usr-rol">Rol *</label>
            <select
              id="usr-rol"
              value={form.rol}
              onChange={(event) => setForm((prev) => ({ ...prev, rol: event.target.value }))}
              required
            >
              {ROLES.map((rol) => (
                <option key={rol.value} value={rol.value}>
                  {rol.label}
                </option>
              ))}
            </select>
          </div>
          <div className="field form-full">
            <label htmlFor="usr-password">
              {editing ? 'Nueva contraseña (opcional)' : 'Contraseña *'}
            </label>
            <input
              id="usr-password"
              type="password"
              value={form.password}
              onChange={(event) => setForm((prev) => ({ ...prev, password: event.target.value }))}
              placeholder={editing ? 'Déjala vacía para conservarla' : 'Mínimo 6 caracteres'}
              autoComplete="new-password"
              required={!editing}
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
              <span>Cuenta activa</span>
            </label>
          )}
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Dar de baja usuario"
        message={`¿Dar de baja a “${deleteTarget?.nombre || ''}”? La cuenta quedará inactiva, pero no se borrará su historial.`}
        confirmLabel="Dar de baja"
        danger
        busy={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
