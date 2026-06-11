# Personal Portfolio Website

A production-ready personal portfolio with a built-in, authenticated admin dashboard (CMS). Everything you see on the public site — projects, text, skills, images, sections, even whole sub-pages — is editable from `/admin`, and changes appear on the live site instantly.

## Stack

| Layer | Choice |
| --- | --- |
| Framework | Next.js 15 (App Router, React 19, TypeScript) |
| Styling | Tailwind CSS with CSS-variable theme tokens (dark/light) |
| Animation | Framer Motion |
| Validation | Zod (shared schemas between client forms and API routes) |
| Auth | Signed JWT session cookie (jose) + bcrypt password, edge middleware guard |
| Data | Lightweight JSON document store with atomic writes (`data/db.json`) |
| Media | Filesystem uploads (`data/uploads`) served via `/media/*` route with immutable caching |

## Quick start

```bash
npm install
cp .env.example .env   # then fill in AUTH_SECRET + admin credentials
npm run dev
```

- Public site: http://localhost:3000
- Admin dashboard: http://localhost:3000/admin
  - Dev default login (when no env is set): `admin@example.com` / `admin123`

On first run the database is seeded with sensible demo content (`src/lib/seed.ts`) so the site looks complete out of the box.

### Production credentials

```bash
openssl rand -base64 32                       # -> AUTH_SECRET
npm run hash-password -- "your-password"      # -> ADMIN_PASSWORD_HASH
```

Set `AUTH_SECRET`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD_HASH` in the environment. Without a configured password, logins are refused in production.

## Architecture

```
src/
├── middleware.ts                  # JWT guard for /admin/* and /api/admin/*
├── lib/
│   ├── schema.ts                  # Zod schemas + types (single source of truth)
│   ├── seed.ts                    # Default content for first boot
│   ├── db.ts                      # JSON store: atomic writes, serialized mutations
│   ├── data.ts                    # Cached reads (unstable_cache + tags) & mutations
│   ├── session.ts                 # Edge-safe JWT helpers (jose)
│   ├── auth.ts                    # bcrypt credential check, session lookup
│   └── rate-limit.ts              # Sliding-window limiter (login + contact)
├── app/
│   ├── (site)/                    # Public site: home, /p/[slug] custom pages
│   ├── admin/login                # Auth screen
│   ├── admin/(dashboard)/         # Overview, Projects, Media, Content, Pages, Messages
│   ├── api/auth/*                 # login / logout
│   ├── api/contact                # public contact form endpoint
│   ├── api/admin/*                # CRUD: projects, media, content, config, pages, messages
│   └── media/[...path]            # serves uploaded images from DATA_DIR
└── components/
    ├── site/                      # hero + skill orbit, gallery + modal, contact form…
    ├── admin/                     # managers for each dashboard section
    └── ui/                        # button, input, dialog, switch, toast, badge
```

### Instant updates

Reads go through `unstable_cache` with tags (`projects`, `media`, `content`, `config`, `pages`). Every admin mutation revalidates the tags it touched plus the site layout path, so the public pages re-render with fresh data on the next request — no rebuilds, no polling.

### Content model

- **Project**: title, slug, summary, Markdown case study, tags, tech stack, cover + gallery (media URLs), live/repo links, featured/published flags, sort order
- **MediaAsset**: generated filename, original name, URL, mime, size, alt text, sort order
- **TextBlock**: keyed rich-text snippets (hero headline, about body, contact blurb…)
- **SiteConfig**: identity, socials, hero roles, skills (name/level/category), homepage section toggles + order
- **CustomPage**: slug, title, Markdown content, live + nav visibility flags
- **ContactMessage**: contact form submissions with read state

### Security notes

- Admin routes are protected twice: edge middleware and a server-side session check in the dashboard layout.
- Login and contact endpoints are rate limited; the contact form carries a honeypot field.
- Uploads are restricted to raster image types with size limits, stored under generated names, and served with `nosniff` + a strict filename whitelist.
- Markdown is rendered through a small React-element renderer — no `dangerouslySetInnerHTML`.

## Deployment

Run on any Node host (`npm run build && npm start`). Set `DATA_DIR` to a persistent volume so the database and uploads survive restarts. Serverless platforms with ephemeral filesystems will need `lib/db.ts` swapped for a hosted store (the repository-style data layer in `lib/data.ts` keeps that change contained).
