# AGENTS.md: Coding standards & engineering rules

These rules apply to everyone who changes this repository, human or AI agent (Claude Code, Codex, Kimi Code, agy and others). If this file and `spec.md` disagree, the spec wins and this file gets fixed.

Last updated: 2026-12-16

## 0. Before you change anything

1. Read the spec section that covers the behaviour (`spec.md`, cited as §n).
2. Check `DECISIONS.md`: the choice may already be settled.
3. Check `MEMORY.md` for the current phase, unverified assumptions and known gotchas.
4. When you're done, the change must pass the gates in `STANDARDS.md` (commands are in `WORKFLOWS.md`). Log new technical choices in `DECISIONS.md` and new facts in `MEMORY.md`, in the same change.

If the spec is silent:
- **Builder's call:** choices listed in spec §15. Decide, then log the decision.
- **Owner's call:** anything that touches the §2 anti-goals, §8 security, the meaning of the UX in §5, or the §16 open items. Ask.

## 1. Non-negotiables

These are product requirements, not preferences. Breaking one makes v1 a failure even if the feature works. STANDARDS §4 lists how each one is enforced.

1. **Never read vendor credentials.** Banned in code, tests, scripts and debugging sessions alike: `~/.claude/.credentials.json`, the macOS Keychain, `~/.kimi-code/credentials/`, and any agy credential or state file.
2. **No outbound network.** The only HTTP allowed is loopback to the `kimi web` child we spawned. Use the origin it printed, and only after checking that the origin is `http://127.0.0.1:<the port we chose>` (D-022).
3. **Only one vendor file is ever written:** Claude Code's user `settings.json`, and only its `statusLine` key. It's written only through the Connect flow, after a confirm modal (§6.1.2):
   - Back it up first.
   - If it doesn't parse, abort without writing.
   - Preserve every other key, the key order and the indentation.
   - Write atomically.
   - On Disconnect, leave a `statusLine` the user has changed since alone.

   Every other vendor path is opened read-only.
4. **Least reading.**
   - `~/.claude.json`: read only `oauthAccount` and `cachedUsageUtilization`.
   - `~/.kimi-code/config.toml`: keep only `default_model` and `[models.*]`, and drop everything else right after parsing (the file holds `api_key` and `oauth.key`).
5. **Never touch an account.** Don't refresh, rotate, rewrite or delete any credential. Don't log in or out. Never take a write action against a vendor account.
6. **Never present stale data as live.** Every value that isn't live carries its age (§5.1).
7. **Don't slow the editor.**
   - Activation does only `detect()` and the bridge hash check.
   - Claude is never polled.
   - No sync `fs` or sync `child_process` calls in the extension host.
   - Every child process gets killed.
8. **No vendor logos, and no name that implies endorsement.**
9. **No telemetry.**

## 2. Working on the owner's machine

The development machine is signed in to all three vendors. Treat it as production.

- Never `cat`, open, grep, copy or list the contents of the banned credential paths, for any reason.
- Never print `~/.kimi-code/config.toml` or `~/.claude.json` whole (the second contains identity fields). Use the key-scoped commands in WORKFLOWS §6, or `npm run probe`.
- Don't edit `~/.claude/settings.json` by hand or by script. Use the extension's Connect and Disconnect. If it really must be touched, ask the owner first and back it up.
- Don't kill processes you didn't start, such as the owner's own `claude`, `kimi` or `agy` sessions.
- Raw vendor output never goes unredacted into commits, issues, PR text, logs or fixtures. Fixtures come only from `npm run probe -- --save-fixtures`, and the diff gets reviewed before commit.
- Tests never touch the real home directory. Build paths from a temp dir.
- The `kimi web` ready-line token lives in memory only. Never log, store, print or paste it.

## 3. Architecture & module boundaries

Target layout (D-014; spec §15 leaves the layout to the builder):

```
src/
  extension.ts      composition root: activate/deactivate; wires ports → providers → host
  core/             pure domain: §7.2 types, normalisers, Claude source merge, locks,
                    severity, reset formatting, statusLine settings merge
  providers/        claude/ (incl. connector + bridge install), kimi/, agy/
                    UsageProvider implementations and their zod schemas; I/O via ports only
  infra/            ports and their Node implementations: paths, fs (read/watch/atomic write),
                    process runner, loopback http, clock, logger, snapshot store, refresh lock
  host/             VS Code adapters: view provider, status bar, commands, configuration
  webview/          separate bundle; DOM only
  shared/           host ↔ webview message types and schemas
resources/bridge/   claude-statusline.sh, claude-statusline.ps1
scripts/            probe, bundle-size check, fixture redaction check
test/               fixtures/<provider>/, fakes/ (fake kimi/agy binaries), integration/
```

