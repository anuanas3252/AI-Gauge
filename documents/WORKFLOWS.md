# WORKFLOWS.md: Development, testing, debugging & deployment

> **Status:** Phase 1 is complete and Phase 2 (agy) is next. The scripts below exist in `package.json`. Hosted CI hasn't run yet because nothing has been pushed. If a script name changes, update this file in the same change.

Last updated: 2026-12-17

## 1. Prerequisites

- **Node.js LTS ≥ 22 and npm,** for tooling only. The extension itself runs on the editor's built-in Node, which is 20 or later for VS Code 1.90 and up.
- **VS Code ≥ 1.90.** Cursor is also needed for the release check.
- **For the probe and manual checks only:** `claude`, `kimi` and `agy` installed and signed in.
- **For headless Linux integration runs:** `xvfb` (`xvfb-run`).
- **Optional:** `shellcheck` and `jq`.

## 2. npm scripts (contract)

| Script | What it does |
|---|---|
| `npm ci` | Installs exactly what's in `package-lock.json` |
| `npm run build` | Production esbuild bundle: `dist/extension.cjs` and `dist/webview.js` |
| `npm run watch` | esbuild watch mode with sourcemaps, for development |
| `npm run typecheck` | `tsc --noEmit` for the extension, webview and test configs |
| `npm run lint` | ESLint with `--max-warnings 0`; shellcheck joins with the first `.sh` file in Phase 3 |
| `npm run format` / `npm run format:check` | Prettier, writing or only checking |
| `npm test` | vitest: core, infrastructure, provider-schema, host, webview, lint-guard and a11y suites |
| `npm run test:watch` | vitest in watch mode |
| `npm run test:coverage` | `npm test` with coverage and the thresholds from STANDARDS §6 |
| `npm run test:integration` | `@vscode/test-electron` suite |
| `npm run check:size` | Fails if `dist/` exceeds 300 KB |
| `npm run check:fixtures` | Scans `test/fixtures/` for unredacted identity or secret patterns |
| `npm run check` | The local pre-PR gate: format:check, lint, typecheck, test:coverage, build, check:size and check:fixtures |
| `npm run probe` | Checks live vendor sources against the schemas. Read-only, owner machine. |
| `npm run probe -- --save-fixtures` | Same, and also writes redacted fixtures to `test/fixtures/` |
| `npm run package` | `vsce package`, producing `ai-gauge-<version>.vsix` |
| `npm run check:vsix` | Checks the `.vsix` contents against the allowlist |

## 3. Development loop

1. `npm ci`
2. `npm run watch`
3. Press F5 and pick **Run Extension** (it opens an Extension Development Host). `.vscode/launch.json` and `tasks.json` are in place.
4. After a rebuild, run **Developer: Reload Window** in the development host.
5. **Logs** are in the Output panel under "AI Gauge". For more detail, set `"aiGauge.logLevel": "debug"` in the development host's user settings.
6. **Webview:** run **Developer: Open Webview Developer Tools** in the development host.
7. Before pushing, run `npm run check`.

### Implementing a change

1. Read the spec section, then check `DECISIONS.md` and `MEMORY.md`.
2. Add or update the fixture. For a state nobody has observed yet, write it by hand, name it `*.handwritten.json`, and list it under "Not yet verified" in MEMORY.
3. Write a failing test for the pure function first.
4. Implement it in `core/`, then wire up the provider or host.
5. Run `npm run check`.
6. Update `CHANGELOG.md` (if users will see the change), `DECISIONS.md` (choices) and `MEMORY.md` (facts, current state).
7. Open a PR to `main`, and work through the Definition of Done in STANDARDS §2.

## 4. Testing

```sh
npm test                                                     # everything except integration
npx vitest run src/core/compute-locks.test.ts                # one file
npx vitest run -t "latest reset wins"                        # tests whose name matches
npx vitest run src/core/compute-locks.test.ts -t "latest reset wins"
npm run test:watch                                           # re-run on save
npm run test:coverage                                        # HTML report in coverage/
xvfb-run -a npm run test:integration                         # headless Linux; drop xvfb-run with a display
```

