# MEMORY.md: Project knowledge & persistent context

This file holds facts that stay true across sessions and that no single file states on its own. Reasoned choices go in `DECISIONS.md`, rules in `AGENTS.md` and commands in `WORKFLOWS.md`.

**How to maintain it**
- Update it in the same change that made a fact true or false.
- Date every fact that can go stale (versions, observations). Delete facts that turn out wrong; don't strike them through.
- Keep it under about 200 lines: Claude Code loads it into every session.
- Never put credentials, tokens, emails, account IDs or raw vendor payloads here.

## Current state (last updated 2026-12-17)

- **Phase:** Phase 1 is done: the pinned view and status bar run on clearly labelled sample data, with settings, logs, tests, quality gates and a read-only probe. Phase 2 (agy) is next. The owner's checks passed on 2026-12-17: the manual UI check (F5, all four themes, Tab order) and the probe, which captured `test/fixtures/claude/claude-json.json` and `test/fixtures/agy/{usage.json,models.txt}`.
- **Spec:** v1.2, status "ready for owner approval" (O-5). The owner reconfirmed the name AI Gauge on 2026-12-17.
- **CI:** Every job passes on PR #1 on Linux and Windows (2026-12-17); macOS passed on the first run. CI runs only on PRs into `main` and pushes to `main`, and the macOS `check` runs only on pushes to `main`, because hosted macOS arm64 runners went unacquired four times in a row on 2026-12-17 (owner). `main` and `dev` are protected by repository rulesets (D-040). CodeQL waits on O-3.
- **Phase 2 testing:** The G5 fs and network spies over a full refresh arrive with the first provider. The integration test "no child process during activation" also arrives in Phase 2, the first phase that spawns. Because the extension activates on `onStartupFinished`, an integration spy can't observe activation from mocha code, so that G7 test needs a Phase 2 design.
- **Later lint gates:** shellcheck joins `lint` with the first `.sh` file (Phase 3), and PSScriptAnalyzer joins in Phase 5.
- **Open for Phase 2:** the multi-group agy `appliesTo` mapping.
- **Waiting on the owner:** O-3 and O-5 in `DECISIONS.md`. Publishing (O-2 publisher ID, both registry accounts, D-028) is deferred to Phase 6 by the owner. Until then, `package.json` uses a placeholder `publisher`, which is harmless because nothing is published.

## Identity & names

- The extension is **AI Gauge** (D-027), and the repo is **AI-Gauge**. The publisher ID is still open (O-2).
- Identifiers derived from the name:
  - display name `AI Gauge`, package name `ai-gauge`, extension ID `<publisher>.ai-gauge`
  - command and setting prefix `aiGauge.*`, view id `aiGauge.view`
  - data directory `~/.ai-gauge/`, and the globalStorage folder `<publisher>.ai-gauge`
- **These become public once the first pre-release ships.** A rename after that breaks users' settings and leaves a dead bridge path in their Claude `settings.json`.

## Glossary

| Term | Meaning |
|---|---|
| Card | One provider's block in the view |
| Bridge | Our script that Claude Code runs as its status-line command (§6.1.1) |
| Feed | `~/.ai-gauge/claude-statusline.json`: the last status-line JSON from Claude Code, saved by the bridge. Live source. |
| Cache | `cachedUsageUtilization` in `~/.claude.json`, written by Claude Code. Can be hours old. |
| Connect / Disconnect | Our only vendor-file write: setting and restoring `statusLine` in Claude's user `settings.json` |
| Account-wide limit | A limit that applies to every model (`appliesTo: 'all'`). These feed the status-bar number. |
| Scoped limit | A limit for one model family, e.g. Fable. Claude cache only. |
| Locked / Overage / Retiring | Model statuses (§6.3). "Locked" never means "not in your plan". |
| Snapshot | Normalised `ProviderSnapshot`s in globalStorage `snapshot.json`, shared by all windows |
| Single-flight | One window refreshes Kimi and agy on behalf of all windows, guarded by `refresh.lock` |
| Probe | `npm run probe`: checks live vendor sources against our schemas. The pre-release canary. |

## Local files map

