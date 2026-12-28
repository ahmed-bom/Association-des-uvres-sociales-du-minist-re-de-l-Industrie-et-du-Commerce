# AOS-MIC

Private member area for the **Association des Œuvres Sociales du Ministère de l'Industrie et du Commerce**.

Members browse, search and favorite association promotions and offers. Admins create and manage promotions with image uploads. Access is invite-only: admins generate single-use invite codes.

## Features

- Invite-code registration (codes are single-use, optional expiry)
- Admin promotion CRUD with server-side image resizing (sharp)
- Member browsing, search, and favorites
- The 11 association programmes, with French UI and Arabic names
- Auto-expiry of promotions by end date; featured/pinned offers
- Auto-bootstrap on a fresh database: admin account from env vars + offers loaded from `content/promotions.json`

## Tech Stack

- **Backend**: [Hono](https://hono.dev) on Node.js (`@hono/node-server`), ES modules
- **Database**: SQLite via `better-sqlite3` (`data/app.db`)
- **Frontend**: vanilla JS/CSS, no build step (served from `public/`)
- **Images**: `sharp` resizes uploads to 1200px JPEG, stored in `uploads/`

## Getting Started

```bash
npm install
cp .env.example .env      # set ADMIN_EMAIL / ADMIN_PASSWORD (+ PORT, NODE_ENV)
npm run dev               # http://localhost:3000
```

On first start with an empty database, the server automatically creates the admin account from `ADMIN_EMAIL`/`ADMIN_PASSWORD` (and prints an invite code), then loads the offers from `content/promotions.json`.

You can also create the admin manually:

```bash
npm run seed -- --email admin@example.com --password "motdepasse" --name "Admin"
```

## Scripts

| Command               | Description                                              |
| --------------------- | -------------------------------------------------------- |
| `npm start`           | Start the server                                         |
| `npm run dev`         | Start with file-watching                                 |
| `npm run seed`        | Create an admin account (args or `ADMIN_*` env vars)     |
| `npm run content:add` | Add/update an offer with images and sync to the database |
| `npm run content:sync`| Sync `content/promotions.json` into the database         |
| `npm run invite`      | Generate an invite code                                  |

## Adding offers from the command line

`content/` is tracked in git: `content/promotions.json` (offers) and `content/images/` (pictures). The server loads it automatically when the database is empty, so pushing to GitHub deploys the content too.

```bash
npm run content:add -- \
  --title "Assurance voyage — -20 % pour les adhérents" \
  --category travel \
  --description "Offre négociée auprès de notre partenaire..." \
  --image ./photos/assurance.jpg \
  --image ./photos/assurance-2.jpg \
  --link https://partenaire.ma \
  --phone "+212 5 00 00 00 00" \
  --location "Casablanca" \
  --ends 2027-12-31 \
  --featured
```

- `--category` takes a programme slug (`travel`, `sante`, `sport`, `equipement-habitat`, `sayidati`, `maritza`, `andias`, `rijal`, `tamayuz`, `materiaux-habitat`, `transport-durable`).
- Images are copied into `content/images/`, resized and stored on load. `--image` can be repeated; `/img/...` paths reference existing public artwork.
- Running the command again with the same `--title` updates the existing offer.
- To publish: commit `content/` and push — Render redeploys and the fresh database loads it automatically. `npm run content:sync` pushes local JSON changes into an already-populated local database.

## Environment Variables

Set in `.env` (gitignored — never committed) or in the Render dashboard:

| Variable         | Description                                                   |
| ---------------- | ------------------------------------------------------------- |
| `PORT`           | HTTP port (Render sets this automatically)                    |
| `NODE_ENV`       | `development` or `production`                                 |
| `ADMIN_EMAIL`    | Admin email created on first boot when no admin exists         |
| `ADMIN_PASSWORD` | Admin password (min. 8 chars) — keep out of git               |
| `ADMIN_NAME`     | Admin display name (default `Admin`)                          |

Admin passwords are stored hashed in the database — never commit `.env`.

## Deployment

Deployed on **Render.com** (free tier) as a Node service connected to this repo:

- Build: `npm install`
- Start: `npm start`
- Set `NODE_ENV=production`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME` in the Render dashboard (Environment tab)
- Offers load automatically from `content/promotions.json` on every fresh deploy
- SQLite data lives in `data/` on disk; free-tier disk is ephemeral, so treat the deployment as a demo/preview

## Project Structure

```
server.js        # Hono app entry: routes, static serving, uploads, bootstrap
src/routes/      # API routes (auth, admin, promotions)
src/middleware/  # auth, rate limiting
src/services/    # invites, promotions, uploads, content
src/bootstrap.js # auto admin + content loading on first boot
content/         # tracked offers (promotions.json) and images
public/          # static frontend (HTML/CSS/JS)
scripts/         # seed, content and invite tools
data/            # SQLite database (gitignored)
uploads/         # processed images (gitignored)
```