**Building blocks**
- **Fixtures** live in `test/fixtures/{claude,kimi,agy}/`. They're either captured by the probe (§5) or hand-written (`*.handwritten.json`).
- **Fake binaries** live in `test/fakes/`: `kimi` and `agy` as `sh` scripts, plus `.cmd` versions for Windows. An env var controls each one's behaviour, e.g. `FAKE_KIMI_MODE=ok|timeout|port-taken|error-envelope|signed-out`. Provider tests point the binary path at them.
- **Temp home:** any test that touches files makes a temp dir and builds `Paths` from it. Never the real home directory.
- **Bridge tests** run the real script, with `sh` (or `pwsh` on the Windows runner), against a temp `~/.ai-gauge`.
- **Guarantee tests** run a full refresh of every provider under an fs spy and a network spy. They're never skipped.
- **Time:** inject `now` and pass `timeZone` explicitly. Use fake timers for debounces, timeouts and the 60 s stale lock.

## 5. Fixtures & the probe

- **`npm run probe`** is read-only. For each source it reports pass or fail against the schema, and which optional fields were present. It never prints values. It exits non-zero if any schema fails.
- **Capturing fixtures** (owner machine):
  1. Connect the bridge (§7) and send one message in Claude Code.
  2. Run `npm run probe -- --save-fixtures`.
  3. Read through `git diff test/fixtures` yourself.
  4. Run `npm run check:fixtures`, then commit.
- **When the probe fails, a vendor changed its format:**
  1. Capture the new shape as a redacted fixture.
  2. Extend the zod schema, keeping it tolerant.
  3. Add a test that both the old and the new shapes parse.
  4. Add a dated note to MEMORY "Vendor facts".
  5. Ship a patch release.
- **When the probe sees a state listed under MEMORY "Not yet verified",** replace the hand-written fixture with the captured one and move the item into "Vendor facts".

## 6. Debugging

### Safe inspection commands

These read only what we're allowed to read. Never `cat ~/.claude.json` or `~/.kimi-code/config.toml`, and never touch the credential paths (AGENTS §2).

```sh
# Claude plan (no identity fields)
jq '.oauthAccount | {planDisplayName, organizationType, organizationRateLimitTier, billingType, hasExtraUsageEnabled}' ~/.claude.json
# Claude cached usage and its age
jq '.cachedUsageUtilization | {fetchedAtMs, utilization}' ~/.claude.json
# Is the bridge connected?
jq '.statusLine' ~/.claude/settings.json
# Feed: age and limits
ls -l ~/.ai-gauge/claude-statusline.json && jq '.rate_limits' ~/.ai-gauge/claude-statusline.json
# agy
agy usage --json | jq '.command.data'
agy models
# Leftover Kimi children
pgrep -af 'kimi web'
```

For Kimi models, use `npm run probe` rather than opening `config.toml`.

### Symptoms

