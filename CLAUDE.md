# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Pawn Star Chess Log — a PWA for logging chess training sessions (tactics, games, studies, goals) with offline-first IndexedDB storage, optional Firebase cloud sync, and Lichess game auto-import. Built with React 19 + Vite. There is no traditional application database: all user data lives in the browser (IndexedDB) and syncs to Firebase Firestore. The Express server exists only for local dev and as a thin Lichess API proxy.

## Before reading or changing code

**Check the local checkout is current first.** The local clone drifts behind
`origin/main` regularly — work often lands upstream (via PRs merged from agent
branches) without being pulled down. Reviewing or editing a stale tree wastes a
whole session: you will describe code that no longer exists, "discover" that a
feature is missing when it shipped weeks ago, or write a fix on top of a file
someone else already rewrote.

```bash
git fetch origin && git status -sb   # is main behind? is the tree dirty?
git log --oneline HEAD..origin/main  # what landed that isn't here yet
```

If the branch is behind, pull before doing anything else, and say so. If the
answer to a question genuinely depends on upstream code you have not pulled, read
it with `git show origin/main:path/to/file` rather than answering from the stale
copy.

## Commands

```bash
npm run dev              # Dev server (port 5000 by default)
npm run build            # Vite client build + esbuild server bundle → dist/
npm run start            # Production server from dist/
npm test                 # Vitest unit tests
npm run test:watch       # Vitest watch mode
npx vitest run path/to/file.test.ts  # Run a single test file
npm run test:e2e         # Playwright E2E tests (tests/ directory)
npm run lint             # ESLint
npm run lint:fix         # ESLint with auto-fix
npm run format           # Prettier
npm run format:check     # Prettier check only
npm run type-check       # TypeScript type checking
npm run validate         # type-check + lint + test (run before PRs)
```

On macOS, **AirPlay Receiver squats on port 5000**, which is the dev server's
default. Playwright's `reuseExistingServer` sees AirTunes answering, assumes the
dev server is up, and every test then times out against a blank 403 page. Run
E2E on another port (`PORT=5178 npm run test:e2e`) or turn AirPlay Receiver off
in System Settings → General → AirDrop & Handoff.

Deployment is via **Vercel** (see `vercel.json`): `vite build` produces the static client
in `dist/public`, and all requests are rewritten to the serverless function at
`api/index.ts`. There is no `npm run deploy` script and no Firebase Hosting config.

## Architecture

### Directory Layout

- `client/src/` — React SPA (components, pages, hooks, lib); the real app and data layer
- `server/` — Express app for `npm run dev`/`npm run start` (Vite dev integration + a
  Lichess proxy). Its in-memory `MemStorage` CRUD routes are not used by the client.
- `api/index.ts` — Vercel serverless entry used in production; proxy-only (Lichess) + SPA fallback
- `shared/` — `schema.ts`: Drizzle (pg-core) table + Zod schemas used to derive shared
  TypeScript types and validation. Note: there is no live Postgres connection — Drizzle is
  used here for schema/type definitions only.
- `tests/` — Playwright E2E tests
- `public/` — PWA manifest, service worker, app icons

### Path Aliases

- `@/*` → `client/src/*`
- `@shared/*` → `shared/*`

### Tech Stack

- **Routing:** Wouter (lightweight SPA router)
- **State:** TanStack React Query for server state, React hooks for local state
- **UI:** shadcn/ui (Radix primitives) + Tailwind CSS + Lucide icons
- **Forms:** React Hook Form + Zod resolvers
- **Storage:** IndexedDB (via `idb`) for offline-first local data, Firebase Firestore for cloud sync
- **Auth:** Firebase Auth (Google sign-in)
- **Schema/types:** Drizzle (`pg-core`) + Zod in `shared/schema.ts` for type and validation
  definitions only — no live database is connected

### Data Flow

Sessions are validated through type-specific Zod schemas in `shared/schema.ts` (tacticsSessionSchema, gameSessionSchema, studySessionSchema, goalSessionSchema). The single `training_sessions` table uses discriminated fields based on session `type`. Each type schema omits fields belonging to other types via `buildOmit`.

Client storage operations are in `client/src/lib/storage/` (IndexedDB). Firebase sync logic is in `client/src/lib/firebase/`. The app works fully offline and syncs when connectivity is available.

