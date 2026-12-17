# DECISIONS.md: Technical decisions & iteration log

This is a lightweight decision record. Each decision gets one entry. Never delete an entry: supersede it with a new one.

**Statuses**
- **Accepted:** in force.
- **Proposed:** the builder's default. It's in force until the owner objects, and the owner can override it at any time.
- **Superseded by D-NNN:** replaced by a later entry.
- **Rejected:** considered and turned down.

**Who decides**
- **Owner:** product and scope, security posture (spec §2, §8), and the §16 items.
- **Designer:** the choices made in the spec itself (§4).
- **Builder:** the items in §15, plus anything not covered elsewhere that doesn't change product meaning.

## Index

| ID | Decision | Status |
|---|---|---|
| D-001 | VS Code extension on both registries, three providers | Accepted |
| D-002 | Sanctioned data sources only (Approach A) | Accepted |
| D-003 | Claude usage through the status-line bridge, never the login token | Accepted |
| D-004 | No background daemon; cross-window single-flight | Accepted |
| D-005 | The extension never refreshes vendor tokens | Accepted |
| D-006 | "Locked" means a limit is exhausted; `overage` status | Accepted (open to correction) |
| D-007 | Bridge script design | Accepted |
| D-008 | The Claude connection is not an extension setting | Accepted |
| D-009 | Framework-free webview with strict CSP | Accepted |
| D-010 | Tolerant zod schemas and the probe canary | Accepted |
| D-011 | Build and dependency budget | Accepted |
| D-012 | `extensionKind: ["workspace", "ui"]` | Accepted |
| D-013 | Refresh cadence | Accepted |
| D-014 | Source layout and layer boundaries | Proposed |
| D-015 | Toolchain: npm, Node, esbuild target, tsconfigs | Proposed |
| D-016 | Linting and formatting | Proposed |
| D-017 | Test stack and coverage thresholds | Proposed |
| D-018 | `settings.json` writer without a dependency | Proposed |
| D-019 | TOML parser: `smol-toml` | Proposed |
| D-020 | Bridge reads the previous command from a plain-text file | Proposed |
| D-021 | Path settings are machine-scoped | Proposed |
| D-022 | Kimi origin must be our loopback port | Proposed |
| D-023 | Versioning and pre-releases | Proposed |
| D-024 | Branching and commit convention | Proposed |
| D-025 | CI security and supply-chain controls | Proposed |
| D-026 | No git hooks in v1 | Proposed |
| D-027 | Extension name: AI Gauge | Accepted |
| D-028 | Marketplace publishing through Trusted Publishing, not a PAT | Proposed |
| D-029 | `shared/` and `webview/` may type-import `core/types` | Proposed |
| D-030 | Credential path literals are allowed only in `src/infra/paths.ts` and tests | Proposed |
| D-031 | A configured binary path is used alone | Proposed |
| D-032 | The Phase 1 probe covers the Claude cache and agy only | Proposed |
| D-033 | Display never rounds up to 100% | Proposed |
| D-034 | Status-bar severity | Proposed |
| D-035 | The host sends a display-ready view model | Proposed |
| D-036 | Codicons ship from `@vscode/codicons` in `dist/codicons/` | Proposed |
| D-037 | VS Code adapter files are covered by integration (G7), not unit coverage | Proposed |
| D-038 | CJS bundles use the `.cjs` extension | Proposed |
| D-039 | Text files use LF on every OS | Proposed |
| D-040 | Branch protection with repository rulesets | Accepted |

## Entry template

```markdown
### D-NNN Title
- **Status:** Proposed | Accepted | Superseded by D-NNN | Rejected · **Date:** YYYY-MM-DD · **By:** owner | designer | builder · **Spec:** §n
- **Context:** the problem and the constraints.
- **Decision:** what we do.
- **Consequences:** what it costs or enables, and what must now be true.
- **Alternatives:** what was rejected, and why.
```

---

## Accepted (from spec v1.1, 2026-12-16)

### D-001 VS Code extension on both registries, three providers
- **Status:** Accepted · **By:** owner · **Spec:** §4, §12.2
- **Decision:** A pinnable VS Code extension covering Claude Code, Kimi Code and agy. It shows subscription, usage and models, and is published on both the VS Code Marketplace and Open VSX.
- **Consequences:** It has to work in Cursor, Windsurf, VSCodium and Antigravity IDE, which install from Open VSX.

