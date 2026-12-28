async function request(path, options = {}) {
  const res = await fetch(path, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    credentials: 'same-origin',
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok) {
    const error = new Error(data?.error?.message || 'Une erreur est survenue');
    error.code = data?.error?.code || 'server_error';
    error.details = data?.error?.details || null;
    error.status = res.status;
    throw error;
  }
  return data;
}

async function requestForm(path, method, formData) {
  const res = await fetch(path, { method, body: formData, credentials: 'same-origin' });
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok) {
    const error = new Error(data?.error?.message || 'Une erreur est survenue');
    error.code = data?.error?.code || 'server_error';
    error.details = data?.error?.details || null;
    error.status = res.status;
    throw error;
  }
  return data;
}

export const api = {
  get: (path) => request(path),
  post: (path, body) => request(path, { method: 'POST', body: JSON.stringify(body ?? {}) }),
  patch: (path, body) => request(path, { method: 'PATCH', body: JSON.stringify(body ?? {}) }),
  delete: (path) => request(path, { method: 'DELETE' }),
  postForm: (path, formData) => requestForm(path, 'POST', formData),
  patchForm: (path, formData) => requestForm(path, 'PATCH', formData),
};