| Symptom | Check | Likely cause |
|---|---|---|
| Claude card says `not-connected` after Connect | Does `jq '.statusLine' ~/.claude/settings.json` show the bridge path? | Connect aborted on a malformed `settings.json` (the manual snippet was shown), or `CLAUDE_CONFIG_DIR` / `aiGauge.claude.configDir` points somewhere else |
| Claude card stuck on `waiting` | Does the feed file exist? | No Claude Code message since Connect; a project-level `statusLine` overrides the bridge in that repo; or the plan has no `rate_limits` (not Pro, Max or Ultra) |
| Claude numbers look old | Feed mtime and `cachedUsageUtilization.fetchedAtMs` | Expected: they update only when Claude Code is used (§17). The stale banner appears after 60 min. |
| The user's own status line vanished after Connect | Do `~/.ai-gauge/claude-prev-command` and `claude-prev-statusline.json` exist? Does the previous command work when run alone? | A pass-through bug in the bridge, or the previous command fails on its own |
| Kimi card says `error` | Run `kimi web --json --port <any free port>` by hand. It should print one JSON line within about 1 s. Stop it with Ctrl+C, and **don't paste that line**: it contains a one-time token. | The CLI changed or broke, a port race, or a schema change (run the probe) |
| Kimi or agy card says `signed-out` | Run `kimi login` or `agy login` in a terminal | The session expired |
| agy card says `error` | Exit code and output of `agy usage --json` | The CLI was updated, the user is signed out, or the schema changed |
| A provider's card is missing | Set `aiGauge.showUninstalled: true`. Is the binary on the *editor's* `PATH`? GUI launches lack the shell `PATH`. | Set `aiGauge.kimi.path` or `aiGauge.agy.path` in user settings |
| `kimi web` processes left running | `pgrep -af 'kimi web'` | A bug: check the `finally` kill and `deactivate()` |
| Every window refreshes, or none does | `refresh.lock` and `snapshot.json` in globalStorage: `~/.config/Code/User/globalStorage/<publisher>.ai-gauge/` (Cursor: `~/.config/Cursor/User/globalStorage/…`) | The lock wasn't released, or the 60 s stale-lock break failed |
| Blank webview | The webview developer tools console | A CSP violation: a resource not served from the extension URI, or a missing nonce |

### Manual recovery

Use this if the bridge or extension is broken, or the extension was uninstalled without Disconnect:
1. Open `~/.claude/settings.json`.
2. If `statusLine.command` points at `~/.ai-gauge/bin/claude-statusline.sh`, replace the `statusLine` entry with the one saved in `~/.ai-gauge/claude-prev-statusline.json`. If that file doesn't exist, delete the key.
3. Optionally, delete `~/.ai-gauge/`. Every Connect leaves a backup in `~/.ai-gauge/backup/`.

## 7. Manual Claude Connect test (owner machine)

1. Note the current value: `jq '.statusLine' ~/.claude/settings.json`.
2. In the development host, run **AI Gauge: Connect Claude Code**. The modal must show the exact `statusLine` change, and it must mention the existing status line if there is one.
3. The card moves to `waiting`. Send any message in Claude Code, and the card should turn `ok` with feed values within a second or so.
4. Your previous status line still renders in Claude Code.
5. Run **AI Gauge: Disconnect Claude Code**. `statusLine` matches step 1 again, and the feed and saved files are gone.
6. Edge case: Connect, change `statusLine` by hand, then Disconnect. It must stay untouched, and you should see a message saying so.

## 8. CI (GitHub Actions, created in Phase 1)

**`.github/workflows/ci.yml`** runs on pull requests into `main` and on pushes to `main` only (owner, 2026-12-17), so a push to `dev` with an open PR doesn't start a second, duplicate run:

| Job | Runners | Steps |
|---|---|---|
| `check` | ubuntu and windows on PRs; ubuntu, macos and windows on pushes to `main` (hosted macOS runners often lack capacity; owner, 2026-12-17) | `npm ci` → `format:check` → `lint` → `typecheck` → `test:coverage` → `build` → `check:size` → `check:fixtures` |
| `integration` | ubuntu (`xvfb-run`) | `npm ci` → `build` → `test:integration` |
| `package` | ubuntu | `npm run package` → `.vsix` content allowlist check (`vsce ls`) → upload the `.vsix` as an artifact |
| `security` | ubuntu | `npm audit --omit=dev --audit-level=high` → secret scan over the PR's commits |

**`.github/workflows/codeql.yml`** runs CodeQL for JavaScript and TypeScript on PRs and weekly, once the repository is public.

**`.github/workflows/release.yml`** runs on tags matching `v*`:
1. Check that the tag matches `package.json` (D-023).
2. Re-run `check` and `integration`.
3. Package once.
4. Publish that same `.vsix` to both registries:
   - **Marketplace:** `npx @vscode/vsce publish --oidc --packagePath <vsix>` (Trusted Publishing, D-028). The publish job needs `permissions: id-token: write`. No Marketplace token is stored anywhere.
   - **Open VSX:** `npx ovsx publish <vsix> -p "$OVSX_PAT"`.
   - When the tag contains `-beta`, add `--pre-release` to both (ovsx support still to confirm, B-4).
