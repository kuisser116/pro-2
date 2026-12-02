import { useEffect, useMemo, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { ROL_LABEL, initials } from '../lib/format';
import Icon from './Icon';
import OfflineBanner, { useOnline } from './OfflineBanner';
import ConfirmDialog from './ConfirmDialog';

const NAV = [
  { to: '/', label: 'Dashboard', icon: 'dashboard', end: true, roles: ['superadmin', 'almacen', 'solicitante'] },
  { to: '/equipos', label: 'Equipos', icon: 'box', roles: ['superadmin', 'almacen', 'solicitante'] },
  {
    to: '/prestamos',
    label: 'Préstamos',
    altLabel: 'Mis préstamos',
    icon: 'loans',
    roles: ['superadmin', 'almacen', 'solicitante']
  },
  { to: '/catalogos', label: 'Catálogos', icon: 'tags', roles: ['superadmin'] },
  { to: '/usuarios', label: 'Usuarios', icon: 'users', roles: ['superadmin'] },
  { to: '/penalizaciones', label: 'Penalizaciones', icon: 'warning', roles: ['superadmin', 'almacen', 'solicitante'] }
];

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const online = useOnline();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);

  const items = useMemo(
    () => NAV.filter((item) => item.roles.includes(user?.rol)).map((item) => ({
      ...item,
      label: user?.rol === 'solicitante' && item.altLabel ? item.altLabel : item.label
    })),
    [user?.rol]
  );

  const currentTitle = useMemo(() => {
    if (location.pathname.startsWith('/prestamos/nuevo')) return 'Nuevo préstamo';
    if (/^\/prestamos\/[^/]+/.test(location.pathname)) return 'Detalle de préstamo';
    const match = items.find((item) =>
      item.end ? location.pathname === item.to : location.pathname.startsWith(item.to)
    );
    return match?.label || 'Panel';
  }, [items, location.pathname]);

  useEffect(() => {
    setDrawerOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!drawerOpen) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') setDrawerOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [drawerOpen]);

  function handleLogout() {
    setConfirmLogout(false);
    logout();
    navigate('/login', { replace: true });
  }

  return (
    <div className="app-shell">
      <aside className={`sidebar ${drawerOpen ? 'is-open' : ''}`} aria-label="Navegación principal">
        <div className="sidebar-brand">
          <span className="brand-mark" aria-hidden="true">
            IP
          </span>
          <span className="brand-text">
            <strong>Inventario</strong>
            <small>y Préstamos</small>
          </span>
          <button
            type="button"
            className="icon-btn sidebar-close"
            onClick={() => setDrawerOpen(false)}
            aria-label="Cerrar menú"
          >
            <Icon name="close" size={20} />
          </button>
        </div>

        <nav className="sidebar-nav">
          {items.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => `nav-link ${isActive ? 'is-active' : ''}`}
            >
              <Icon name={item.icon} size={20} />
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-foot">
          <div className="sidebar-user">
            <span className="avatar" aria-hidden="true">
              {initials(user?.nombre)}
            </span>
            <span className="sidebar-user-text">
              <strong>{user?.nombre || 'Usuario'}</strong>
              <small>{ROL_LABEL[user?.rol] || user?.rol}</small>
            </span>
          </div>
          <button type="button" className="btn btn-ghost btn-block" onClick={() => setConfirmLogout(true)}>
            <Icon name="logout" size={18} />
            <span>Cerrar sesión</span>
          </button>
        </div>
      </aside>

      {drawerOpen && (
        <button
          type="button"
          className="drawer-scrim"
          aria-label="Cerrar menú"
          onClick={() => setDrawerOpen(false)}
        />
      )}

      <div className="app-main">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="icon-btn menu-toggle"
              onClick={() => setDrawerOpen(true)}
              aria-label="Abrir menú"
              aria-expanded={drawerOpen}
            >
              <Icon name="menu" size={22} />
            </button>
            <div className="topbar-titles">
              <h1>{currentTitle}</h1>
              <span className="topbar-sub">Control de inventario y préstamos de equipo</span>
            </div>
          </div>

          <div className="topbar-right">
            <span className={`conn-pill ${online ? 'is-online' : 'is-offline'}`} title={online ? 'Conectado' : 'Sin conexión'}>
              <span className="status-dot" aria-hidden="true" />
              <span className="conn-text">{online ? 'En línea' : 'Sin conexión'}</span>
            </span>
            <div className="topbar-user">
              <span className="avatar avatar-sm" aria-hidden="true">
                {initials(user?.nombre)}
              </span>
              <span className="topbar-user-text">
                <strong>{user?.nombre || 'Usuario'}</strong>
                <small>{ROL_LABEL[user?.rol] || user?.rol}</small>
              </span>
            </div>
          </div>
        </header>

        <OfflineBanner />

        <main className="content">
          <Outlet />
        </main>
      </div>

      <ConfirmDialog
        open={confirmLogout}
        title="Cerrar sesión"
        message="¿Seguro que quieres salir de tu cuenta?"
        confirmLabel="Cerrar sesión"
        onConfirm={handleLogout}
        onCancel={() => setConfirmLogout(false)}
      />
    </div>
  );
}
