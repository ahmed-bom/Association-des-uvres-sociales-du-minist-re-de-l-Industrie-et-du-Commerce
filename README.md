# AOS-MIC

Private member area for the **Association des Œuvres Sociales du Ministère de l'Industrie et du Commerce**.

Members browse, search and favorite association promotions and offers. Admins create and manage promotions with image uploads. Access is invite-only: admins generate single-use invite codes.

## Features

- Invite-code registration (codes are single-use, optional expiry)
- Admin promotion CRUD with server-side image resizing (sharp)
- Member browsing, search, and favorites
- The 11 association programmes, with French UI and Arabic names
- Auto-expiry of promotions by end date; featured/pinned offers

## Tech Stack

- **Backend**: [Hono](https://hono.dev) on Node.js (`@hono/node-server`), ES modules
- **Database**: SQLite via `better-sqlite3` (`data/app.db`)
- **Frontend**: vanilla JS/CSS, no build step (served from `public/`)
- **Images**: `sharp` resizes uploads to 1200px JPEG, stored in `uploads/`

## Getting Started

```bash
npm install
cp .env.example .env      # PORT, NODE_ENV
npm run seed              # create the admin account
npm run seed:demo         # optional: demo offers
npm run dev               # http://localhost:3000
```

## Scripts

| Command            | Description                          |
| ------------------ | ------------------------------------ |
| `npm start`        | Start the server                     |
| `npm run dev`      | Start with file-watching             |
| `npm run seed`     | Create an admin account              |
| `npm run seed:demo`| Seed demo promotions                 |
| `npm run invite`   | Generate an invite code              |

## Environment Variables

Set in `.env` (gitignored — never committed):

| Variable   | Description                              |
| ---------- | ---------------------------------------- |
| `PORT`     | HTTP port (Render sets this automatically) |
| `NODE_ENV` | `development` or `production`            |

Admin credentials are created by the seed script (`npm run seed`) and stored hashed in the database — they are never in `.env` or the repo.

## Deployment

Deployed on **Render.com** (free tier) as a Node service connected to this repo:

- Build: `npm install`
- Start: `npm start`
- Set `NODE_ENV=production` in the Render dashboard (Environment tab)
- SQLite data lives in `data/` on disk; free-tier disk is ephemeral, so treat the deployment as a demo/preview

## Project Structure

```
server.js        # Hono app entry: routes, static serving, uploads
src/routes/      # API routes (auth, admin, promotions)
src/middleware/  # auth, rate limiting
src/services/    # invites, promotions, uploads
public/          # static frontend (HTML/CSS/JS)
scripts/         # seed and invite tools
data/            # SQLite database (gitignored)
uploads/         # promotion images (gitignored)
```