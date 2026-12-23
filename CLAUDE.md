# CLAUDE.md — Forever (לעולם) Memorial App

This file is automatically loaded by Claude Code at the start of every session.

## What This App Is

A memorial website where families create tribute pages for loved ones. Features: life story, photo galleries, eulogies, and community memory submissions (with owner moderation). Full English/Hebrew i18n with RTL layout.

## Definition of Done

Before considering any issue or task complete, always:

1. **Tests** – Evaluate whether the changes require new or updated unit or e2e tests. If so, write them. Do not close out a task without test coverage for new behavior.

2. **CLAUDE.md** – Check if the changes affect how this project should be worked on (setup steps, conventions, architecture decisions). If so, update this file.

3. **README.md** – Check if the changes affect user-facing behavior, configuration, installation, or usage. If so, update the README to reflect the current state.

## Tech Stack

| | |
|--|--|
| Framework | Next.js 16, App Router, React 19 |
| Language | TypeScript |
| Database | PostgreSQL 16 + Prisma 7 (driver adapter) |
| Auth | Auth.js v5 beta (`next-auth@beta`) — JWT strategy |
| Storage | S3-compatible (AWS S3 / MinIO locally) |
| Email | Nodemailer SMTP (`src/lib/email.ts`) |
| Styling | Tailwind CSS v4 (CSS-based config via `@theme inline` in `globals.css`) |
| i18n | next-intl v4 — locales: `en`, `he` (default: `en`) |
| PDF | pdfkit — server-side PDF generation (yahrzeit calendar + QR poster); must be in `serverExternalPackages` in `next.config.ts` |

## Critical Prisma 7 Facts

Prisma 7 requires a **driver adapter** — there is no `datasourceUrl` on the constructor.

```ts
// src/lib/prisma.ts — the only correct way to instantiate
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const adapter = new PrismaPg(pool);
new PrismaClient({ adapter });
```

- Generated client is at `src/generated/prisma/` — import as `@/generated/prisma/client`
- Enums import from `@/generated/prisma/enums`
- `schema.prisma` has NO `url = env(...)` in datasource — DB URL lives only in `prisma.config.ts` (used for migrations) and at runtime via the pool
- Run migrations: `npx prisma migrate dev`
- **Never** use `new PrismaClient({ datasourceUrl: ... })`

## Auth.js v5 Facts

- Config in `src/lib/auth.ts` — exports `{ handlers, auth, signIn, signOut }`
- JWT strategy — token includes `id`, `role`, `disabled`, `checkedAt`
- `checkedAt`: re-checks `disabled`/`role` from DB every 5 minutes (ban enforcement); ends the session if the user was deleted
- Providers: Google OAuth + Nodemailer magic link
- `ADMIN_EMAIL` env var: users with matching emails are auto-promoted to `ADMIN` on sign-in; supports comma-separated list (e.g. `"a@x.com,b@x.com"`)
- Pages: `signIn` → `/auth/signin` (locale-prefixed at runtime by next-intl)

## Middleware / Proxy

**The file is `src/proxy.ts`, not `middleware.ts`** (Next.js 16 renamed it).

Auth protection logic:
1. If path has **no locale prefix** (e.g. `/dashboard` from a NextAuth post-login redirect) → pass straight to i18n middleware, don't auth-check yet
2. If path has locale prefix and is under `/dashboard` → call `getToken()` with `secureCookie: isSecure` (critical for production HTTPS where cookie is `__Secure-authjs.session-token`)
3. `getToken()` **cannot** import Prisma — Edge Runtime only

```ts
// Always pass secureCookie based on protocol, not NODE_ENV
const isSecure = request.nextUrl.protocol === "https:";
const token = await getToken({ req, secret: process.env.AUTH_SECRET, secureCookie: isSecure });
```

## i18n Routing

- All pages live under `src/app/[locale]/`
- URLs: `/en/dashboard`, `/he/memorial/[slug]`, etc.
- **Always use `@/i18n/navigation`** for `Link`, `useRouter`, `redirect` — never `next/link` or `next/navigation` directly inside locale pages/components, or non-default locales will break
- Translation files: `src/messages/en.json` and `src/messages/he.json`
- Namespaces match component names (e.g. `"Memorial"`, `"Dashboard"`, `"Admin"`)
- Server components: `getTranslations("Namespace")` | Client components: `useTranslations("Namespace")`
- Adding a new translated string: add the key to **both** `en.json` and `he.json`