**Dependency rules.** These are enforced with ESLint `no-restricted-imports` (STANDARDS §7):

| Layer | May import | Must not import |
|---|---|---|
| `core/` | `core/`, `shared/` | `vscode`, any `node:*` module, `infra/`, `providers/`, `host/` |
| `providers/` | `core/`, port *interfaces* from `infra/`, `zod`, the TOML parser | `vscode`, `node:fs`, `node:child_process`, `node:http`, `node:net` |
| `infra/` | `node:*`, `core/` types | `vscode`, `providers/`, `host/` |
| `host/` | everything except `webview/` | |
| `webview/` | `webview/`, `shared/`, `import type` from `core/types` | `vscode`, any `node:*`, `zod`, everything else |
| `shared/` | `shared/`, `import type` from `core/types` | `vscode`, any `node:*`, `infra/`, `providers/`, `host/`, `extension.ts` |
| `extension.ts` | everything | |

Only `infra/` touches the filesystem, processes or sockets. Only `host/` and `extension.ts` import `vscode`. That's what lets `core/` be tested without VS Code, and it lets the guarantee tests prove the "no credentials, no network" promise by spying on a single layer.

**One implementation each. Don't create a second one.**
- `infra/paths`: every vendor path and every path of our own. Path literals live only here.
- `infra/fs`: read, stat, watch, and atomic write (temp file in the same directory → rename, mode set at creation). It refuses the banned credential paths at runtime, as defence in depth.
- `infra/process`: spawn with an argument array and `shell: false`, with a timeout and tree kill. It keeps a registry of live children so `deactivate()` can kill stragglers.
- `infra/loopback-http`: accepts only `127.0.0.1` URLs.
- `infra/logger`: levels plus redaction.
- `infra/clock`: `now()`. Functions in `core/` receive `now` as a parameter instead of calling it.

**Lifecycle** (§7.3, §7.4):
- **Claude** is event-driven. It `fs.watch`es the feed file and `~/.claude.json` (500 ms debounce) and never polls.
- **Kimi and agy** poll every `refreshIntervalMinutes`, skip ticks while the window is unfocused, and run in parallel with a hard 20 s budget each.
- **Multi-window:** one window refreshes on behalf of all of them, using `snapshot.json` and `refresh.lock` in `globalStorageUri`.
- **Webview:** it only ever receives normalised snapshots.

## 4. Domain invariants that are easy to get wrong (§5.1, §6)

- **Convert units at the boundary, in the normaliser:**
  - Claude feed `resets_at` is in epoch **seconds**.
  - Claude cache `resets_at` is ISO-8601.
  - Kimi `usedRatio` is **0–1**.
  - agy `remaining_fraction` is what's **remaining**, so used % = `(1 − f) × 100`.

  Inside the app, `usedPct` is 0–100 at full precision, rounded only for display, and timestamps are ISO-8601 UTC.
- **Past reset:** if a limit's reset time has passed, it counts as 0%, for display and for lock computation alike.
- **Locked** means a limit is at or above 100%, or a Claude `locked_reason` is non-null. It never means "not in your plan". An inactive limit still locks its models; `active` only dims the row.
- **Overage** applies when paid extra usage covers *every* blocking limit. A non-null `locked_reason` always means `locked`. agy has no overage.
- **`unlocksAt`** is the **latest** reset among the blocking limits.
- **Precedence:** `locked` > `overage` > `retiring` > `available`.
- **Claude merge:** for each window, the newer of feed and cache wins. Scoped limits and extras come from the cache only. Label limits by `group`, not `kind`, and don't depend on any `kind` except `weekly_all` and `weekly_scoped`.
- **Status bar:** the number is the max over account-wide limits only, and a lock is appended when any model is locked.
- **Formatting:** `formatReset` and the other formatters take `now`, a locale and a `timeZone` as parameters, so tests can cover timezones without touching process state.

## 5. TypeScript

- Use `strict` plus the extra flags in STANDARDS §8. There are separate configs for the extension (no DOM lib) and the webview (DOM, no Node types).
- No `any`. External data comes in as `unknown` and is parsed by the provider's zod schema. Schemas are tolerant: unknown keys are ignored and non-essential fields are optional (§9).
- Model states as string-literal or discriminated unions, as in §7.2. A `switch` over them must be exhaustive (`assertNever` in `default`). No TS `enum`s.
- Domain objects are `readonly`. Functions in `core/` never mutate their inputs.
- No non-null assertions (`!`) and no `as` casts on external data. Narrow instead.
- Use named exports only, and `import type` for types.
- All I/O is async. No floating promises. Pass an `AbortSignal` to everything that can hang (process, http, timers).

## 6. Errors, states and logging

