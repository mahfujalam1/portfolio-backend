# Portfolio Backend

Express + MongoDB API that powers the portfolio website and dashboard.

## Setup

```bash
cp .env.example .env   # fill in DB_URL, JWT_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD
npm install
npm run dev            # development
npm run build          # compile to dist/ (run before deploying to Vercel)
```

On start the server makes sure an admin exists (see `ADMIN_EMAIL` / `ADMIN_PASSWORD`).
If the database has exactly one old dashboard user, it is promoted to admin automatically.
Old plain-text passwords are converted to bcrypt hashes on the first successful login.

## API (`/api/v1`)

Public (website) — everything else needs `Authorization: Bearer <token>`:

| Method | Path | Purpose |
|---|---|---|
| POST | `/auth/login` | dashboard login → `{ token, user }` |
| GET | `/site` | all website content in one request |
| GET | `/blog`, `/blog/:idOrSlug` | published blogs |
| POST | `/blog/:id/view` · `/like` · `/share` | reader interactions (counted per anonymous visitor) |
| GET/POST | `/blog/:id/comments` | read / post comments |
| POST | `/messages` | contact form |
| POST | `/analytics/track` | `pageview`, `cv_download`, `project_click`, `social_click` |

Admin:

| Path | Purpose |
|---|---|
| `/profile` (PUT) | hero, about, CV link, stats, languages, certifications, socials, SEO |
| `/project`, `/skills`, `/experience`, `/education`, `/extracurricular` | CRUD (+ `PATCH /reorder`) |
| `/blog` (POST/PATCH/DELETE) | blog management (drafts, featured, slug) |
| `/comments` | moderate comments |
| `/messages` | contact inbox |
| `/analytics/summary?days=30&tz=Asia/Dhaka` | visitors, page views, blog views, CV downloads, referrers, devices… |
| `/admin/seed` | import the default website content |
| `/auth/me`, `/auth/change-password`, `/auth/account` | account |

## Recruiter / company detection

- `?ref=<slug>` links (create them in the dashboard → Tracking links) tie a visit to a company.
- Each new visitor IP is looked up on ipinfo.io (cached 30 days) and classified as company / ISP / cloud / university.
- Optional env: `IPINFO_TOKEN`, `IP_LOOKUP=off`, `IP_RETENTION_DAYS` (default 90).
