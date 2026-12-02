import { Link } from 'react-router-dom';
import Icon from '../components/Icon';

export default function NotFound() {
  return (
    <div className="page notfound">
      <div className="notfound-card">
        <span className="notfound-code">404</span>
        <h2>Página no encontrada</h2>
        <p className="muted">
          La dirección que buscas no existe o fue movida. Vuelve al panel para continuar.
        </p>
        <Link to="/" className="btn btn-primary">
          <Icon name="arrowLeft" size={18} />
          Volver al dashboard
        </Link>
      </div>
    </div>
  );
}