## File Structure

```
src/
├── app/
│   ├── [locale]/
│   │   ├── auth/signin/        # Sign-in page (magic link + Google)
│   │   ├── dashboard/          # User dashboard (profile, memorials, reviews)
│   │   │   ├── admin/          # Admin panel (memorials + users management)
│   │   │   └── create/         # Create memorial wizard
│   │   ├── feed/               # Feed page — authenticated home; redirected from `/` for logged-in users
│   │   ├── memorial/[slug]/    # Public memorial page
│   │   │   └── edit/           # Edit memorial (owner only)
│   │   ├── about/              # About page (links to /contact)
│   │   ├── contact/            # Contact form page (strings in "About" namespace)
│   │   ├── search/             # Search results
│   │   ├── error.tsx           # Locale-scoped error boundary
│   │   └── not-found.tsx       # 404 page
│   ├── api/
│   │   ├── admin/              # Admin-only endpoints (require ADMIN role)
│   │   ├── eulogies/extract-text/ # POST — extract text from .docx upload (mammoth)
│   │   ├── feed/
│   │   │   ├── activity/       # GET — recent ACCEPTED memories from owned/followed pages (auth required)
│   │   │   └── legacy-pages/   # GET — owned/followed legacy pages sorted by updatedAt (auth required)
│   │   ├── memorials/[id]/     # Memorial CRUD + albums/images/eulogies/memories/yahrzeit/links/follow
│   │   ├── contact/            # POST — contact form (rate-limited, Turnstile CAPTCHA + honeypot)
│   │   ├── search/             # Fuzzy search (pg_trgm, word_similarity)
│   │   ├── user/               # Profile update, submissions, follows, account delete
│   │   └── health/             # GET /api/health → DB ping
│   ├── global-error.tsx        # Root error boundary (inline styles only)
│   └── globals.css             # Tailwind @theme, custom CSS, scrollbar-hide
├── components/
│   ├── ui/                     # Button, Card, SearchBar, Toast, MemorialCard, SectionHeading
│   ├── memorial/               # GalleryView, Lightbox, ScrollableRow, EulogyList, YahrzeitCalendar, etc.
│   └── DisableBodyDrop.tsx     # Prevents browser navigation on accidental file drop (in layout)
├── generated/prisma/           # Prisma generated output (don't edit manually)
├── i18n/
│   ├── routing.ts              # defineRouting({ locales, defaultLocale })
│   └── navigation.ts           # Re-exports Link, useRouter, redirect with locale support
├── lib/
│   ├── auth.ts                 # NextAuth config
│   ├── prisma.ts               # Prisma client singleton (driver adapter)
│   ├── email.ts                # sendNotification() + 4 email templates
│   ├── hebrewDate.ts           # getHebrewDeathDate() — Gregorian → Hebrew calendar string
│   ├── yahrzeit.ts             # getYahrzeitDates() — next N yahrzeit anniversaries (skips past dates)
│   ├── s3.ts / s3-helpers.ts   # S3 presigned URL helpers
│   ├── rate-limit.ts           # In-memory sliding-window rate limiter
│   ├── admin.ts                # requireAdmin() helper for API routes
│   ├── slug.ts                 # Slug generation for memorial URLs
│   ├── videos.ts               # Site videos per locale (home intro, how-to-share clip); files in public/videos/, he uses the English films until Hebrew ones exist
│   ├── invite.ts               # Owner invite: link (no locale prefix, #share-memory), message text, WhatsApp/mailto URLs
│   ├── og-image.ts             # Link-preview image size + memorialOgImagePath()
│   └── upload.ts               # Upload orchestration
├── messages/
│   ├── en.json
│   └── he.json
└── proxy.ts                    # Middleware (auth guard + i18n)
```

## Design System