### D-002 Sanctioned data sources only (Approach A)
- **Status:** Accepted · **By:** designer · **Spec:** §4
- **Decision:** Kimi and agy data come through their own CLIs. Claude data comes through its documented status-line feed plus the usage cache Claude Code writes.
- **Alternatives:** B, CLI only: rejected, because only agy has a usage command. C, a daemon: see D-004. D, Claude's login token: see D-003. E, token refresh: see D-005.

### D-003 Claude usage through the status-line bridge, never the login token
- **Status:** Accepted · **By:** owner · **Spec:** §2, §4 (Approach D rejected)
- **Context:** Anthropic's legal and compliance page says third-party developers "may not collect, store, or intermediate Claude.ai credentials or session tokens".
- **Consequences:**
  - Claude numbers update only while Claude Code is in use.
  - Scoped limits and extras come from the cache, which can be hours old, and are labelled with their age (§17).
  - Marketplace scanners won't see anything that looks like a credential stealer.

### D-004 No background daemon; cross-window single-flight
- **Status:** Accepted · **By:** designer · **Spec:** §4 (C rejected), §7.4
- **Decision:** No per-OS service. Windows share work through `snapshot.json` and `refresh.lock` in `globalStorageUri`. Claude needs no lock.

### D-005 The extension never refreshes vendor tokens
- **Status:** Accepted · **By:** designer · **Spec:** §4 (E rejected)
- **Context:** Refreshing means reading credentials, and refresh-token rotation could sign the user out of the CLI.

### D-006 "Locked" means a limit is exhausted; `overage` status
- **Status:** Accepted, open to correction · **By:** designer · **Spec:** §2, §6.3
- **Decision:** `locked` means some applicable limit is at or above 100% (or a Claude `locked_reason` is set). `overage` means paid extra usage covers every blocking limit.
- **Alternatives:** "Upgrade to unlock" lists. Rejected: no vendor exposes plan model lists, and a hand-kept list would go stale.

### D-007 Bridge script design
- **Status:** Accepted · **By:** designer · **Spec:** §6.1.1
- **Decision:** A shell script (`.ps1` on Windows) at a stable path, `~/.ai-gauge/bin/`, rewritten when its hash differs from the bundled copy. It never parses JSON, always exits 0, never writes to stderr, and passes the user's previous status line through.

### D-008 The Claude connection is not an extension setting
- **Status:** Accepted · **By:** designer · **Spec:** §11
- **Decision:** "Connected" is the state of Claude's own `settings.json`, so a workspace can't turn it on.

### D-009 Framework-free webview with strict CSP
- **Status:** Accepted · **By:** designer · **Spec:** §7.5
- **Decision:** Plain TypeScript, DOM and CSS, with `--vscode-*` variables and codicons. CSP is `default-src 'none'` with nonce scripts.

### D-010 Tolerant zod schemas and the probe canary
- **Status:** Accepted · **By:** designer · **Spec:** §9
- **Decision:** Unknown fields are ignored and non-essential fields are optional. A schema failure produces the `error` state. `npm run probe` runs before every release.

### D-011 Build and dependency budget
- **Status:** Accepted · **By:** designer · **Spec:** §12.1
- **Decision:** Strict TypeScript bundled with esbuild into `dist/extension.js` and `dist/webview.js`. The only runtime dependencies are `zod` and a TOML parser. The bundle stays under 300 KB, and there's one platform-neutral `.vsix`.

### D-012 `extensionKind: ["workspace", "ui"]`
- **Status:** Accepted · **By:** designer · **Spec:** §10
- **Decision:** The extension runs where the workspace and the CLIs live, normally the remote.

### D-013 Refresh cadence
- **Status:** Accepted · **By:** designer · **Spec:** §7.3
- **Decision:**
  - Kimi and agy poll every 3 min (minimum 1) and skip ticks while the window is unfocused.
  - The `agy models` result is cached for 60 min.
  - Each provider has a 20 s budget.
  - Claude is event-driven.

## Accepted (owner decisions after spec v1.1)

