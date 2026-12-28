import { api } from './api.js';

const LINKS = {
  guest: [{ href: '/login.html', label: 'Connexion' }],
  member: [
    { href: '/promotions.html', label: 'Offres' },
    { href: '/favorites.html', label: 'Favoris' },
    { href: '/account.html', label: 'Mon compte' },
  ],
  admin: [
    { href: '/promotions.html', label: 'Offres' },
    { href: '/favorites.html', label: 'Favoris' },
    { href: '/admin/promotions.html', label: 'Administration' },
    { href: '/account.html', label: 'Mon compte' },
  ],
};

export async function initLayout() {
  const { user } = await api.get('/api/auth/me').catch(() => ({ user: null }));
  renderNav(user);
  return user;
}

export function requireUser(user, redirect = '/login.html') {
  if (!user) {
    location.replace(redirect);
    return false;
  }
  return true;
}

function renderNav(user) {
  const nav = document.getElementById('nav');
  if (!nav) return;
  const kind = !user ? 'guest' : user.role === 'admin' ? 'admin' : 'member';
  const current = location.pathname;

  const links = LINKS[kind]
    .map((link) => {
      const active = current === link.href ? ' active' : '';
      return `<a class="nav-link${active}" href="${link.href}">${link.label}</a>`;
    })
    .join('');

  const right = user
    ? '<button class="btn btn-ghost btn-sm" id="logout-btn" type="button">Se déconnecter</button>'
    : '<a class="btn btn-accent btn-sm" href="/register.html">Créer un compte</a>';

  nav.innerHTML = `
    <div class="container nav-inner">
      <a class="brand" href="/">
        <img src="/img/logo-mark.png" alt="Logo de l'association">
        <span class="brand-name">
          <strong>AOS-MIC</strong>
          <span class="brand-ar ar" lang="ar">جمعية الأعمال الاجتماعية</span>
        </span>
      </a>
      <div class="nav-links">
        ${links}
        ${right}
      </div>
    </div>`;

  const logoutBtn = nav.querySelector('#logout-btn');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', async () => {
      await api.post('/api/auth/logout').catch(() => {});
      location.href = '/';
    });
  }
}

export function renderFooter(el) {
  if (!el) return;
  el.innerHTML = `
    <div class="container">
      <span>© 2026 AOS-MIC — Association des Œuvres Sociales du Ministère de l'Industrie et du Commerce</span>
      <span class="ar" lang="ar">جمعية الأعمال الاجتماعية لوزارة الصناعة والتجارة</span>
    </div>`;
}