- `UsageProvider.fetch` **never throws**. Every failure maps to a `CardState` with a human-readable `message`, and the details go to the logger.
- When a Kimi or agy refresh fails, keep the last good snapshot and mark it `stale`.
- A schema failure becomes `error` with "<Vendor> changed its data format. Check for an extension update." Never render partial or wrong numbers.
- Catch only at the boundaries: provider `fetch`, command handlers, webview message handlers and file-watch callbacks. `core/` has no try/catch.
- Use the logger, never `console`.
  - `info`: what happened (provider, resulting state, duration).
  - `debug`: normalised data.
  - Raw vendor payloads are never logged at any level.
  - Redaction (bearer, JWT, `sk-`, emails) runs on every line whatever the level.

## 7. Webview

- Build DOM with `createElement` and `textContent`. Never use `innerHTML`, `outerHTML`, `insertAdjacentHTML` or `document.write` with data.
- CSP is `default-src 'none'`. Scripts load by nonce, and styles and fonts only from the extension's URI. `localResourceRoots` is limited to the extension's `dist/` and `media/`.
- Message types live in `shared/`.
  - The host validates every inbound message with zod and drops unknown types.
  - `openTerminal` accepts only `kimi login`, `agy login` or `claude`.
  - Connect and Disconnect always go through the host's own confirm modal.
- Theming uses only `--vscode-*` variables and codicons. Accessibility requirements are in STANDARDS §5.

## 8. Child processes & the bridge

- Spawn only through `infra/process`: argument array, `shell: false`, explicit timeout, and a kill in `finally` (SIGTERM, then SIGKILL after 2 s; on Windows, `taskkill /pid <pid> /T /F`).
- Resolve binaries in this order: the setting (machine-scoped, D-021), then `PATH`, then the fallback paths in §3 and §10.
- **Bridge script** (§6.1.1, D-007, D-020):
  - It lives at a stable path, `~/.ai-gauge/bin/`, and is rewritten whenever its hash differs from the bundled copy.
  - It never parses JSON and saves the feed atomically.
  - It pipes the same stdin to the user's previous command and passes that command's stdout through.
  - It always exits 0, never writes to stderr, and finishes in well under 100 ms.
  - Permissions: directory and script `0700`, data files `0600`. Start with `umask 077`, quote every variable, keep temp files inside `~/.ai-gauge/`, and don't follow symlinks when writing.

## 9. Dependencies

The only runtime dependencies are `zod` and one TOML parser (§12.1, D-011, D-019). Adding any other runtime dependency needs a `DECISIONS.md` entry that states its bundle-size impact. Dev dependencies are fine when they serve a gate; name them in the PR. `package-lock.json` is committed, and CI installs with `npm ci`.

## 10. Style

- **Names:** kebab-case files (`compute-locks.ts`), PascalCase types, camelCase functions and variables.
- **IDs** follow §7.2 (`claude.five_hour`, `claude.scoped.fable`, `kimi.monthTotal`, `agy.gemini-5h`). Commands and settings are exactly as in §5.3 and §11 (`aiGauge.*`).
- **Comments** explain why, not what. Cite the spec for behavioural rules, e.g. `// §6.3: an inactive limit still locks its models`.
- **Formatting:** Prettier formats. Don't hand-format, and don't debate style in review.
- **Copy:** user-facing text keeps the meaning in §5. Wording may change (§15).

## 11. Tests

- Unit tests sit next to the code as `*.test.ts`. Integration tests go in `test/integration/`, fixtures in `test/fixtures/<provider>/` and fake binaries in `test/fakes/`.
- Every bug fix comes with a test that fails without it.
- Tests are deterministic and hermetic: injected `now`, explicit `timeZone`, fake timers instead of sleeps, temp dirs, no network, and fake vendor binaries only. The probe is the only thing that touches real vendors.
- Never commit `.only` or `.skip`.
- The required suites and coverage thresholds are in STANDARDS §6.

## 12. Git & change hygiene

- Work on `dev` or a short-lived branch off it. PRs target `main`, and releases are tagged on `main` (D-024). `main` accepts changes only through a PR with the required checks green, and nobody can force-push or delete `main` or `dev` (D-040).
- Use Conventional Commits: `feat(kimi): …`, `fix(claude): …`, `test(core): …`, `docs: …`, `ci: …`, `chore: …`. Scopes: `core`, `claude`, `kimi`, `agy`, `host`, `webview`, `bridge`, `infra`, `ci`, `docs`.
- Keep PRs small, one phase step at a time where possible (§14).
- Update `CHANGELOG.md` for user-visible changes, plus `DECISIONS.md` and `MEMORY.md`, in the same PR.
- AI agents commit or push only when asked.
- The spec changes only with the owner's approval. Bump its version and date, and log the change in `DECISIONS.md`.