### D-027 Extension name: AI Gauge
- **Status:** Accepted · **Date:** 2026-12-16 · **By:** owner · **Spec:** §16 (resolves O-1)
- **Decision:** The extension is called **AI Gauge**. Identifiers derived from it:
  - display name `AI Gauge`, package `name` `ai-gauge`, extension ID `<publisher>.ai-gauge` (publisher pending O-2)
  - command and setting prefix `aiGauge.*`, view id `aiGauge.view`, command titles "AI Gauge: …"
  - data directory `~/.ai-gauge/`, with the bridge at `~/.ai-gauge/bin/claude-statusline.sh`
- **Consequences:**
  - The spec is bumped to v1.2, with the name and these identifiers updated throughout.
  - The identifiers are public once the first pre-release ships, so they must never be renamed after that.
  - Check that the name is free on both registries when the publisher is created (O-2).
  - VS Code renders view container titles in capitals, so the sidebar shows "AI GAUGE".

---

## Proposed (builder defaults, 2026-12-16)

### D-014 Source layout and layer boundaries
- **Status:** Proposed · **By:** builder · **Spec:** §7.2, §15
- **Decision:** The layout and dependency rules in AGENTS §3: a pure `core/`, a single I/O layer `infra/`, `providers/` working through ports, and only `host/` plus `extension.ts` importing `vscode`. Enforced with ESLint `no-restricted-imports`.
- **Consequences:**
  - The core can be unit-tested without VS Code.
  - The "no credentials, no network" guarantees can be tested by spying on one layer.
  - The fs port can refuse banned paths at runtime.

### D-015 Toolchain
- **Status:** Proposed · **By:** builder · **Spec:** §12.1
- **Decision:**
  - npm with a committed `package-lock.json`. CI uses `npm ci`.
  - Node LTS ≥ 22 for tooling.
  - esbuild with `--platform=node --format=cjs --target=node20 --external:vscode` for the extension, and a browser target for the webview.
  - TypeScript configs: a base config plus `extension`, `webview` and `test` configs. The webview gets the DOM lib; the extension doesn't.
- **Consequences:** Extension code can't accidentally use DOM types, and webview code can't use Node types.

### D-016 Linting and formatting
- **Status:** Proposed · **By:** builder
- **Decision:**
  - ESLint flat config with `typescript-eslint` `strictTypeChecked` and `stylisticTypeChecked`, `@vitest/eslint-plugin`, and `@eslint-community/eslint-plugin-eslint-comments`, run with `--max-warnings 0`.
  - Prettier (`singleQuote: true`, `printWidth: 100`).
  - `shellcheck` for the `.sh` bridge and PSScriptAnalyzer for the `.ps1` bridge.
- **Consequences:** Rules in STANDARDS §7. Disabling a security rule isn't allowed.

### D-017 Test stack and coverage thresholds
- **Status:** Proposed · **By:** builder · **Spec:** §13
- **Decision:**
  - vitest with `@vitest/coverage-v8`. Unit tests sit next to the code.
  - Thresholds: `src/core/**` at least 90% lines and branches; all of `src/` at least 80% lines and 75% branches.
  - Integration tests with `@vscode/test-electron` (`xvfb-run` on Linux CI).
  - Automated accessibility checks with `axe-core` on webview states rendered in jsdom.
- **Consequences:** Thresholds only go up. jsdom can't compute colour contrast, so contrast stays a manual check.

### D-018 `settings.json` writer without a dependency
- **Status:** Proposed · **By:** builder · **Spec:** §6.1.2, §15
- **Decision:**
  1. `JSON.parse` the file, detecting its indentation (tabs or the space width) and whether it ends with a newline.
  2. Replace `statusLine` in place, or append it.
  3. `JSON.stringify` with the detected indentation, then write atomically.

  If parsing fails (including when the file has comments), abort and show the manual snippet, as §6.1.2 requires.
- **Consequences:** No third runtime dependency. Key order is preserved for normal string keys. Integer-like keys would be reordered by JavaScript, but Claude's settings don't use them.
- **Alternatives:** `jsonc-parser`. Rejected: it's a runtime dependency beyond the §12.1 budget, and comment-preserving edits aren't required.