- **Theme**: "Warm & Intimate" — `warm-50` to `warm-900`, `gold-300` to `gold-600`
- **Fonts**: Lora (headings, `font-heading`), Source Sans 3 (body)
- **Color contrast note**: `warm-400` is `#8A7B6B` (darkened for WCAG AA)
- **Hero text sits on the tree photo** (home page and feed): `text-muted`/`warm-500` (`#6A6A6A`) and `gold-500` fail contrast there. Hero body text uses `warm-600` and "מדור לדור" uses `gold-700` (`#7A6044`). Each hero section has a `data-hero` attribute; `expectHeroContrast()` in `e2e/contrast.ts` measures its text against the darkest pixel behind it (used by `home.spec.ts` and `feed.spec.ts`). Re-run both after changing the hero image or colors, and use the helper for any new photo hero.
- Tailwind v4: config lives in `globals.css` as CSS variables under `@theme inline`, not `tailwind.config.js`
- Toast system: `<ToastProvider>` wraps layout; use `useToast()` hook in client components
- Loading skeletons exist for memorial, dashboard, and search pages (`loading.tsx` files)

## API Route Conventions

- Protected routes call `auth()` from `src/lib/auth.ts` (server-side, has Prisma access)
- Admin routes call `requireAdmin()` from `src/lib/admin.ts` — it checks role and `disabled` in the DB, not the JWT
- Rate limiting: `rateLimit({ key, limit, windowMs })` from `src/lib/rate-limit.ts` — in-memory, per-instance (fine for Vercel)
- Email notifications must use `after()`: `after(() => sendNotification(...))` — never call `sendNotification` bare (fire-and-forget without `after` is silently dropped on Vercel because the function freezes immediately after the response is returned)
- S3 uploads use presigned URLs: client requests URL → uploads directly → calls `/confirm` endpoint
- **Email templates**: always use `escapeHtml()` (defined in `email.ts`) for any user-supplied values interpolated into HTML — `memorialName`, `submitterName`, `returnMessage`, etc.
- **Reorder endpoints**: include the ownership relation in the Prisma `where` clause to prevent IDOR — e.g. `where: { id: albumId, memorialId: id }` for albums, `where: { id: imageId, album: { memorialId: id } }` for images. Wrap the `$transaction` in try/catch and return 403 on error.
- **S3 key validation in `/confirm` routes**: check the client-supplied `s3Key` with `isIssuedMediaKey(s3Key, prefix, imageId)` from `src/lib/s3-keys.ts` before writing it to the DB. Stored keys become presigned URLs and delete targets, so an unchecked key exposes the whole bucket.
- **Deleting media**: never delete rows that own media without cleaning up S3. Collect keys with `src/lib/media-cleanup.ts` *before* the DB delete (cascades remove the only record of them), then `after(() => deleteObjects(keys))`. `ownedObjectKeys(rows, prefix)` handles image variants vs. videos and skips keys outside the memorial.
- **Public memory data**: anything sent to anonymous visitors (API or client component props) must go through `toPublicMemory()` in `src/lib/memory-access.ts`. Hiding a withheld name in the component is not enough, because props are in the page source.
- **Adding media to a memory**: use `canAddMemoryMedia()`. Submitters may only add media while the memory is `PENDING` or `RETURNED`.
- **Disabled memorials**: every public `GET` under `/api/memorials/[id]` must return 404 when `memorial.disabled`.
- **Fetching user-supplied URLs**: use `fetchPublicHtml()` from `src/lib/safe-fetch.ts`, never `fetch()`. It blocks private addresses on every redirect hop and caps size and time.
- **Link previews (og:image)**: never put a presigned S3 URL in page metadata — they expire in an hour and preview crawlers (WhatsApp, iMessage, Facebook) cache them. Memorial pages point at `GET /api/memorials/[id]/og-image?v=<updatedAt>`, which converts the stored WebP photo to a 1200×630 JPEG with `sharp` (a direct dependency). `metadataBase` (from `AUTH_URL`) in `src/app/[locale]/layout.tsx` makes these URLs absolute.
- **Modals**: use `src/components/ui/Modal.tsx` (native `<dialog>`: Escape, focus trap, backdrop click). A dialog inherits styles from its DOM position, so it resets text alignment.
- **Inline JSON in `<script>`**: use `serializeJsonLd()` from `src/lib/sanitize.ts`, not bare `JSON.stringify`.
- **Media uploads**: allowed MIME types are split into `ALLOWED_IMAGE_TYPES` and `ALLOWED_VIDEO_TYPES` (combined as `ALLOWED_TYPES`) in `src/lib/s3-helpers.ts`; use `isVideoType(mimeType)` to branch logic. Image uploads get separate thumb + full presigned URLs. **Small videos** (≤ 50 MB) use a single presigned PUT URL. **Large videos** (> 50 MB, up to 500 MB) use S3 multipart upload via three endpoints: `POST /api/memorials/[id]/multipart-upload` (initiate + get part URLs), `.../multipart-upload/complete` (finalize with ETags), `.../multipart-upload/abort` (cleanup). Same pattern exists under `.../memories/[memoryId]/multipart-upload/`. Client-side orchestration is in `src/lib/upload.ts` (`uploadMultipartParts`). All uploads (images and videos) report progress via XHR `upload.onprogress` — pass `onProgress` callback to `uploadImage`/`uploadVideo`/`uploadMemoryImage`/`uploadMemoryVideo`. Update both MIME lists if adding new formats.
- **Auto-follow on memory submit**: `POST /api/memorials/[id]/memories` calls `prisma.memorialFollow.upsert` after creating the memory so the submitter's feed immediately shows activity on that page. Tests must mock `memorialFollow: { upsert: vi.fn() }` in the prisma mock.
- **Rich text (Life Story)**: the `lifeStory` field stores sanitized HTML. `sanitizeLifeStory()` (`src/lib/sanitize.ts`) strips everything except `p`, `br`, `strong`, `em`, `h2`, `h3`; it runs on create, on update, and again on read for older rows. Rendered in view mode via `RichTextContent` (`src/components/ui/RichTextContent.tsx`) with `dangerouslySetInnerHTML` (safe only because the server sanitizes it). Edited via `RichTextEditor` (`src/components/ui/RichTextEditor.tsx`) — Tiptap with Bold/Italic/H2/H3 toolbar. Legacy plain-text values are auto-detected (no `<` chars) and handled gracefully in both components.