5. Attach the `.vsix` to a GitHub Release.

**Hygiene** (D-025): default `permissions: contents: read`. The `security` job adds `pull-requests: read`, so the secret scan can list a PR's commits with `GITHUB_TOKEN`, and `id-token: write` is granted only on the publish job. Actions are pinned by commit SHA, and `OVSX_PAT` is available only in the protected `release` environment.

**Branch protection** (D-040): rulesets live in Settings → Rules → Rulesets.
- `main` takes changes only through a PR whose required checks pass: `check (ubuntu-latest)`, `check (windows-latest)`, `integration`, `package` and `security`.
- `dev` blocks deletion and force pushes only, so direct pushes keep working.
- When you rename a CI job or matrix entry, update the ruleset in the same change. Otherwise PRs into `main` block on a check that never reports.
- To see why a PR is blocked: `gh pr view <n> --json mergeStateStatus`, then compare `gh api repos/<owner>/<repo>/rulesets/<id>` with the job names in `gh pr checks <n>`.

## 9. Release

### One-time setup (owner)

**VS Code Marketplace**
1. Sign in at https://marketplace.visualstudio.com/manage with a Microsoft account, then click **Create publisher**.
   - The **ID** can never be changed. It goes into `package.json` as `publisher` (O-2).
   - The **Name** is what users see.
   - Both must be unique.
2. Search the Marketplace for "AI Gauge" to confirm the extension name `ai-gauge` is free. The name of a removed extension stays reserved forever.
3. On the publisher's **Trusted Publishing** tab, add a policy for this GitHub repository and `release.yml` (D-028). This needs `@vscode/vsce` 4.0.0 or later and Node 22 or later.

Don't create an Azure DevOps PAT. Global PATs stop working on 27 January 2027.

**Open VSX**
1. Create an Eclipse account at https://accounts.eclipse.org/user/register, and fill in the *GitHub Username* field.
2. Sign in to https://open-vsx.org with that GitHub account. Under Settings, click **Log in with Eclipse**, then **Show Publisher Agreement** → **Agree**.
3. Generate an access token at https://open-vsx.org/user-settings/tokens. It's shown only once.
4. Run `npx ovsx create-namespace <publisher-id> -p <token>`, using the same ID as the Marketplace publisher.

**GitHub:** create a `release` environment with a required reviewer, holding `OVSX_PAT`.

**Fallback:** one report says Trusted Publishing refuses some personal-account publishers. If that happens, publish to the Marketplace by uploading the `.vsix` on the publisher management page; Open VSX is unaffected. Consider doing the first pre-release this way anyway (`npm run package`, upload, then `npx ovsx publish <vsix> -p <token>`) to prove both accounts work before automating.

### Each release

1. On `dev`, bump `package.json` (odd minor for a pre-release, even minor for stable; D-023) and update `CHANGELOG.md`.
2. On the owner's machine, `npm run probe` must pass.
3. Work through the manual checklist (§13):
   - The §7 Connect test passes.
   - Install the `.vsix` in VS Code and in Cursor on Linux (`code --install-extension <vsix>`, `cursor --install-extension <vsix>`), and check that the view renders.
   - A screen-reader pass with Orca.
   - The README still marks macOS and Windows as **preview** until they're verified on real machines.
4. Open a PR from `dev` to `main`, and merge once CI is green.
5. Tag `main`: `git tag vX.Y.Z && git push origin vX.Y.Z` (for a pre-release, `vX.Y.Z-beta`).
6. Watch the release workflow, confirm both listings show the new version, and install it from each registry.

**Rollback:** neither registry lets you reuse a version number, so fix forward with a new patch version. Never run `vsce unpublish`: it removes the whole extension.
