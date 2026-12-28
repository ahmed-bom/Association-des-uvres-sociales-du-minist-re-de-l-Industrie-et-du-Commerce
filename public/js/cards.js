import { api } from './api.js';
import { daysLeft, escapeHtml, formatDate, toast } from './ui.js';

export function statusBadge(promo) {
  switch (promo.computed_status) {
    case 'active':
      return '<span class="badge badge-success">Active</span>';
    case 'expired':
      return '<span class="badge badge-danger">Expirée</span>';
    case 'scheduled':
      return '<span class="badge badge-warning">À venir</span>';
    case 'draft':
      return '<span class="badge badge-muted">Brouillon</span>';
    case 'archived':
      return '<span class="badge badge-muted">Archivée</span>';
    default:
      return '';
  }
}

export function categoryBadge(promo) {
  if (!promo.category) return '';
  return `<span class="badge badge-primary">${escapeHtml(promo.category.name)}</span>`;
}

export function promoCard(promo) {
  const cover = promo.cover || '/img/logo-mark.png';
  const left = promo.ends_at ? daysLeft(promo.ends_at) : null;
  const leftText =
    promo.computed_status === 'active'
      ? left === null
        ? 'Sans date de fin'
        : left <= 0
          ? "Se termine aujourd'hui"
          : left === 1
            ? 'Se termine demain'
            : `Plus que ${left} jours`
      : '';
  const favClass = promo.is_favorite ? ' is-fav' : '';
  const featured = promo.featured ? '<span class="badge badge-featured">★ À la une</span>' : '';
  return `
    <article class="card promo-card">
      <div class="promo-media">
        <a href="/promotion.html?id=${promo.id}" aria-label="${escapeHtml(promo.title)}">
          <img src="${escapeHtml(cover)}" alt="${escapeHtml(promo.title)}" loading="lazy">
        </a>
        ${featured}
        <button type="button" class="fav-btn${favClass}" data-fav="${promo.id}" aria-label="${promo.is_favorite ? 'Retirer des favoris' : 'Ajouter aux favoris'}" aria-pressed="${promo.is_favorite}">${promo.is_favorite ? '♥' : '♡'}</button>
      </div>
      <div class="promo-body">
        <div>${categoryBadge(promo)}</div>
        <h3><a href="/promotion.html?id=${promo.id}">${escapeHtml(promo.title)}</a></h3>
        ${promo.description ? `<p class="promo-desc">${escapeHtml(promo.description)}</p>` : ''}
        <p class="promo-meta">
          ${promo.location ? `📍 ${escapeHtml(promo.location)}<br>` : ''}
          ${promo.ends_at ? `Jusqu'au ${formatDate(promo.ends_at)}` : 'Offre permanente'}
        </p>
        <div class="promo-foot">
          <span class="promo-meta">${escapeHtml(leftText)}</span>
          <a class="btn btn-primary btn-sm" href="/promotion.html?id=${promo.id}">Voir l'offre</a>
        </div>
      </div>
    </article>`;
}

// Wire every [data-fav] button in a container; onToggle(promoId, isFavorite) runs after a change.
export function wireFavoriteButtons(container, onToggle) {
  container.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-fav]');
    if (!button || button.disabled) return;
    const id = Number(button.dataset.fav);
    const isFav = button.classList.contains('is-fav');
    button.disabled = true;
    try {
      if (isFav) {
        await api.delete(`/api/favorites/${id}`);
        toast('Retirée de vos favoris.');
      } else {
        await api.post(`/api/favorites/${id}`);
        toast('Ajoutée à vos favoris.', 'success');
      }
      button.classList.toggle('is-fav', !isFav);
      button.textContent = !isFav ? '♥' : '♡';
      button.setAttribute('aria-pressed', String(!isFav));
      onToggle?.(id, !isFav);
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      button.disabled = false;
    }
  });
}
