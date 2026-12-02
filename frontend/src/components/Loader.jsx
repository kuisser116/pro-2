export default function Loader({ label = 'Cargando…', inline = false }) {
  if (inline) {
    return (
      <span className="loader-inline" role="status" aria-live="polite">
        <span className="spinner" aria-hidden="true" />
        <span>{label}</span>
      </span>
    );
  }
  return (
    <div className="loader-block" role="status" aria-live="polite">
      <span className="spinner spinner-lg" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}

export function FullPageLoader({ label = 'Cargando…' }) {
  return (
    <div className="fullpage-loader">
      <div className="brand-mark" aria-hidden="true">
        IP
      </div>
      <span className="spinner spinner-lg" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}
