import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './lib/auth';
import { ToastProvider } from './components/Toast';
import { FullPageLoader } from './components/Loader';
import Layout from './components/Layout';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Equipos from './pages/Equipos';
import Prestamos from './pages/Prestamos';
import PrestamoNuevo from './pages/PrestamoNuevo';
import PrestamoDetalle from './pages/PrestamoDetalle';
import Catalogos from './pages/Catalogos';
import Usuarios from './pages/Usuarios';
import Penalizaciones from './pages/Penalizaciones';
import NotFound from './pages/NotFound';

function RequireAuth({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <FullPageLoader label="Verificando sesión…" />;
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  return children;
}

function RequireRole({ roles, children }) {
  const { user } = useAuth();
  if (!user) return null;
  if (!roles.includes(user.rol)) return <Navigate to="/" replace />;
  return children;
}

function LoginRoute() {
  const { user, loading } = useAuth();
  if (loading) return <FullPageLoader label="Verificando sesión…" />;
  if (user) return <Navigate to="/" replace />;
  return <Login />;
}

export default function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '') || '/'}>
          <Routes>
            <Route path="/login" element={<LoginRoute />} />
            <Route
              path="/"
              element={
                <RequireAuth>
                  <Layout />
                </RequireAuth>
              }
            >
              <Route index element={<Dashboard />} />
              <Route path="equipos" element={<Equipos />} />
              <Route path="prestamos" element={<Prestamos />} />
              <Route path="prestamos/nuevo" element={<PrestamoNuevo />} />
              <Route path="prestamos/:id" element={<PrestamoDetalle />} />
              <Route
                path="catalogos"
                element={
                  <RequireRole roles={['superadmin']}>
                    <Catalogos />
                  </RequireRole>
                }
              />
              <Route
                path="usuarios"
                element={
                  <RequireRole roles={['superadmin']}>
                    <Usuarios />
                  </RequireRole>
                }
              />
              <Route path="penalizaciones" element={<Penalizaciones />} />
              <Route path="*" element={<NotFound />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </ToastProvider>
    </AuthProvider>
  );
}
