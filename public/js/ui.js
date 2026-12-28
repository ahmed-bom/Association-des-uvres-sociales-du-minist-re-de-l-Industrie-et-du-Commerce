export function toast(message, type = 'info') {
  let region = document.querySelector('.toast-region');
  if (!region) {
    region = document.createElement('div');
    region.className = 'toast-region';
    region.setAttribute('aria-live', 'polite');
    document.body.appendChild(region);
  }
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = message;
  region.appendChild(el);
  setTimeout(() => el.remove(), 4000);
}

export function parseDbDate(value) {
  if (!value) return null;
  return new Date(value.includes('T') ? value : `${value.replace(' ', 'T')}Z`);
}

export function formatDate(value) {
  const date = parseDbDate(value);
  if (!date || Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
}

export function formatDateTime(value) {
  const date = parseDbDate(value);
  if (!date || Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

// Value for <input type="datetime-local"> from a DB date string (interpreted as UTC).
export function toDateTimeLocalValue(value) {
  const date = parseDbDate(value);
  if (!date || Number.isNaN(date.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function daysLeft(value) {
  const date = parseDbDate(value);
  if (!date) return null;
  return Math.ceil((date.getTime() - Date.now()) / (24 * 60 * 60 * 1000));
}

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => {
    const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    return map[ch];
  });
}

export function setFieldError(form, field, message) {
  const input = form.elements[field];
  if (!input) return;
  const wrap = input.closest('.field');
  const errorEl = wrap?.querySelector('.error');
  if (message) {
    wrap?.classList.add('invalid');
    if (errorEl) errorEl.textContent = message;
    input.setAttribute('aria-invalid', 'true');
  } else {
    wrap?.classList.remove('invalid');
    if (errorEl) errorEl.textContent = '';
    input.removeAttribute('aria-invalid');
  }
}

export function clearFieldErrors(form) {
  for (const el of form.elements) {
    if (el.name) setFieldError(form, el.name, '');
  }
}