## Error Handling & Sentry

All API route handlers are wrapped with `withHandler` from `src/lib/api-error.ts`:

```ts
export const GET = withHandler(async (request, { params }) => {
  // handler body
});
```

`withHandler` behaviour:
- `SyntaxError` (malformed JSON body) → 400 `{ error: "Invalid request body" }`
- Any other unhandled throw → `Sentry.captureException(err)` + 500 `{ error: "Internal server error" }`
- Skip `src/app/api/auth/[...nextauth]/route.ts` — managed by Auth.js

**Sentry setup files:**
- `sentry.server.config.ts` — server-side init (`SENTRY_DSN`)
- `sentry.edge.config.ts` — edge runtime init (`SENTRY_DSN`)
- `sentry.client.config.ts` — browser init (`NEXT_PUBLIC_SENTRY_DSN`)
- `src/instrumentation.ts` — **required** for `@sentry/nextjs@8+`; exports `register()` which dynamically imports the server/edge config based on `process.env.NEXT_RUNTIME`
- `src/app/global-error.tsx` — root error boundary; calls `Sentry.captureException(error)` in a `useEffect`
- `next.config.ts` — wraps config with `withSentryConfig(...)`

Sentry is disabled when `SENTRY_DSN` / `NEXT_PUBLIC_SENTRY_DSN` are unset (safe for local dev without credentials).

## Database Schema Summary

Models: `User`, `Account`, `Session`, `VerificationToken` (NextAuth), `Memorial`, `Album`, `Image`, `Eulogy`, `Memory`, `MemoryImage`, `MemorialLink`, `MemorialFollow`

Key relationships:
- `User` → owns many `Memorial`s, follows many via `MemorialFollow`
- `Memorial` → has `Album[]`, `Eulogy[]`, `Memory[]`, `MemorialLink[]`, `MemorialFollow[]`
- `Album` → has `Image[]`
- `Memory` → submitted by `User`, belongs to `Memorial`, has `MemoryImage[]`
- `Memory.status`: `PENDING | ACCEPTED | IGNORED | RETURNED`
- `MemorialLink` → belongs to `Memorial`; stores `url`, `title`, `description?`, `imageUrl?` (from OG scrape on save), `order`
- `MemorialFollow` → composite PK `(userId, memorialId)`; cascade-deletes when either `User` or `Memorial` is deleted

`MediaType` enum (`IMAGE | VIDEO`) is on both `Image` and `MemoryImage` with `@default(IMAGE)`. Storage differs by type:
- **IMAGE**: `s3Key` is a base key; thumbnail = `thumbKeyFromBase(s3Key)`, full = `fullKeyFromBase(s3Key)`
- **VIDEO**: `s3Key` is the direct file; `thumbUrl` and `url` are both the same presigned URL for that key; client-side Canvas resize is skipped; 500 MB limit (vs 15 MB for images); files > 50 MB use S3 multipart upload

