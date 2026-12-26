# ExfilZone Assistant

Companion web app for *Contractors Showdown: ExfilZone*, a VR extraction shooter. Item database,
task chains, hideout planner, combat simulator, guides. Read mostly by players on a phone beside a
headset, or in the headset's own browser.

Stack, scripts and dependencies live in `package.json`; the layout is the directory tree. This file
carries only what neither of those can tell you.

## Checkout policy

Use the main checkout for routine work so changes appear in the user's usual Git view.
Create a worktree only when the user explicitly requests one. If a task starts in an existing
worktree, inspect the main checkout and bring the work there before reporting completion,
preserving unrelated changes. State the checkout and whether changes are uncommitted, committed,
merged into master, or pushed; passing checks alone does not mean the update has shipped.

## Documentation map

`AGENTS.md` is the canonical, provider-neutral instruction format. `CLAUDE.md` files are compatibility
imports only; keep project guidance here and in the scoped `AGENTS.md` files.

Every route and layer keeps its own `AGENTS.md` next to the code it describes. Read the one covering
what you are touching. `src/app/tasks/AGENTS.md` is the house style: cache the reasoning and the
gotchas, point at the script rather than restating it.

`CONTEXT.md` at the root is the glossary: the canonical name for every domain term and the words
not to use. Check it before naming anything.

`docs/adr/` records the decisions that would otherwise look arbitrary: why the task data moved out
of the bundle, why zod outranks hand-written types, why there is no `Corp`, why a panel no longer
closes with a paragraph explaining itself. A record marked
superseded is kept on purpose — it is the account of why the thing it describes was ever done that
way.

For new UI, item presentations or layout changes, start with
[docs/design/README.md](docs/design/README.md): current Cold Steel rules, reusable components,
responsive behaviour and completion checks. It groups brand guidance and historical redesign
references; archived mockups and completed plans are not implementation instructions.

`docs/*.md` contains data-access briefs, audits and operations guidance. Check a brief's status
and the affected code before treating it as pending work. `EXTRACTION_CHANGE_REQUEST.md` is
fulfilled; its publisher guidance remains relevant. Completed visual rewrites live in the design archive.

Non-obvious ones worth reaching for by name:

- `src/components/ui/AGENTS.md` — the disclosure ladder: when explanatory text is allowed on the
  page at all, and which reveal it goes in when it is not. Read it before writing a sentence of
  UI copy longer than a label.
- `public/data/AGENTS.md` — item JSON schemas, and the procedure for a game-version data update
- `src/app/combat-sim/AGENTS.md` — damage, penetration and TTK model
- `src/app/tasks/AGENTS.md` — the chain DAG, and why there are no status tabs
- `src/lib/AGENTS.md` — auth, middleware, rate limiting, zod schemas
- `src/models/AGENTS.md` — Mongoose schemas
- `docs/BACKEND_OPERATIONS.md` — read before backend deployment, index rollout, data cleanup,
  session revocation or incident recovery; includes the unresolved production checks

## Critical rules

1. **Tailwind 4+ syntax.** No v3 classes. Compose conditionals with `cn()`.
2. **shadcn/ui components** from `src/components/ui/` before hand-rolling one.
3. **Type everything.** ESLint forbids `any`; reach for `unknown` when a type is genuinely unknown.
4. **Zod schemas are the source of truth for types.** Infer with `z.infer<typeof schema>` rather
   than declaring a parallel type by hand. Why: [ADR 0002](docs/adr/0002-zod-schemas-are-the-source-of-truth-for-types.md).
5. **Edit the existing file.** Make the smallest change that does the job, keep the surrounding
   patterns, and leave unrelated code alone.
6. **One component at a time.** Build it, check it, then start the next.

## Where game data lives

- **`public/data/*.json`** — every item category (weapons, ammunition, armor, helmets, attachments,
  medical, provisions, task-items) and the 227 tasks. Every reader goes through `loadDataFile` in
  `src/services/dataFiles.ts`. Never `import` these files: the bundler inlines the same bytes into
  client chunks, which once shipped the database twice over 16 chunks for no gain. That
  file has a header comment explaining the whole trap.
- **`src/data/hideout-upgrades.ts`**, `community.ts`, `taskInconsistencies.json` — still committed
  TypeScript. Small enough that the bundle cost has never been the question.
  [src/data/AGENTS.md](src/data/AGENTS.md) covers all three, and is the procedure a partner follows
  to add themselves to the community listing in a PR.

Tasks are reached through `src/services/TaskService.ts`, which loads `tasks.json` once and then
answers synchronously; `useFetchTasks` suspends a client tree until that has happened. They were a
431 KB TypeScript module until 2026-09-04 — [ADR 0001](docs/adr/0001-task-data-as-a-committed-typescript-module.md)
is the account of why, and of what it cost.

`npm run validate-data` checks the JSON; `npm test` checks the task DAG invariants.
Run the matching one after touching either.

