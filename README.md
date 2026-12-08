# Comet 2.0 - Comic Book Reader

A modern, offline-first comic book reader built with Next.js, featuring a beautiful reading experience with guided view, PWA support, and library management.

![Comet Comic Reader](https://via.placeholder.com/800x400?text=Comet+2.0)

## Features

- 📚 **Library Management** - Upload, organize, and browse your comic collection
- 📖 **Immersive Reader** - Guided view reading experience with smooth page transitions
- 📱 **PWA Support** - Install as a native app on desktop and mobile
- 🔄 **Offline First** - Works offline with IndexedDB caching
- ☁️ **Cloud Sync (Premium)** - Cross-device sync via S3/R2 with pre-signed URLs
- 💳 **Billing** - Stripe subscriptions with FREE/PREMIUM plans
- 🎨 **Beautiful UI** - Dark theme optimized for reading
- 🔍 **Metadata Enrichment** - Automatic comic information fetching from ComicVine
- 👥 **Social** - Friends, feed reactions, direct messages, reading clubs
- 🏆 **Gamification** - Badges, reading streaks, and statistics
- 🔐 **Authentication** - Secure accounts with NextAuth.js (credentials + OAuth)

## Tech Stack

- **Framework**: Next.js 16 (App Router)
- **Language**: TypeScript
- **Styling**: Tailwind CSS v4
- **Database**: PostgreSQL with Prisma ORM (SQLite supported for local development)
- **Auth**: NextAuth.js v5
- **State**: Zustand
- **Billing**: Stripe
- **Monitoring**: Sentry
- **Rate Limiting**: Upstash Redis
- **PWA**: @ducanh2912/next-pwa
- **Comic Parsing**: JSZip with Web Workers

## Getting Started

### Prerequisites

- Node.js 20.9+
- npm or yarn

### Installation

1. Clone the repository:
```bash
git clone https://github.com/yourusername/comet-2.0.git
cd comet-2.0
```

2. Install dependencies:
```bash
npm install
```

3. Set up the database:
```bash
npm run db:push
```

4. Start the development server:
```bash
npm run dev
```

5. Open [http://localhost:3100](http://localhost:3100) in your browser

### Environment Variables

Create a `.env.local` file with the following (see `.env.example` for the full list):

```env
# Database (PostgreSQL for production / shared dev; SQLite `file:./dev.db` for local dev)
DATABASE_URL="postgresql://user:password@host:5432/comet"
DIRECT_URL="postgresql://user:password@host:5432/comet"

# NextAuth
AUTH_SECRET="your-secret-key"
NEXTAUTH_URL="http://localhost:3100"

# External APIs
COMICVINE_API_KEY="your-comicvine-api-key"

# Email (password resets)
SMTP_HOST="smtp.example.com"
SMTP_PORT="587"
SMTP_USER="user@example.com"
SMTP_PASSWORD="your-smtp-password"
SMTP_FROM="\"Comet Reader\" <noreply@yourdomain.com>"

# Cloud Sync (S3/R2/B2 — required for production Cloud Sync)
AWS_ACCESS_KEY_ID="..."
AWS_SECRET_ACCESS_KEY="..."
AWS_ENDPOINT="https://your-account-id.r2.cloudflarestorage.com"
AWS_REGION="auto"
AWS_BUCKET_NAME="comet-comics"
```

The build automatically configures Prisma for PostgreSQL when `DATABASE_URL` is a
PostgreSQL connection string, otherwise it falls back to SQLite (running migrations
only for PostgreSQL — use `npm run db:push` to sync a local SQLite schema).

### Full production environment

Beyond the essentials above, production needs (all must be set in Vercel/your host,
none are committed):

```env
# OAuth providers (optional — provider is only shown when both ID and secret are set)
AUTH_GOOGLE_ID="..."          AUTH_GOOGLE_SECRET="..."
AUTH_DISCORD_ID="..."         AUTH_DISCORD_SECRET="..."
AUTH_GITHUB_ID="..."          AUTH_GITHUB_SECRET="..."

# Stripe billing (required for Premium checkout to work)
STRIPE_SECRET_KEY="sk_live_..."
STRIPE_WEBHOOK_SECRET="whsec_..."
STRIPE_PREMIUM_PRICE_ID="price_..."
STRIPE_PREMIUM_PRICE_ID_ANNUAL="price_..."

# Upstash Redis (rate limiting + caching; falls back to in-memory if unset)
UPSTASH_REDIS_REST_URL="https://..."
UPSTASH_REDIS_REST_TOKEN="..."

# Error tracking (Sentry)
NEXT_PUBLIC_SENTRY_DSN="https://..."

# Cloud sync — either AWS_* or STORAGE_* alias set (S3/R2/B2)
STORAGE_ACCESS_KEY_ID="..."
STORAGE_SECRET_ACCESS_KEY="..."
STORAGE_ENDPOINT="https://..."
STORAGE_REGION="auto"
STORAGE_BUCKET="comet-comics"
NEXT_PUBLIC_AWS_ENDPOINT="https://your-account-id.r2.cloudflarestorage.com"
```

- `npm run build` runs `scripts/prisma-provider-switch.js` + `prisma migrate deploy`
  first; a local build without a PostgreSQL `DATABASE_URL` rewrites the schema to
  SQLite — re-check `git status` after local builds.
- Health check: `GET /api/health` (public, pings the database).
- In development, uploads/downloads fall back to a local mock-S3 server on port
  `3101` (started automatically by `next.config.ts`) when the `AWS_*`/`STORAGE_*`
  keys are not configured.
- e2e tests run against a local server with `E2E_TEST_MODE=true` (auth bypass,
  see `src/lib/test-auth.ts`); this is never set in deployed environments.

## Project Structure

```
src/
├── app/                    # Next.js App Router
│   ├── (app)/             # Authenticated app routes
│   │   ├── library/       # Library / dashboard
│   │   ├── reader/        # Comic reader ([comicId])
│   │   ├── settings/      # Settings + achievements
│   │   └── onboarding/    # First-run flow
│   ├── (auth)/            # Login / register / password reset
│   ├── (admin)/           # Admin dashboard
│   ├── api/               # Route handlers (Vercel serverless functions)
│   ├── api-docs/          # OpenAPI viewer (swagger-ui)
│   └── pricing/           # Pricing / billing pages
├── components/            # React components
│   ├── atoms/            # Basic UI components
│   ├── molecules/        # Composite components
│   └── organisms/        # Complex components (Dashboard, ComicReader, …)
├── hooks/                # Custom React hooks
├── lib/                  # Shared utilities (auth, storage, sync, parser, …)
├── stores/               # Zustand stores
├── types/                # TypeScript types
├── workers/              # Web Workers (comic archive parsing)
└── test/                 # Vitest setup and API test helpers
prisma/                    # Prisma schema + migrations
scripts/                   # Prisma provider switch/migrate, mock S3, seeds
e2e/                       # Playwright end-to-end specs
```

## Supported Formats

- **CBZ** - Comic Book ZIP
- **CBR** - Comic Book RAR (via the bundled `unrar.wasm` extractor)
- **ZIP** - Standard ZIP archives

## Keyboard Shortcuts

- `Arrow Left/Right` - Previous/Next page
- `Space` - Next page
- `Home/End` - First/Last page
- `F` - Toggle fullscreen
- `Escape` - Exit fullscreen

## Development

### Building for Production

```bash
npm run build
npm start
```

### Quality Gates

```bash
npm run lint            # ESLint
npm run typecheck       # TypeScript (app code)
npm run typecheck:tests # TypeScript (e2e suite)
npm run test            # Vitest unit tests
npm run test:e2e        # Playwright end-to-end tests
```

### Database

```bash
npm run db:push    # Sync the Prisma schema to the database (SQLite local dev)
npx prisma studio  # Browse the database
```

`npm run db:push` preserves Prisma's data-loss warnings. Only use
`npm run db:push:force` after reviewing the proposed schema changes and backing up
the database; it explicitly accepts potentially destructive changes.

## CI/CD

The repository ships with GitHub Actions workflows:

- `ci.yml` — lint, typecheck (app + e2e), unit tests, e2e tests, production build, and a Prisma migration-drift check on every push/PR
- `prisma-baseline.yml` — Prisma baseline check
- `db-backup.yml` — scheduled PostgreSQL backups
- `lighthouse.yml` — performance budgets
- `security-audit.yml` — weekly dependency/security audit

Deployment is handled by Vercel's Git integration (`vercel.json`): every PR gets
a preview deployment, and merges to `master` go to production.

## Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## License

MIT License - see LICENSE file for details

## Acknowledgments

- [Next.js](https://nextjs.org)
- [Tailwind CSS](https://tailwindcss.com)
- [ComicVine API](https://comicvine.gamespot.com)