| Path | Belongs to | Contains | We may |
|---|---|---|---|
| `~/.claude/` (or `$CLAUDE_CONFIG_DIR`) | Claude Code | config dir | check it exists |
| `~/.claude.json` | Claude Code | many keys, incl. identity; no tokens | read `oauthAccount` and `cachedUsageUtilization` only |
| `~/.claude/settings.json` | Claude Code (user) | user settings | write `statusLine` through Connect only |
| `<repo>/.claude/settings.json` | a project | may set its own `statusLine`, which overrides the bridge in that repo | nothing (documented limitation) |
| `~/.claude/.credentials.json`, macOS Keychain | Claude Code | login tokens | **never** |
| `~/.kimi-code/config.toml` | Kimi | models **and secrets** (`api_key`, `oauth.key`) | parse; keep `default_model` and `[models.*]` only |
| `~/.kimi-code/credentials/` | Kimi | tokens (the access token lasts 15 min) | **never** |
| `~/.kimi-code/bin/kimi`, `~/.local/bin/agy` | Kimi, agy | fallback binary locations | execute |
| agy credential or state files | agy | tokens, state | **never**; don't go looking for them either |
| `~/.ai-gauge/` | us | `bin/` bridge, feed, `claude-prev-statusline.json`, `backup/` | read and write (`0700` dir, `0600` files) |
| `globalStorageUri` | us, per profile | `snapshot.json`, `refresh.lock` | read and write |

## Vendor facts

Verified on Linux on 2026-12-16 unless marked *(docs)*.

- **Versions:** Claude Code 2.1.348, Kimi Code 2.10.0, agy 1.5.31 (1.5.32 by 2026-12-17).
- **Plans on the fixture machine:**
  - Claude Max 20x (`planDisplayName: "Ultra"`, `organizationType: "claude_max"`, tier `default_claude_max_20x`).
  - Kimi Max.
  - agy with one group, "Gemini Models": Gemini 4 Hydrogen in 4 effort variants.
- **Claude feed** *(docs; to be observed in Phase 3)*:
  - Present only for Pro, Max and Ultra, and only after the first API response in a session.
  - Each window can be absent on its own, and Claude Code drops a window once its `resets_at` passes.
  - The command runs at session start and after every assistant message, debounced at 300 ms. A new trigger cancels an in-flight run.
  - Concurrent sessions overwrite each other's feed. That's fine, because limits are account-wide.
- **Claude cache:** it was 16.6 h old when observed. Only `weekly_all` and `weekly_scoped` limit kinds have been seen. `five_hour: null` means there's no active 5-hour window. Observed 2026-12-17: `cachedUsageUtilization` also carries `accountUuid` beside `fetchedAtMs` and `utilization`, and `utilization` has about 20 unlabelled codename keys. Fixture redaction therefore drops identifier keys at any depth and replaces every UUID.
- **Kimi:**
  - `kimi web --json` is ready in about 0.8 s, binds 127.0.0.1 and prints one JSON line.
  - Kimi refreshes its own login, under its own lock.
  - `limit7d` is absent on the Max plan.
  - `display_name` carries vendor notes ("Retiring Dec 18", "2x Usage Cost").
- **agy:** `agy usage --json` is stable JSON. `agy models` is text only, with noise lines. No CLI command has been found that exposes the tier name (B-1). On 2026-12-17 one `agy usage --json` run exited non-zero and every later run passed, so Phase 2 must treat a failed run as a failed refresh: keep the last good snapshot and mark it stale (AGENTS §6), never show zero. The agy JSON envelope's `conversation_id` was empty for `usage`.
- Unit conversions are in AGENTS §4.

## Not yet verified (treat as assumptions)

- The status-line feed shape on a real machine. It's from the docs only until the bridge is connected in Phase 3.
- Where `~/.claude.json` lives when `CLAUDE_CONFIG_DIR` is set.
- Whether Claude Code runs status-line commands through a shell. D-020 depends on it.
- **macOS:** the Claude paths, the `sh` bridge, and binary lookup in `/opt/homebrew/bin`.
- **Windows** (B-2, B-3):
  - Claude paths under `%USERPROFILE%`.
  - How Claude Code invokes status-line commands (PowerShell or Git Bash).
  - Where the Kimi and agy binaries live, and whether they're `.exe` files or `.cmd` shims. Since the April 2024 Node security releases, Node refuses to spawn `.cmd`/`.bat` files without a shell.
