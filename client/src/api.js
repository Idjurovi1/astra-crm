// fetch wrapper for the Express API (same origin, session cookie sent automatically)
export class ApiError extends Error {
  constructor(message, status, errors = []) {
    super(message);
    this.status = status;
    this.errors = errors;
  }
}

async function request(path, { method = 'GET', body } = {}) {
  const res = await fetch(`/api${path}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const errors = data.errors || (data.error ? [data.error] : [`Request failed (${res.status})`]);
    throw new ApiError(errors.join(', '), res.status, errors);
  }
  return data;
}

const qs = (params) => {
  const s = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== '' && v !== null));
  return s.toString() ? `?${s}` : '';
};

export const api = {
  get: (path, params = {}) => request(path + qs(params)),
  post: (path, body) => request(path, { method: 'POST', body }),
  put: (path, body) => request(path, { method: 'PUT', body }),
  patch: (path, body) => request(path, { method: 'PATCH', body }),
  del: (path) => request(path, { method: 'DELETE' }),
};

export const money = (value) =>
  new Intl.NumberFormat('hr-HR', { style: 'currency', currency: 'EUR' }).format(Number(value || 0));

export const date = (iso) => (iso ? new Date(iso).toLocaleDateString('hr-HR') : '—');

export const today = () => new Date().toISOString().slice(0, 10);
export const addDays = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