### Cloud sync rules

Each of these is a bug that lost data or hid it. `docs/cloud-sync.md` explains how sync
resolves conflicts.

- **Never read the store, work out a new version, and write it back in separate steps.**
  A save made in between is lost. Use the helpers that do it safely: `reconcileSessions`,
  `reconcileOpeningRepertoires`, `applyCloudDailyGoals`, `updateSettings`. Callbacks passed
  to them must be synchronous and may run more than once.
- **Received data keeps the timestamp it came with.** Only an edit made on this device gets
  "now"; stamping a received copy makes it outrank real edits made elsewhere.
- **After sync writes to IndexedDB, refresh what shows it.** Queries stay fresh for 24 hours,
  so nothing re-reads by itself. For sessions call `refreshSessionScreens` in
  `sync-engine.ts`, and add new session-derived query keys to it.
- **Repertoires merge per move** (`opening-trainer/merge-copies.ts`). Code that changes the
  move tree must set `nodesUpdatedAt`; code that changes `disabled` must set
  `disabledChangedAt`. Without them another device's older copy can win.

### Key Patterns

- Unit tests are colocated: `foo.ts` → `foo.test.ts`
- Filenames use kebab-case; components/types use PascalCase; functions/variables use camelCase
- Lazy loading for non-critical pages (Activity, Info)
- Custom hooks in `client/src/hooks/` for cross-cutting concerns (auth, sync, goals, PWA)

### Error handling & data robustness

These are hard-won from a long debugging saga (a corrupt SRS stat made
`new Date(NaN).toISOString()` throw, and a silent `catch` hid it for days):

- **Fail loud, not silent.** Never `catch` and swallow (or only `console.log`) an
  error that represents a logic/runtime bug — surface it to the user or rethrow.
  Best-effort network/sync paths may log-and-continue, but always log _with context_.
- **Persisted/synced numbers are untrusted input.** `?? fallback` only guards
  `null`/`undefined`, **not `NaN`/`Infinity`**. Use `Number.isFinite` (see `finiteOr`
  / `sanitizeMoveStats` in `client/src/lib/opening-trainer/scheduler.ts`) before any
  arithmetic or date math on a value from IndexedDB, Firestore, `JSON.parse`, or a
  function param — `new Date(NaN).toISOString()` throws "Invalid time value".
- **Validate/heal on read at storage seams.** Normalise persisted records when
  loading so corruption can't propagate (e.g. `normalizeRepertoire` in
  `client/src/lib/storage/opening-repertoires.ts`).
- **Diagnostics-first when a bug isn't locally reproducible.** Make the failure
  self-report from the user's environment (surface the real error message) _before_
  shipping speculative fixes — that's what finally cracked the trainer bug.

## Conventions

- **Every pull request bumps the version and updates the changelog.** In the same PR:
  - bump `version` with `npm version <x.y.z> --no-git-tag-version`, which updates
    `package.json` and `package-lock.json` together. Use semver: patch for fixes, minor for new
    features or behaviour changes, major for breaking changes such as data a previous version
    can't read.
  - add a `## [x.y.z] - D Month YYYY` section to `CHANGELOG.md` just below
    `## [Unreleased]`, written for users in the style of the existing entries.
  - fetch `origin/main` first. If a PR merged since your branch started already took that
    version, rebase and take the next one. If an earlier PR shipped without a bump, include
    its changes in your entry.

- Conventional Commits preferred (e.g., `feat(tactics): add puzzles ratio`)
- Prettier: single quotes, semicolons, 100 char width, trailing commas
- TypeScript strict mode enabled
- When modifying `shared/schema.ts`, note migration/backward compatibility implications

## Chess Piece SVGs

The board uses inline SVG pieces from the **cburnett** set (MIT licence, lichess-org/lila).
**Never hand-write bezier paths for chess pieces** — they will look wrong.
Always fetch the canonical paths directly from the Lichess source:

```
https://raw.githubusercontent.com/lichess-org/lila/master/public/piece/cburnett/{color}{piece}.svg
# e.g. wN.svg (white knight), bQ.svg (black queen)
# color: w / b   piece: P N B R Q K
```

The piece components live in `client/src/components/otb/chess-pieces.tsx`.