### D-019 TOML parser: `smol-toml`
- **Status:** Proposed · **By:** builder · **Spec:** §12.1, §15
- **Decision:** `smol-toml` (it's named in the spec, has no dependencies and supports TOML 1.0). Check its bundle-size impact in Phase 4.

### D-020 Bridge reads the previous command from a plain-text file
- **Status:** Proposed · **By:** builder · **Spec:** §6.1.1, §6.1.2
- **Context:** §6.1.1 says the bridge never parses JSON, yet the previous status line is saved as JSON (`claude-prev-statusline.json`), so the script can't read the command out of it.
- **Decision:**
  - At Connect, also write the previous `command` string to `~/.ai-gauge/claude-prev-command` (`0600`).
  - The bridge runs it with `sh -c` (the PowerShell equivalent on Windows) and pipes in the same stdin.
  - The JSON file stays the source for restoring on Disconnect, and Disconnect deletes both files.
- **Consequences:** We have to confirm that Claude Code runs status-line commands through a shell, so the semantics match (see MEMORY "Not yet verified").

### D-021 Path settings are machine-scoped
- **Status:** Proposed · **By:** builder · **Spec:** §8, §11
- **Context:** `aiGauge.kimi.path`, `aiGauge.agy.path` and `aiGauge.claude.configDir` decide what we execute and where Connect writes. A cloned repository's `.vscode/settings.json` could point them at a malicious binary or directory.
- **Decision:**
  - Give these three settings `"scope": "machine"`.
  - Declare `capabilities.untrustedWorkspaces: { "supported": "limited", "restrictedConfigurations": [those three] }`.
- **Consequences:** Users can set them only in user (or remote) settings. This is the same reasoning as D-008.

### D-022 Kimi origin must be our loopback port
- **Status:** Proposed · **By:** builder · **Spec:** §6.2, §7.1
- **Decision:** Before sending Kimi's bearer token, require the ready line's `origin` to be exactly `http://127.0.0.1:<the port we chose>`. Otherwise kill the child and report `error`.
- **Consequences:** The no-outbound-network guarantee holds even if Kimi's output changes.

### D-023 Versioning and pre-releases
- **Status:** Proposed · **By:** builder · **Spec:** §12.3
- **Context:** The VS Code Marketplace accepts only `major.minor.patch`, so a version like `1.0.0-beta.1` can't be published.
- **Decision:**
  - `package.json` always holds plain `X.Y.Z`.
  - Odd minor versions are pre-releases, published with `--pre-release` to both registries. Even minor versions are stable.
  - Stable tags are `vX.Y.Z`. A pre-release tag is `vX.Y.Z-beta`, as in §12.3. The suffix only selects the flag, and `package.json` still says `X.Y.Z`.
  - The release workflow checks that the tag matches `package.json`.

### D-024 Branching and commit convention
- **Status:** Proposed · **By:** builder
- **Decision:**
  - Work on `dev` or short-lived branches off it. PRs target `main`, and release tags go on `main`.
  - Conventional Commits with the scopes in AGENTS §12. AI agents commit only when asked.

### D-025 CI security and supply-chain controls
- **Status:** Proposed · **By:** builder · **Spec:** §8, §12.3, §12.4
- **Decision:**
  - Checks: `npm audit --omit=dev --audit-level=high`, a secret scan (gitleaks), CodeQL once the repository is public, a fixture redaction check, and a `.vsix` content allowlist.
  - Dependabot for npm and GitHub Actions.
  - Actions pinned by commit SHA, and workflows default to `permissions: contents: read`.
  - `OVSX_PAT` is available only in a protected `release` environment. The Marketplace uses Trusted Publishing, with no stored token (D-028; amended 2026-12-17).

### D-026 No git hooks in v1
- **Status:** Proposed · **By:** builder
- **Decision:** Run `npm run check` locally before pushing; CI is the authority. No husky or lint-staged.
- **Consequences:** Fewer dev dependencies. Hooks can be skipped anyway, so CI has to be the gate regardless.

### D-028 Marketplace publishing through Trusted Publishing, not a PAT
- **Status:** Proposed · **Date:** 2026-12-17 · **By:** builder · **Spec:** §12.2, §12.3
- **Context:** The spec's Marketplace setup relies on an Azure DevOps global PAT. Those can't be created since 15 March 2026 and stop working on 27 January 2027, which is before v1 can ship. The VS Code docs now recommend federated identity, which for GitHub Actions means Marketplace Trusted Publishing.
- **Decision:**
  - `release.yml` publishes to the Marketplace with `npx @vscode/vsce publish --oidc --packagePath <vsix>` (vsce 4.0.0 or later, Node 22 or later).
  - Only that job gets `permissions: id-token: write`, and the publisher gets a Trusted Publishing policy for this repository and workflow.
  - Open VSX keeps its access token (`OVSX_PAT`) in the protected `release` environment.
- **Consequences:**
  - There's no Marketplace secret to store, leak or rotate.
  - Spec §12.2 and §12.3 still describe the PAT and need updating, which needs the owner's approval.
  - One report says federated publishing fails for personal-account publishers. If it does, upload the `.vsix` on the publisher management page by hand (WORKFLOWS §9).
- **Alternatives:**
  - Azure DevOps PAT: being retired.
  - `vsce publish --azure-credential` with a Microsoft Entra ID managed identity: aimed at Azure Pipelines, and more setup for no benefit here.

### D-029 `shared/` and `webview/` may type-import `core/types`
- **Status:** Proposed · **Date:** 2026-12-17 · **By:** builder · **Spec:** §7.2, §7.5
- **Context:** The webview and host need the same snapshot and message types, but runtime core code must not reach the webview bundle.
- **Decision:** `shared/` and `webview/` may type-import `core/types`; runtime core imports remain forbidden.
- **Consequences:** Type imports are erased by esbuild, so no core code reaches the webview bundle. ESLint permits these imports only with `import type`.

### D-030 Credential path literals are allowed only in `src/infra/paths.ts` and tests
- **Status:** Proposed · **Date:** 2026-12-17 · **By:** builder · **Spec:** §8
- **Context:** The runtime refusal in `infra/paths` must name the credential paths it refuses, and refusal tests must construct those paths inside temporary homes.
- **Decision:** The credential-literal lint ban exempts `src/infra/paths.ts` and every `**/*.test.ts` file; it applies everywhere else in `src/**` and `scripts/**`.
- **Consequences:** Production path literals stay centralised, while tests can prove credential refusal without touching a real home. Both exemptions live in the ESLint config, not in disable comments.

### D-031 A configured binary path is used alone
- **Status:** Proposed · **Date:** 2026-12-17 · **By:** builder · **Spec:** §10, §11
- **Context:** A user-configured `aiGauge.<tool>.path` selects the exact executable to run. If it is missing or not executable, silently using another binary would hide the configuration problem and run a tool the user did not select.
- **Decision:** When a binary path setting is set, resolve only that path. Search `PATH` and the platform fallbacks only when the setting is unset.
- **Consequences:** A missing configured executable produces an unresolved binary that the caller can report; it never falls through to another installation.
- **Alternatives:** Silently continuing to `PATH` and fallbacks was rejected because it conceals a broken setting and can execute an unintended binary.

### D-032 The Phase 1 probe covers the Claude cache and agy only
- **Status:** Proposed · **Date:** 2026-12-17 · **By:** builder · **Spec:** §7.3, §9
- **Context:** The Claude feed needs the bridge arriving in Phase 3, and Kimi needs the `kimi web` lifecycle arriving in Phase 4. Phase 1 already has the Claude cache and agy schemas.
- **Decision:** The Phase 1 probe validates the Claude account and cache plus agy usage and models. The Claude feed and Kimi always skip with their phase notes.
- **Consequences:** The probe can capture redacted Claude cache and agy fixtures now. Feed and Kimi validation join the probe with their provider phases.
- **Alternatives:** Probing the feed or Kimi without their bridge and process lifecycle was rejected because those sources are not available in Phase 1.

### D-033 Display never rounds up to 100%
- **Status:** Proposed · **Date:** 2026-12-17 · **By:** builder · **Spec:** §5.1, §6
- **Context:** "100%" next to a model that's still available would read as a contradiction.
- **Decision:** Display percentages are rounded except that values below 100 show at most `99%`; only values at or above 100 can show `100%` or more.
- **Consequences:** A value such as 99.6% displays as `99%`, preserving the visual distinction between nearly exhausted and exhausted limits. The precise domain value remains unchanged.
- **Alternatives:** Ordinary rounding for every value was rejected because it can display 100% while the underlying usage is still below 100%.

### D-034 Status-bar severity
- **Status:** Proposed · **Date:** 2026-12-17 · **By:** builder · **Spec:** §5.2, §6.3
- **Context:** The status bar takes the worst severity across providers, while paid extra usage can keep models usable at an exhausted limit.
- **Decision:** A locked model forces `critical`. An account-wide active limit at or above 100% counts as `warning` when every applicable model is on `overage`; otherwise its percentage determines severity normally.
- **Consequences:** Model locks remain visible through both the lock icon and critical severity, while fully covered exhaustion does not present usable models as critically blocked.

### D-035 The host sends a display-ready view model
- **Status:** Proposed · **Date:** 2026-12-17 · **By:** builder · **Spec:** §5.1, §7.5
- **Context:** Relative ages and reset times change while the view is open. The webview needs one rendering contract without taking on domain formatting or runtime core dependencies.
- **Decision:** The host uses `core/` to build a display-ready `ViewModel` and sends it as `{type:'snapshot', data}`. The webview sends `{type:'ready'}` when it can receive snapshots, and the host re-posts the view model every 60 seconds while the view is visible.
- **Consequences:** The webview never formats usage data, so the formatters stay in `core/`. Re-posting keeps relative times current without a webview timer.
- **Alternatives:** Sending raw snapshots for the webview to format was rejected because it would duplicate or bundle core formatting in the browser. Posting only on snapshot changes was rejected because relative times would become stale between refreshes.

### D-036 Codicons ship from `@vscode/codicons` in `dist/codicons/`
- **Status:** Proposed · **Date:** 2026-12-17 · **By:** builder · **Spec:** §7.5, §12.1
- **Context:** The webview uses codicons for severity and model status. Its stylesheet needs the codicon font under the extension's own content-security-policy source, within the 300,000-byte `dist/` budget.
- **Decision:** The build copies `codicon.css` and `codicon.ttf` from `@vscode/codicons` side by side into `dist/codicons/`. They are bundled assets, not a runtime import. The measured `dist/` total is 279,619 bytes (budget 300,000). The codicon CSS is 38,876 bytes and the font is 149,508 bytes, for a combined codicon cost of 188,384 bytes.
- **Consequences:** The CSS's relative font URL resolves locally with no remote resource or extra runtime dependency. The copied assets count toward the bundle-size gate.
- **Alternatives:** Importing the package into the JavaScript bundle was rejected because these are static CSS and font assets. Drawing substitute icons was rejected because it would duplicate the codicon set and add maintenance without reducing the asset requirement.

### D-037 VS Code adapter files are covered by integration (G7), not unit coverage
- **Status:** Proposed · **Date:** 2026-12-17 · **By:** builder · **Spec:** §13
- **Context:** The extension entry point and the view, status-bar and command adapters wire tested modules to live VS Code APIs. Mocking those APIs for unit coverage would not verify activation, command registration, webview HTML or the status bar in an extension host.
- **Decision:** Exclude `src/extension.ts`, `src/host/view-provider.ts`, `src/host/status-bar.ts`, `src/host/commands.ts` and `src/webview/main.ts` from unit coverage. Cover the adapters with the G7 integration suite, keep them thin, and leave testable logic in the already-tested modules.
- **Consequences:** Unit coverage measures the pure and infrastructure logic without counting VS Code composition code. The integration suite is required to verify the wiring end to end.
- **Alternatives:** Mocking VS Code in unit tests was rejected because it duplicates the API surface without exercising the real extension host. Lowering the coverage thresholds was rejected because the tested modules retain their existing gates.

### D-038 CJS bundles use the `.cjs` extension
- **Status:** Proposed · **Date:** 2026-12-17 · **By:** builder · **Spec:** §12.1, §13
- **Context:** `package.json` sets `type: module`, so Node treats a `.js` file as ESM even when esbuild emits CJS. VS Code 1.90 and Mocha load the extension and integration bundles with `require`, which fails for those `.js` files.
- **Decision:** Emit the extension as `dist/extension.cjs` and integration tests as `out/integration/*.test.cjs`. Point `package.json`'s `main`, the integration runner glob and related development references at those filenames.
- **Consequences:** The package remains ESM for scripts and configuration while the extension host and Mocha can require their CJS bundles. The webview remains a browser IIFE bundle named `dist/webview.js`.
- **Alternatives:** Dropping `type: module` was rejected because it breaks the scripts' top-level `await` and Vitest's ESM config loading.

### D-039 Text files use LF on every OS
- **Status:** Proposed · **Date:** 2026-12-17 · **By:** builder · **Spec:** §13
- **Context:** The first hosted CI run failed `format:check` on Windows for all 89 checked files. The Windows runner's Git has `core.autocrlf` on, so checkout converts LF to CRLF, and Prettier's default `endOfLine: "lf"` then rejects every file. Windows contributors would hit the same thing locally.
- **Decision:** A root `.gitattributes` with `* text=auto eol=lf`, so Git checks out text files with LF on every OS and Git's binary detection still leaves binaries alone.
- **Consequences:** `format:check` behaves the same on Linux, macOS and Windows. Files that must keep CRLF would need their own `.gitattributes` line; none exist today, and PowerShell runs `.ps1` files with LF endings.
- **Alternatives:** Setting `endOfLine: "auto"` in Prettier was rejected because it lets mixed line endings into the repo. Turning `core.autocrlf` off in CI only was rejected because it fixes CI but not Windows contributors.

### D-040 Branch protection with repository rulesets
- **Status:** Accepted · **Date:** 2026-12-17 · **By:** owner · **Spec:** §12.4, §13
- **Context:** The repository is public and owned by a personal account, so only the owner and collaborators can push or merge; anyone else can only fork and open a PR. That still left `main` and `dev` open to force pushes, deletion and merges with failing CI. Rulesets on personal-account repositories exempt roles and apps, not named people.
- **Decision:** Two active branch rulesets, set up by the owner in Settings → Rules → Rulesets:
  - **Protect main** (the default branch): block deletion and force pushes. Require a PR with 0 approvals and resolved conversations. Require the checks `check (ubuntu-latest)`, `check (windows-latest)`, `integration`, `package` and `security` from GitHub Actions, without "require branches to be up to date". Bypass: Repository admin, for pull requests only.
  - **Protect dev:** block deletion and force pushes, with no bypass and no PR or check requirement.
  - Actions: fork PR workflows from external contributors wait for the owner's approval.
- **Consequences:**
  - Changes reach `main` only through a PR with those five checks green. Agents work with write access, so they can never bypass.
  - Required check names must match CI job names exactly. Renaming a job or matrix entry means updating the ruleset in the same change, or every PR into `main` waits forever on a check that never reports. A misspelt `secuirty` did exactly that to PR #7 on 2026-12-17.
  - macOS isn't required, because it runs only on pushes to `main`.
  - Raise the approval count once someone other than the author reviews PRs.
- **Alternatives:** Classic branch protection rules were passed over: rulesets stack, can be switched off without being deleted, and anyone with read access can view them. Required approvals were rejected for now because the owner can't approve their own PRs. "Require branches to be up to date" was rejected because every merge from `dev` adds a merge commit that `dev` lacks, so each PR would need an update first. PR and check rules on `dev` were rejected because work is pushed straight to `dev` and CI doesn't run on those pushes.

---

## Open questions

### Owner (§16)
- **O-1** Final extension name. **Resolved 2026-12-16: AI Gauge (D-027).**
- **O-2** Publisher ID. It must be the same and available on both registries. **Deferred to Phase 6 (owner, 2026-12-17)**; use a placeholder `publisher` until then.
- **O-3** Where the GitHub repository lives. §12.4 requires it to be open source.
- **O-4** License. The spec recommends MIT.
- **O-5** Sign-off on spec v1.2. Its status is "ready for owner approval". The owner reconfirmed the name AI Gauge on 2026-12-17.

### Builder
- **B-1** Does any agy CLI command expose the tier name? If not, ship without it (§3.3, §15). Never read agy's state files to find out.
- **B-2** Windows: how does Claude Code invoke status-line commands (PowerShell or Git Bash)? This decides whether Windows gets the `.ps1` or the `sh` bridge (§10).
- **B-3** Windows: if `kimi` or `agy` exists only as a `.cmd` shim, Node won't spawn it without a shell. Find a way to run it that never builds a shell string from user input (Phase 5).
- **B-4** Does `ovsx publish` support `--pre-release`? The Open VSX publishing guide doesn't mention it. Confirm before the first pre-release (D-023).

---

## Iteration log

| Date | Change | Ref |
|---|---|---|
| 2026-12-16 | Repository created | `4ffe93e` |
| 2026-12-16 | Spec v1.1 added (`documents/spec.md`) | `f230424` |
| 2026-12-16 | `CLAUDE.md` and `documents/` AGENTS, MEMORY, DECISIONS, WORKFLOWS and STANDARDS written. D-001 to D-013 recorded from the spec; D-014 to D-026 proposed. | this change |
| 2026-12-16 | Owner named the extension **AI Gauge** (D-027, resolves O-1). Spec bumped to v1.2, with the name and derived identifiers (`aiGauge.*`, `~/.ai-gauge/`) updated throughout. | this change |
| 2026-12-16 | Root `AGENTS.md` added, pointing agents that auto-load it to `documents/` | this change |
| 2026-12-17 | Publishing steps updated for the retirement of Azure DevOps global PATs: the Marketplace now uses Trusted Publishing (D-028). Open VSX checked: no extension is named AI Gauge. | this change |
| 2026-12-17 | ESLint layer and security guards added; `shared/` and `webview/` may type-import `core/types` (D-029), with credential-literal exemptions for `infra/paths` and tests (D-030). | this change |
| 2026-12-17 | Added central paths, credential-refusing read-only file access and binary lookup; configured binary paths are used alone (D-031). | this change |
| 2026-12-17 | Added read-only probe and fixture redaction tooling; Phase 1 covers the Claude cache and agy only (D-032). | this change |
| 2026-12-17 | Added core domain types, limit reset handling, severity and display formatting; display never rounds up to 100% (D-033). | this change |
| 2026-12-17 | Added provider metadata and the status-bar model; locks force critical severity and fully covered overage counts as warning (D-034). | this change |
| 2026-12-17 | Added the display-ready view model and sample snapshots; the host re-posts visible views every 60 seconds (D-035). | this change |
| 2026-12-17 | Added the accessible webview renderer and copied codicon CSS and font assets into `dist/codicons/` (D-036). | this change |
| 2026-12-17 | Wired the VS Code view, status bar, commands, manifest and integration runner on sample data; VS Code adapters use integration coverage (D-037). | this change |
| 2026-12-17 | Fixed extension wiring and reduced the zod bundle; CJS extension and integration bundles now use `.cjs` (D-038). | this change |
| 2026-12-17 | Phase 1 closed out: documented the completed skeleton, real commands and Phase 2 follow-ups. | this change |
| 2026-12-17 | Owner reconfirmed the name AI Gauge. `documents/spec.md` restored to v1.2, after `be897ee` had re-added v1.1 with the working name "Agent Quota". The two versions differ only in the name. | this change |
| 2026-12-17 | First hosted CI run fixes: LF line endings on every OS (D-039), and the PR secret scan gets `GITHUB_TOKEN` with `pull-requests: read`. CI now runs only on PRs into `main` and pushes to `main` (owner). | this change |
| 2026-12-17 | Probe fixture redaction drops `accountUuid`, `organizationUuid` and `userID` at any depth and replaces every UUID with a zero placeholder; the leak check rejects any other UUID. Found when the first capture leaked the Claude cache's `accountUuid`; the leak check caught it and the probe deleted the files. | this change |
| 2026-12-17 | The macOS `check` job runs only on pushes to `main`; PRs check Linux and Windows. Hosted macOS runners went unacquired four times in a row, which left PR runs red without running a step (owner). | this change |
| 2026-12-17 | Dependabot ignores the upgrades held back on purpose (`@types/vscode`, `@types/node` and the Vitest, mocha, `@vscode/test-cli`, `@vscode/test-electron` and TypeScript majors). Its first five PRs proposed exactly those and were closed (owner). | this change |
| 2026-12-17 | Owner protected `main` and `dev` with repository rulesets and made fork PR workflows wait for approval (D-040). | this change |