All URL-generation code (API routes and the public memorial page server component) must check `mediaType` before calling `thumbKeyFromBase`/`fullKeyFromBase`.

Notable `Memorial` fields:
- `deathAfterSunset Boolean @default(false)` — when true, Hebrew date is calculated as the next day (sunset = start of next Jewish day). See `src/lib/hebrewDate.ts`.
- `projects String?` — free-text "Memorial projects & charities" section shown after Life Story on the public page.

Fuzzy search requires: `CREATE EXTENSION IF NOT EXISTS pg_trgm;` (run once per DB). Search uses `word_similarity(query, name) > 0.4` (not `similarity`) to avoid false positives from names that share a common prefix.

## Environment Variables

See `.env.example` for full docs. Required in production:

| Variable | Notes |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string (SSL handled by provider via connection string) |
| `AUTH_SECRET` | `openssl rand -base64 32` |
| `AUTH_URL` | Must match deployment domain exactly |
| `GOOGLE_CLIENT_ID/SECRET` | OAuth — optional if only using magic link |
| `EMAIL_SERVER` | SMTP connection string — required in prod, falls back to Mailhog locally |
| `FROM_EMAIL` | Sender address |
| `EMAIL_CUSTOM_HEADER` | Optional. Injects a single custom header into every outgoing email. Format: `"Header-Name: value"` (e.g. `"X-SES-CONFIGURATION-SET: smtp-logging"`) |
| `ADMIN_EMAIL` | Auto-promoted to ADMIN on sign-in; supports comma-separated list for multiple admins |
| `S3_BUCKET` | Upload bucket |
| `S3_ACCESS_KEY/SECRET` | AWS or MinIO credentials |
| `S3_REGION` | e.g. `us-east-1` |
| `S3_ENDPOINT` | Omit for real S3; set to MinIO URL locally |
| `CONTACT_EMAIL` | Receives contact form submissions (default: `leolamforever@gmail.com`) |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Optional Cloudflare Turnstile site key (contact form CAPTCHA) |
| `TURNSTILE_SECRET_KEY` | Optional Cloudflare Turnstile secret key |

## Testing

**Runner:** Vitest (node environment) — `vitest.config.ts` at the repo root.

```bash
npm test                  # single run (used in CI)
npm run test:watch        # watch mode during development
npm run test:coverage     # coverage report
```

**Test locations:**
- Pure lib functions → `src/lib/__tests__/*.test.ts`
- API route handlers → co-located `__tests__/route.test.ts` next to each `route.ts`

**Standard mock pattern for API route tests:**

```ts
vi.mock("@/lib/auth", () => ({ auth: vi.fn() }))
vi.mock("@/lib/prisma", () => ({ prisma: { memory: { findUnique: vi.fn(), update: vi.fn() } } }))
vi.mock("@/lib/admin", () => ({ isUserDisabled: vi.fn() }))
vi.mock("@/lib/email", () => ({ sendNotification: vi.fn(), /* template fns */ }))
vi.mock("@/lib/rate-limit", () => ({ rateLimit: vi.fn(), getClientIp: vi.fn() }))
```

Prisma methods have complex Prisma types — cast them with a local helper to call mock methods:

```ts
const m = (fn: unknown) => fn as ReturnType<typeof vi.fn>
m(prisma.memory.findUnique).mockResolvedValue(mockMemory)
```

Use `vi.resetAllMocks()` in `beforeEach` and re-establish happy-path defaults each test.

**CI:** `.github/workflows/ci.yml` runs `npm test` on every push and pull request. Set `test` as a required status check in GitHub branch protection to block merges on failure.

## E2E Testing

**Runner:** Playwright — `playwright.config.ts` at the repo root. Chromium only, `workers: 1` (sequential — tests share the same database).

```bash
npm run test:e2e          # run all E2E tests
npx playwright test e2e/memorial-page.spec.ts   # run one file
```

**Prerequisites:** Docker services running (`docker compose up -d`) and the dev server running (`npm run dev`) in a separate terminal. Playwright reuses an existing `:3000` server locally via `reuseExistingServer`. Global setup reads `DATABASE_URL` and `AUTH_SECRET` from the shell, not from `.env`, so load it first: `(set -a; . ./.env; set +a; npm run test:e2e)`.