- **States with hand-written fixtures until seen for real** (§9):
  - an active 5-hour window
  - a non-null `locked_reason`
  - a feed missing a window
  - gateway `spend_limit`
  - Kimi `limit7d` and the Kimi error envelope
  - agy signed out, or with several groups

## Environment & tooling gotchas

- **PATH:** GUI-launched editors, especially on macOS, often lack the shell `PATH`, so the binary fallback paths matter (§10).
- **Remote development:** with `extensionKind: ["workspace", "ui"]`, the extension, bridge, feed and vendor files all live on the remote host.
- **Node version:** VS Code 1.90, the `engines` floor, runs extensions on Node 20 (Electron 29), so bundle for `node20`. Keep `@types/vscode` at the `engines` floor, because `vsce` refuses to package when `@types/vscode` is newer than `engines.vscode`.
- **Toolchain pins (2026-12-17):** TypeScript `~6.0`, because typescript-eslint doesn't support 7 yet; vitest `^4`, because vitest 5 needs `@types/node` ≥22, above the Node 20 floor.
- **Integration toolchain pins (2026-12-17):** mocha `^11` and `@vscode/test-cli` 0.0.15, because VS Code 1.90's Electron can't `require()` mocha 12's ESM internals; `@vscode/test-electron` `^3`, because v4 needs Node ≥24.5 but CI runs Node 22.
- **Dependabot:** `.github/dependabot.yml` ignores the upgrades held back above, plus every `@types/vscode` bump and `@types/node` majors. Dependabot reads its config from `main`, so a rule takes effect only once merged there. Lift a rule when its reason goes away.
- **Bundle budget (2026-12-17):** use `import * as z from 'zod'`, never `import { z }`: the named import pulls in every zod locale. `dist/` is 279,619 of 300,000 bytes; codicons are 188,384 of that. Phase 2 may need `zod/mini` (about 12 KB) or a codicon subset.
- **Pre-releases:** the VS Code Marketplace accepts only `major.minor.patch` versions. A pre-release is a flag (`--pre-release`), not a semver suffix (D-023).
- **Open VSX:** Cursor, Windsurf, VSCodium and Antigravity IDE install from Open VSX. The first publish needs the namespace created (`ovsx create-namespace`).
- **Marketplace auth:** Azure DevOps global PATs can't be created since 15 March 2026 and stop working on 27 January 2027. Publish from GitHub Actions with Trusted Publishing instead (`vsce publish --oidc`; vsce 4.0.0 or later, Node 22 or later; D-028). Fallback: upload the `.vsix` on the publisher management page.
- **Names are permanent:** the Marketplace publisher ID can't be changed after creation, extension names must be unique, and a removed extension's name stays reserved forever.

## Landscape (checked 2026-12-17)

- Open VSX has no extension named "AI Gauge" or `ai-gauge`. Similar extensions in the same niche exist: "AI Usage Gauge" (`sid12g`), "AgentVitals — Claude Code & Codex Usage" (`cubha.claude-code-gauge`), "Brain Drain for Claude Code" (`makingaipractical.claude-code-fuel-gauge`) and "Claude Usage Gauge Bar" (`tolgakurtulus`).
- The VS Code Marketplace hasn't been checked yet: search it before creating the publisher.
- **Cursor:** at release time, check `engines.vscode` against the VS Code version Cursor is based on (§12.1).

## References

- Claude Code status line docs: https://code.claude.com/docs/en/statusline
- Spec §2 quotes Anthropic's legal and compliance page on third-party handling of credentials. That quote is why D-003 exists.

## Lessons learned

Add dated one-line entries: what surprised us, and what to do differently next time.

- **2026-12-17:** A stale build output (`dist/extension.js` after the `.cjs` rename) failed the size gate, so build scripts now clear their output directories first.
- **2026-12-17:** Windows runners check out CRLF unless `.gitattributes` says `eol=lf`, and Prettier then flags every file. The gitleaks action needs `GITHUB_TOKEN` on `pull_request` events even though push events pass without it.
- **2026-12-17:** A misspelt required check in the `main` ruleset (`secuirty`) left PR #7 BLOCKED while every check was green, and `gh pr checks --required` didn't show the missing name. Read the ruleset itself (`gh api .../rulesets/<id>`) and compare its check names with the CI job names.