**Every confirmed wipe resets wiki task and hideout progress.** Follow the
[wipe publishing steps](public/data/AGENTS.md#changing-them) even when PvE carries over.
Ordinary patches keep both wipe fields unchanged.

## Local validation

Use `npm run verify:local` when validation needs the database. It starts the loopback-only Compose
replica set, creates missing model indexes without dropping existing ones, verifies a real
transaction, then runs the repository gates. The command overrides `MONGODB_URI` only for its child
processes, so an Atlas URI in `.env.local` stays unchanged. That override is also what un-skips the
`*.integration.test.ts` suites, which refuse to run against anything but the loopback replica set.
`npm run db:ui` explicitly enables the otherwise inactive mongo-express profile.

## Index rollout

`npm run db:sync` previews; `npm run db:sync -- --apply` applies and then verifies the identity
unique constraints, failing nonzero if any is missing. Both print the target host and database
without credentials. See [src/models/AGENTS.md](src/models/AGENTS.md#indexes-live-with-the-schema).

`npm run db:bootstrap` is local-only: its URI guard accepts loopback port 27018. It creates missing
model indexes and asserts the three identity constraints. `npm run db:prepare:local` does that
plus a real transaction check. A non-local environment uses the reviewed `db:sync` preview/apply
procedure in the operations runbook before traffic is enabled.

## Data migrations

`scripts/strip-oauth-tokens.ts` clears the provider credentials stored on `accounts` rows written
before the app stopped persisting them (audit B16). Dropping the fields from the schema stops new
writes; it does not touch stored documents. `npm run db:strip-oauth-tokens` previews — field names
and counts only, never a credential value — and writing needs `--apply --confirm=<database>`.
Provider linkage is never altered, so nobody is unlinked or signed out.

`scripts/retire-correction-data.ts` finishes the correction retirement and the account-deletion
remediation that the code changes deliberately left alone: dropping `datacorrections`, and pulling
the identifying reviewer notes the pre-fix deletion path wrote. Run
`npm run db:retire-corrections` for a dry run against `MONGODB_URI`; writing needs
`--apply --confirm=<database>`, where the name must match the database the URI actually resolves to.
`npm run db:retire-corrections:local` points it at the loopback replica set. It is idempotent, and
its third step only reports — orphaned references and sign-in-locked users are retention decisions,
so the script surfaces them and stops.

## Client state and persistence

There is no state library, and no React Context outside shadcn internals. Player progress is
localStorage, reached through two layers:

- **`src/services/StorageService.ts`** owns every storage key, the game-version check, and wipe
  semantics (progress keys clear on a wipe; builds and preferences survive). Storage is a text file
  a user can edit, so everything read back out of it is validated before use.
- **Per-route hooks** — `useTaskProgress`, `useSavedBuilds`, `useDensity` — wrap it in
  `useSyncExternalStore` over a module-level store, and expose a `hydrated` flag that stays false
  until storage has been read on the client.

Render the pre-hydration state first and swap once `hydrated` is true. Reading `localStorage` during
the initial render breaks SSR.

## Conventions

- **Imports** in order: external packages, then internal (`@/types`, `@/lib`), then components, then
  static data.
- **Components** live flat in `src/app/<route>/components/` when a route owns them, and in
  `src/components/<domain>/` once a second route needs them. Types go in `src/types/`.
- **Images** go through `next/image`.
- **Data pages** are statically generated; keep them that way.
- Prefer server components; reach for `'use client'` when the component actually needs it.

## Gotchas

- Item types are discriminated unions — narrow on the discriminant, don't cast.
- `next.config.ts` and `tailwind.config.js` — the extensions are not the pair you would guess.
- `eslint.config.mjs` spreads `eslint-config-next` flat configs directly; wrapping them in
  `FlatCompat` crashes ESLint. The file says so at the top.
- Handle loading and error states on every data path; JSON from `public/data` is validated, not
  trusted.

## Environment

`.env.local` for development. Required: `NEXTAUTH_URL`, `NEXTAUTH_SECRET`, the Discord and Google
OAuth client id/secret pairs, and `MONGODB_URI`.

Rate limiting picks its backend in `src/lib/rate-limit/rate-limit-factory.ts`: Vercel KV only when
`NODE_ENV` is production and both `KV_REST_API_URL` and `KV_REST_API_TOKEN` are set, otherwise an
in-memory limiter. Development is always in-memory, so a limit that holds locally proves nothing
about production.

`ADMIN_EMAIL_1` through `ADMIN_EMAIL_3` bootstrap admin on a verified provider email, checked in
`src/lib/auth/oauth-sign-in.ts`. Existing provider links resolve by provider identity first.
After bootstrap, an existing admin can grant roles through the admin users API.

## Agent skills

### Issue tracker

Issues and specs are tracked in this repository's GitHub Issues. See
`docs/agents/issue-tracker.md`.

### Triage labels

The repository uses the five default mattpocock/skills triage labels. See
`docs/agents/triage-labels.md`.

### Domain docs

This is a single-context repository. See `docs/agents/domain.md`.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