**E2E spec files** (`e2e/`):
- `memorial-page.spec.ts` — public memorial page (unauthenticated)
- `signin.spec.ts` — sign-in page UI (unauthenticated)
- `create-memorial.spec.ts` — create memorial flow (authenticated)
- `submit-memory.spec.ts` — submit a memory (authenticated)
- `review-memory.spec.ts` — owner approves a pending memory (authenticated)
- `security.spec.ts` — XSS, withheld names and S3 cleanup, against the real app (authenticated; needs MinIO)
- `feed.spec.ts` — feed page: redirect from `/`, section headings, seeded memorial visible; unauthenticated redirect away
- `contact.spec.ts` — contact page (en + he): footer link opens the form; About links to it and has no form
- `share-memorial.spec.ts` — how-to-share clip modal, owner's Invite others panel (message, WhatsApp/email links, copy), og:image is permanent and serves a JPEG
- `home.spec.ts` — home page intro film (en + he): placed after "How it works", has controls, no autoplay, video and poster load

**Auth in E2E:** `e2e/global-setup.ts` seeds a test user + memorial + pending memory via raw SQL, then mints a JWT cookie using `encode` from `@auth/core/jwt` with `salt: "authjs.session-token"` (the HTTP dev cookie name). The cookie is saved to `e2e/.auth/user.json` (gitignored) and loaded by Playwright's `storageState`. For tests that must be unauthenticated, add at the top of the file:

```ts
test.use({ storageState: { cookies: [], origins: [] } });
```

**Test data constants** (IDs, slug, name): `e2e/test-ids.ts` — imported by setup, teardown, and spec files.

**DB access in `e2e/`:** Use raw `pg.Pool` SQL — **do not import the Prisma client** in `globalSetup`/`globalTeardown`. Playwright loads these files in a Node.js context where the generated Prisma client (an ES module) causes an `exports is not defined` error. Table names: `users`, `memorials`, `memories`. camelCase column names require quoting in SQL (e.g. `"ownerId"`, `"updatedAt"`).

**CI:** `.github/workflows/e2e.yml` runs only on push to `main` and `workflow_dispatch` (not on every PR). It starts Docker services, waits for Postgres, runs `prisma migrate deploy`, then `npm run test:e2e`. The Playwright report is uploaded as an artifact on failure.

## Local Development

```bash
docker compose up -d       # Postgres :5433, MinIO :9000/:9001, Mailhog :1025/:8025
cp .env.example .env       # defaults work out of the box
npx prisma migrate dev
npm run dev
```

| Service | URL | Credentials |
|---|---|---|
| App | http://localhost:3000 | — |
| MinIO Console | http://localhost:9001 | minioadmin / minioadmin |
| Mailhog (email UI) | http://localhost:8025 | — |

## Deployment (Vercel)

- `postinstall` script runs `prisma generate` automatically during build
- `npm run build` in `package.json` is: `prisma migrate deploy && prisma generate && next build`
- No SSL config needed in `prisma.ts` — managed Postgres providers embed SSL in the connection string
- `EMAIL_SERVER` must be set (no Mailhog fallback in production)
- Health check: `GET /api/health`

## Known Gotchas

