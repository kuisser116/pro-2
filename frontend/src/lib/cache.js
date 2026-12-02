const PREFIX = 'pro2_cache:';

export function readCache(key) {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeCache(key, data) {
  try {
    localStorage.setItem(
      PREFIX + key,
      JSON.stringify({ data, savedAt: new Date().toISOString() })
    );
  } catch {
    /* sin espacio o almacenamiento bloqueado */
  }
}

export function clearCache(key) {
  try {
    if (key) localStorage.removeItem(PREFIX + key);
    else {
      Object.keys(localStorage)
        .filter((k) => k.startsWith(PREFIX))
        .forEach((k) => localStorage.removeItem(k));
    }
  } catch {
    /* ignorar */
  }
}

export function cacheAgeLabel(savedAt) {
  if (!savedAt) return 'datos guardados';
  const diff = Date.now() - new Date(savedAt).getTime();
  if (!Number.isFinite(diff) || diff < 0) return 'datos guardados';
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'guardado hace un momento';
  if (mins < 60) return `guardado hace ${mins} min`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `guardado hace ${hours} h`;
  const days = Math.floor(hours / 24);
  return `guardado hace ${days} d`;
}
