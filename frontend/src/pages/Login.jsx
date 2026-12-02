import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import Icon from '../components/Icon';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    if (!email.trim() || !password) {
      setError('Escribe tu correo y tu contraseña.');
      return;
    }
    setSubmitting(true);
    try {
      await login(email.trim(), password);
      navigate('/', { replace: true });
    } catch (err) {
      if (err?.isNetwork) {
        setError('No hay conexión con el servidor. Revisa tu red e intenta de nuevo.');
      } else {
        setError(err?.message || 'No se pudo iniciar sesión.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="login-shell">
      <section className="login-hero" aria-hidden="true">
        <div className="login-hero-inner">
          <span className="brand-mark brand-mark-lg">IP</span>
          <h1>Inventario y Préstamos</h1>
          <p>Controla el equipo, autoriza solicitudes y da seguimiento a cada préstamo desde un solo lugar.</p>
          <ul className="login-features">
            <li>
              <Icon name="box" size={18} />
              Inventario con disponibilidad en tiempo real
            </li>
            <li>
              <Icon name="loans" size={18} />
              Flujo de autorización y devolución
            </li>
            <li>
              <Icon name="cloudOff" size={18} />
              Funciona incluso con conexión intermitente
            </li>
          </ul>
        </div>
      </section>

      <main className="login-panel">
        <div className="login-card">
          <div className="login-brand-mobile">
            <span className="brand-mark">IP</span>
            <strong>Inventario y Préstamos</strong>
          </div>
          <h2>Bienvenido de nuevo</h2>
          <p className="login-sub">Ingresa con tu cuenta institucional.</p>

          {error && (
            <div className="alert alert-error" role="alert">
              <Icon name="warning" size={18} />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate>
            <div className="field">
              <label htmlFor="email">Correo electrónico</label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="tu@correo.com"
                aria-required="true"
                aria-invalid={Boolean(error && !email.trim())}
                disabled={submitting}
              />
            </div>

            <div className="field">
              <label htmlFor="password">Contraseña</label>
              <div className="input-group">
                <input
                  id="password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="••••••••"
                  aria-required="true"
                  disabled={submitting}
                />
                <button
                  type="button"
                  className="input-addon"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  tabIndex={-1}
                >
                  {showPassword ? 'Ocultar' : 'Ver'}
                </button>
              </div>
            </div>

            <button type="submit" className="btn btn-primary btn-block btn-lg" disabled={submitting}>
              {submitting ? <span className="spinner" aria-hidden="true" /> : <Icon name="logout" size={18} />}
              {submitting ? 'Entrando…' : 'Iniciar sesión'}
            </button>
          </form>

          <p className="login-hint">
            ¿Problemas para entrar? Contacta al administrador del sistema.
          </p>
        </div>
      </main>
    </div>
  );
}