1. **`proxy.ts` not `middleware.ts`** — Next.js 16 uses `proxy.ts` as the middleware filename
2. **Custom cookie name** — This app uses `forever.authjs.session-token` instead of the Auth.js default `authjs.session-token`. Reason: cookies are domain-scoped not port-scoped, so two Next.js apps on the same host collide. Configured in `src/lib/auth.ts` (cookies.sessionToken.name = `SESSION_COOKIE_NAME`); `getToken()` in `src/proxy.ts` passes `cookieName: "forever.authjs.session-token"` explicitly; `e2e/global-setup.ts` uses it as both `name` and `salt` (Auth.js uses the cookie name as the HKDF salt for key derivation — salt must always match). `secure` is set to `process.env.NODE_ENV === "production"` in the cookie options.
3. **No locale prefix on NextAuth redirects** — After login, NextAuth redirects to e.g. `/dashboard` (bare). The proxy must pass these to i18n middleware first, not auth-check them
4. **Prisma in Edge Runtime** — `src/lib/prisma.ts` cannot be imported in `proxy.ts` (Edge Runtime). Use `getToken()` for lightweight auth checks there
5. **`@/i18n/navigation` not `next/link`** — Using `next/link` directly breaks locale-aware navigation for non-default locales
6. **Prisma 7 import paths** — Client: `@/generated/prisma/client`, Enums: `@/generated/prisma/enums`
7. **Rate limiter is per-instance** — In-memory, so limits apply per Vercel function instance, not globally. Acceptable for the current scale
8. **pdfkit font paths break when bundled** — `pdfkit` must be listed in `serverExternalPackages` in `next.config.ts` (alongside `pg`). Without this, Next.js bundles it and the built-in Helvetica `.afm` font files cannot be found at runtime (`ENOENT: .../pdfkit/js/data/Helvetica.afm`)
8b. **mammoth pulls in jsdom (ESM-only)** — `mammoth` must be listed in `serverExternalPackages`. Its `jsdom` dependency uses ESM-only packages (`@exodus/bytes`) that cause `ERR_REQUIRE_ESM` when bundled. Current `serverExternalPackages`: `["pg", "pdfkit", "mammoth"]`. **Do not use `isomorphic-dompurify`** for the same reason — it also depends on jsdom v28+. Use `sanitize-html` instead (pure CJS, no jsdom). Life story sanitization lives in `src/lib/sanitize.ts`.
9. **pdfkit Hebrew: use static TTF, not variable** — The `google/fonts` GitHub repo only ships the variable font (`NotoSansHebrew[wdth,wght].ttf`). Variable fonts cause garbled glyph rendering in pdfkit/fontkit. Download the static Bold weight from `googlefonts/noto-fonts` instead: `https://github.com/googlefonts/noto-fonts/raw/main/hinted/ttf/NotoSansHebrew/NotoSansHebrew-Bold.ttf`. Stored at `public/fonts/NotoSansHebrew-Bold.ttf`.
10. **pdfkit Hebrew: pass `features: []` to fix multi-word BiDi** — pdfkit's `layout()` splits text at spaces and processes each chunk through fontkit's BiDi separately. For multi-word Hebrew text this leaves words in LTR order (wrong). Fix: pass `features: []` as a text option — this truthy value triggers the `layoutRun` code path which passes the entire string to fontkit at once, giving the BiDi algorithm full context. Applies to all Hebrew `doc.text()` calls.
11. **pdfkit font is not reset between text calls** — Always set `.font("Helvetica")` (or whichever font) explicitly before each text call. After rendering Hebrew with `NotoHebrew`, the next call still uses `NotoHebrew` — which has no Latin glyphs, producing squares for URLs and other Latin text.
12. **pdfkit: NotoSansHebrew-Bold has no Latin glyphs** — It is a Hebrew-only font. Never pass mixed Hebrew+Latin strings to it. Split bilingual text into separate `doc.text()` calls: one with `NotoHebrew` for the Hebrew portion, one with `Helvetica` for the Latin portion.
13. **`sendNotification` must be wrapped in `after()`** — On Vercel (and any serverless platform), a bare `sendNotification(...)` call after the response is returned will be silently dropped because the function freezes immediately. Always use `after(() => sendNotification(...))` imported from `next/server`. `after()` is stable since Next.js 15.1.
14. **`vi.mocked(auth).mockResolvedValue(null as never)` in tests** — `auth` from next-auth v5 is overloaded; TypeScript resolves the `NextMiddleware` overload and rejects `null`. Use `as never` for both `null` and session objects: `mockResolvedValue(null as never)` / `mockResolvedValue(makeSession(id) as never)`.
15. **`overflow-x-clip` not `overflow-x-hidden` on `<main>`** — The layout uses `overflow-x-clip` to prevent horizontal scroll on mobile. Do **not** change this to `overflow-x-hidden` — `hidden` creates a new scroll container which breaks `sticky` positioning (e.g. the sticky save button on the edit memorial page).
16. **`nodemailer` is ahead of next-auth's peer range** — next-auth beta.32 declares nodemailer 7/8, but those have address-parsing vulnerabilities reachable from the sign-in form, so `package.json` uses v10 with an `overrides` entry. After upgrading either package, test a real magic-link sign-in through Mailhog.
17. **Node 22.12+ is required** — `sanitize-html` 2.18+ needs it (`engines` in `package.json`; CI uses Node 22).
