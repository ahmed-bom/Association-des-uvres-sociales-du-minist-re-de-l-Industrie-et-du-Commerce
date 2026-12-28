# AOS-MIC — Project Plan

Private member area of the **Association des Œuvres Sociales du Ministère de
l'Industrie et du Commerce** (جمعية الأعمال الاجتماعية لوزارة الصناعة والتجارة).
Members register with an invite code issued by an admin; verified members browse
offers posted by admins, organized by the association's 11 programmes
(« منظومات »): transport, Sayidati, santé, sport, Maritza, Andias, équipement
habitat, ASS Travel, Rijal, Académie Tamayuz, matériaux habitat.

## Decisions Log

| Topic          | Decision                                                                 |
| -------------- | ------------------------------------------------------------------------ |
| Backend        | Node.js + Hono (monolith: serves JSON API + static frontend)             |
| Database       | SQLite via better-sqlite3 (file: `data/app.db`)                          |
| Frontend       | Vanilla JS (ES modules) + plain CSS, no build step                       |
| Auth           | Email/password, DB sessions, httpOnly SameSite=Lax cookie                |
| Verification   | Invite codes: admin-generated, single-use, optional expiry. A valid code makes the account active immediately — the code IS the admin verification |
| Images         | Server disk (`uploads/`), resized to 1200px JPEG with sharp              |
| Language       | French UI; Arabic programme/org names shown alongside (from the artwork) |
| Brand palette  | From `public/img/LOGO.png`: blue `#3873C4`, orange `#DC622B`, green `#629C35` |
| Categories     | The 11 association programmes, artwork in `public/img/categories/`       |
| MVP features   | Categories, auto-expire by end date, featured/pinned, member favorites   |
| Hosting        | Render.com free tier (Phase 5). GitHub-connected service, HTTPS auto. SQLite persists on disk — low traffic only. Env vars (`NODE_ENV=production`) set in Render dashboard; secrets stay out of the repo via `.gitignore` |

## Roles & Permissions

| Role   | Can do                                                                  |
| ------ | ----------------------------------------------------------------------- |
| Guest  | Landing, register, login                                                |
| Member | Browse/search promotions, view details, favorites, account              |
| Admin  | Everything + promotion CRUD, invite codes, user management (disable)    |

## Features

### MVP
- **Auth**: register with invite code, login/logout, sessions, `/api/me`
- **Invite codes**: generate (single-use, optional expiry, note), list, revoke — CLI for now, admin UI in Phase 2
- **Promotions** (admin CRUD): title, description, multiple images, external link, phone, location, category, start/end dates, status (draft/active/archived), featured flag
- **Auto-expire**: promotions past `ends_at` are hidden from members, visible to admin as "expirée"
- **Featured**: "À la une" section pinned at the top of the grid
- **Browsing**: card grid, search, filter by category, sort (newest / ending soon)
- **Favorites**: save/unsave promotions, "Mes favoris" page
- **Admin panel**: user list (search, filter, disable/enable), promotion manager, invite codes, categories

### v2 (later)
- Email notifications (new promo, account events)
- Dark mode, promotion view counters, reporting/moderation, pagination/infinite scroll

## Sitemap & UX Flows

- Public: `/` landing (logo + programmes) → `/login.html`, `/register.html`
- Member: `/promotions.html` (grid + filters) → `/promotion.html?id=` (detail) → `/favorites.html` → `/account.html`
- Admin: `/admin/promotions.html`, `/admin/categories.html`, `/admin/invites.html`, `/admin/users.html`

UX principles:
- Mobile-first, card-based grid, one primary action per screen
- Clear statuses everywhere: active/expired/draft badges; disabled-account message on login
- Forms with inline French validation errors, toasts for feedback, friendly empty states
- Detail page ends with the action: "Voir l'offre" + "Appeler" + map link

## Design System

- Cool light background + white surfaces; logo palette: blue `#3873C4` (primary), orange `#DC622B` (accent/CTA), green `#629C35` (success); system font stack, Arabic names in RTL spans
- CSS custom properties as design tokens (colors, spacing, radius, shadows) in `public/css/style.css`
- Components: button (primary/ghost/danger), card, field (label + input + error), badge, toast, nav, table
- Responsive: 1 col mobile → 2–3 tablet → 4 desktop
- Accessibility: semantic HTML, visible focus states, contrast, alt text

## Architecture

```
Browser (vanilla JS + CSS, multi-page app)
   │  fetch /api/*
Node.js + Hono (single process, server.js)
   ├── /api/auth/*     register / login / logout / me
   ├── /api/admin/*    users, invites, promotions (Phase 2)
   ├── /api/promotions/*  member browsing (Phase 3)
   └── /*              static files from public/
SQLite (better-sqlite3, WAL) → data/app.db
Uploads → uploads/ (Phase 2)
```

- Middleware chain: `loadUser` (session → `c.get('user')`) → `requireAuth` → `requireAdmin`
- Validation: zod on every input, French error messages
- Rate limiting: in-memory limiter on auth endpoints
- All timestamps stored UTC as `YYYY-MM-DD HH:MM:SS` (SQLite `datetime()` format);
  JS parses them by appending `Z` (see `parseDbDate` in `public/js/ui.js`)

## Data Model

```
users            id, name, email (unique, lowercase), password_hash (scrypt salt:hash),
                 role (member|admin), status (active|disabled), created_at
sessions         id (random hex), user_id, expires_at, created_at
invite_codes     id, code_hash (sha256 of normalized code), note, created_by,
                 used_by, used_at, expires_at, created_at
categories       id, name, slug (unique), name_ar, description, image, sort_order
promotions       id, title, description, link, phone, location, category_id,
                 starts_at, ends_at, status (draft|active|archived), featured,
                 created_by, created_at, updated_at
promotion_images id, promotion_id, filename, sort_order
favorites        user_id + promotion_id (PK), created_at
```

Notes:
- Invite codes are stored hashed; the plaintext code is shown once at generation.
  Single-use is enforced by a partial unique index on `used_by` + guarded UPDATE.
- Password hashing: Node built-in `scrypt` (no external dependency).

## API

```
POST /api/auth/register     { name, email, password, inviteCode } → 201 { user }
POST /api/auth/login        { email, password }                   → 200 { user }
POST /api/auth/logout                                            → 200 { ok }
GET  /api/auth/me                                               → 200 { user | null }

GET    /api/admin/users?status=&q=          (admin) → { users: [...] }
PATCH  /api/admin/users/:id  { status }     (admin) → { user }       # disable/enable
POST   /api/admin/invites   { note?, expiresAt? }  (admin)
GET    /api/admin/invites                  (admin)
DELETE /api/admin/invites/:id              (admin, unused only)

GET    /api/categories                     → { categories } (public)
POST/PATCH/DELETE /api/admin/categories[/:id]  (admin, multipart image optional)

GET    /api/promotions?q=&category=&sort=newest|ending   (member)
GET    /api/promotions/:id                 (member; admin sees any status)
GET    /api/admin/promotions?q=            (admin, all statuses + computed_status)
POST/PATCH/DELETE /api/admin/promotions[/:id]
POST   /api/admin/promotions/:id/images    (admin, multipart, ≤6 files)
DELETE /api/admin/promotions/:id/images/:imageId

GET    /api/favorites                      (member)
POST   /api/favorites/:id                  (member)
DELETE /api/favorites/:id                  (member)
```

Error shape: `{ error: { code, message, details? } }`

## Security

- scrypt password hashing with per-user salt, `timingSafeEqual` comparison
- httpOnly, SameSite=Lax cookies (Secure flag in production) — CSRF mitigated by SameSite + JSON API
- Rate limiting on `/api/auth/*` (in-memory, per IP)
- Parameterized SQL only; zod validation everywhere; user content never rendered via innerHTML
- Admin checks enforced server-side on every `/api/admin/*` route
- Uploads (Phase 2): image type allowlist, size limit, random filenames, sharp resizing
- HTTPS via reverse proxy in production; secrets in `.env`

## Roadmap

1. **Phase 0 — Foundation** ✅ repo, Hono skeleton, SQLite schema, design tokens, base CSS
2. **Phase 1 — Auth** ✅ register with invite code, login/logout, sessions, role middleware, admin user management
3. **Phase 2 — Admin core** ✅ invite codes UI, promotion CRUD + image upload (sharp), categories/programmes
4. **Phase 3 — Member experience** ✅ grid, search/filter/sort, detail page, favorites
5. **Phase 4 — Polish** ✅ empty/loading/error states, responsive, seed data (`npm run seed:demo`), rebrand AOS-MIC (logo palette + programmes artwork)
6. **Phase 5 — Launch**: hosting recommendation (Render), HTTPS, auto-bootstrap (admin from env + `content/promotions.json`), CLI content scripts (`content:add`, `content:sync`)
7. **v2**: email notifications, dark mode, view counters

## Run It

```bash
npm install
cp .env.example .env            # facultatif : ADMIN_EMAIL / ADMIN_PASSWORD / NODE_ENV
npm run dev                     # http://localhost:3000 — premier démarrage : admin + content/promotions.json chargés automatiquement
npm run seed -- --email admin@example.com --password "changeme123" --name "Admin"
npm run content:add -- --title "Offre" --category travel --image photo.jpg --ends 2027-12-31
npm run content:sync            # resynchronise content/promotions.json vers la base
npm run invite -- --note "pour Karim"   # generate another invite code
```

Le démarrage crée l'admin depuis `ADMIN_EMAIL`/`ADMIN_PASSWORD` (ou `npm run seed`) et imprime un code d'invitation. Le contenu suivi dans `content/` est chargé automatiquement quand la base est vide, donc un simple push vers GitHub le déploie.
