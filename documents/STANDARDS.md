# STANDARDS.md: Standards & Gates

This file covers SOLID, OWASP, accessibility, automated tests, linting, typechecking and security checks. Each standard is turned into a concrete rule for this codebase and, wherever possible, an automated **gate**. Rules with no gate are checked in review (§10). Commands are in WORKFLOWS §2, and the reasons behind the choices are in `DECISIONS.md`.

Last updated: 2026-12-16 · Tooling lands in Phase 1. Until then, these gates are the target.

## 1. Gates

| # | Gate | Tool | Local `npm run check` | PR CI | Release |
|---|---|---|---|---|---|
| G1 | Formatting | Prettier | ✓ | ✓ | ✓ |
| G2 | Lint, zero warnings (incl. layer and banned-API rules, and `shellcheck` on the bridge) | ESLint, shellcheck, PSScriptAnalyzer | ✓ | ✓ | ✓ |
| G3 | Typecheck (extension, webview and test configs) | `tsc --noEmit` | ✓ | ✓ | ✓ |
| G4 | Unit, provider contract, connector, bridge and coordination tests | vitest | ✓ | ✓ (Linux, macOS, Windows) | ✓ |
| G5 | Guarantee tests: no credential path opened, no non-loopback request, logs redacted | vitest | ✓ | ✓ (Linux, macOS, Windows) | ✓ |
| G6 | Coverage thresholds (§6) | `@vitest/coverage-v8` | ✓ | ✓ | ✓ |
| G7 | Integration: activation, rendering, commands, CSP present | `@vscode/test-electron` | | ✓ | ✓ |
| G8 | Automated accessibility on every card state | axe-core (jsdom) | ✓ | ✓ | ✓ |
| G9 | Bundle ≤ 300 KB | `check:size` | ✓ | ✓ | ✓ |
| G10 | `.vsix` content allowlist | `vsce package` + `vsce ls` | | ✓ | ✓ |
| G11 | No high or critical advisories in runtime dependencies | `npm audit --omit=dev --audit-level=high` | | ✓ | ✓ |
| G12 | Secret scan | gitleaks | | ✓ | ✓ |
| G13 | Fixture redaction | `check:fixtures` | ✓ | ✓ | ✓ |
| G14 | Static analysis | CodeQL (once the repository is public) | | ✓ | ✓ |
| G15 | Live sources match the schemas | `npm run probe` (owner machine) | | | ✓ |
| G16 | Manual release checklist | WORKFLOWS §9 | | | ✓ |

**Every gate blocks.** A failing gate gets fixed, never bypassed.
- Lowering a threshold or disabling a rule needs a `DECISIONS.md` entry.
- An `eslint-disable` comment needs a written reason. Security and layer rules can't be disabled at all.
- `@ts-ignore` is banned. `@ts-expect-error` is allowed only in tests, with a reason.

## 2. Definition of Done (every PR)

- [ ] The behaviour matches the cited spec sections, and any deviation is logged in `DECISIONS.md`.
- [ ] `npm run check` passes locally and CI is green.
- [ ] New logic has tests, and each bug fix has a regression test.
- [ ] No new runtime dependency, or there's a `DECISIONS.md` entry for it.
- [ ] No new file read beyond the MEMORY local files map, no new network access, and no new vendor-file write.
- [ ] Logs, the snapshot and fixtures contain no tokens, emails or raw vendor payloads.
- [ ] User-visible change → `CHANGELOG.md`. New fact → `MEMORY.md`. New choice → `DECISIONS.md`.
- [ ] UI change: checked by keyboard and with a screen reader, in light, dark and high-contrast themes.

## 3. SOLID, applied here

| Principle | Rule in this codebase | Checked by |
|---|---|---|
| **Single responsibility** | Each module has one job: normalisers only map data; providers only fetch and delegate; `ClaudeConnector` only owns the `settings.json` edits and the bridge install; `RefreshCoordinator` only schedules, locks and enforces budgets; `SnapshotStore` only persists; the webview only renders and posts intents. A module that both does I/O and computes a domain result gets split. | review |
| **Open/closed** | Adding a provider means a new `UsageProvider`, a registry entry, and display metadata (name, status-bar letter) on the provider itself. No `switch (providerId)` outside the registry. | review |
| **Liskov substitution** | Every provider passes one shared contract suite: it never throws, it honours `AbortSignal` within its budget, it returns a valid `ProviderSnapshot` for every `CardState` it can produce, and it leaves no child process behind. | G4 |
| **Interface segregation** | Ports stay small: `FileReader`, `FileWatcher`, `AtomicWriter`, `ProcessRunner`, `LoopbackHttp`, `Clock`, `Logger`. Each provider receives only the ports it needs. Claude gets no `ProcessRunner`, and agy gets no `LoopbackHttp`. | G3, review |
| **Dependency inversion** | Providers, the connector and the coordinator depend on ports. The Node and VS Code implementations are injected in `extension.ts`, without a DI framework. | G2 (`no-restricted-imports`) |

Keep it small: no plugin system, no generic provider DSL, and no abstraction the spec doesn't need yet.

## 4. Security (OWASP)

### Threat model
- **Assets:**
  - the user's vendor accounts and credentials
  - their Claude `settings.json`
  - their machine (Claude Code runs our bridge script after every reply)
  - their identity (email, organization)
- **Untrusted input:**
  - every vendor file and every CLI output
  - our own `snapshot.json` and lock (other processes can write there)
  - webview messages
  - workspace settings (a cloned repository controls `.vscode/settings.json`)
  - environment variables (`PATH`, `CLAUDE_CONFIG_DIR`)
- **Trust boundaries:**
  - extension host ↔ webview
  - extension host ↔ child processes
  - extension ↔ Claude Code, through the bridge and `settings.json`

### Mapping to the OWASP Top 10 (2021), plus exceptional conditions

| Category | Risk here | Control | Gate |
|---|---|---|---|
| A01 Broken access control | Reading credential files. Workspace settings redirecting executables or the config dir. Path traversal. | Banned paths refused by the fs port at runtime and by lint. Path settings `scope: machine` with `restrictedConfigurations` (D-021). Paths built only from fixed names. | G2, G5 |
| A02 Cryptographic failures / sensitive data exposure | Tokens or identity in logs, the snapshot, fixtures, the `.vsix`, or on a shared screen | Redacting logger; snapshot holds normalised data only; identity shown only on hover; Kimi ready token kept in memory only; fixture redaction; package allowlist | G5, G10, G12, G13 |
| A03 Injection | Command injection through spawn; shell injection in the bridge; XSS in the webview | Argument arrays with `shell: false` and fixed commands only. The bridge quotes every variable, never evaluates input, and runs only the user's own saved command. The webview uses `textContent` only, a strict CSP and nonce scripts. | G2, G4 (bridge), G7 (CSP) |
| A04 Insecure design | Features that would need credentials or vendor write access | The §2 anti-goals. A new data source needs owner approval and a `DECISIONS.md` entry. | review |
| A05 Security misconfiguration | Loose CSP; wide `localResourceRoots`; permissive file modes | `default-src 'none'`; roots limited to `dist/` and `media/`. `~/.ai-gauge` `0700`, script `0700`, data `0600`, re-checked on activation. Writes never follow symlinks. | G4, G7 |
| A06 Vulnerable and outdated components | Vulnerable or malicious npm packages or GitHub Actions | Two runtime dependencies; lockfile with `npm ci`; `npm audit`; Dependabot; actions pinned by SHA | G11, review |
| A07 Identification and authentication failures | Signing the user out; token misuse | Credentials are never refreshed, rotated or touched; Kimi refreshes its own login; the Kimi ready token is never stored | G5, review |
| A08 Software and data integrity failures | A tampered bridge script (Claude Code executes it) or tampered snapshot or lock | Bridge hash check and rewrite on activation. The snapshot is parsed with zod like any other input. All writes are atomic. | G4 |
| A09 Security logging and monitoring failures | Logs that are useless or that leak | Levels; redaction on every line; provider, state and duration logged on each refresh | G4, G5 |
| A10 Server-side request forgery | The Kimi bearer token sent to a host other than loopback | The origin must be `http://127.0.0.1:<chosen port>` (D-022); network-spy test | G5 |
| Exceptional conditions | Crashes, partial wrong numbers, orphaned processes | Providers never throw; a schema failure produces `error`; timeouts everywhere; kill in `finally`; `deactivate()` kills stragglers | G4 |

### Banned patterns

Enforced by lint (`no-restricted-syntax` / `no-restricted-imports`) and, for paths, at runtime by the fs port.
- **Credential paths:** `.credentials.json`, `.kimi-code/credentials`, and Keychain access (`security find-generic-password`, `keytar`). Add agy's credential paths once they're known from agy's docs, never by browsing agy's state.
- **Process APIs:** `child_process.exec`, `execSync`, `spawnSync` and `shell: true` anywhere. Any `child_process` import outside `infra/process`.
- **Network:** `fetch`, `http`/`https`/`net` imports outside `infra/loopback-http`.
- **Webview:** `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, `eval` and `new Function`.

### Automated security checks
- **G11 dependency audit:** high and critical advisories in runtime dependencies block merging. Dev-only advisories are handled through Dependabot PRs.
- **G12 secret scan:** runs over every PR's commits.
- **G13 fixture redaction:** blocks emails, JWTs (`eyJ…`), `sk-` keys, bearer strings, avatar URLs, and non-placeholder values in identity fields.
- **G10 `.vsix` allowlist:** the package may contain only `package.json`, `README.md`, `CHANGELOG.md`, `LICENSE`, `dist/**` (no `*.map`), `resources/**` and `media/**`. Never `src/`, `test/` or `.env*`.
- **G14 CodeQL:** the default JavaScript/TypeScript query suite.

## 5. Accessibility (WCAG 2.2 AA)

### Webview
- **Semantics:** each card is a `<section>` headed by the provider name (`h2`). Limits are a list. Every action is a real `<button>`.
- **Bars:** the percentage is always visible as text. Each bar has `role="meter"` with `aria-valuenow`, `aria-valuemin` and `aria-valuemax`, and the §7.5 label ("Weekly limit, 15 percent used, resets Tuesday").
- **Never colour alone:**
  - Severity also shows as a codicon plus a text label.
  - A locked model shows a lock icon and "unlocks in …".
  - An overage model shows "using extra credits".
- **Keyboard:** every action is reachable with Tab and activates with Enter or Space. Focus is visible (`--vscode-focusBorder`), the order is logical, and there are no traps.
- **Contrast:** colours come only from theme variables, never hard-coded values. Check Dark+, Light+, High Contrast Dark and High Contrast Light.
- **Time:** a relative time ("in 2h 14m") puts the absolute timestamp in its accessible name, not only in a `title` tooltip, because tooltips can't be reached by keyboard or screen reader.
- **Updates:** a refresh never moves focus and isn't announced. Stale and error banners use `role="status"`.
- **Motion:** no animation unless it's inside `@media (prefers-reduced-motion: no-preference)`.
- **Reflow:** works at 200% zoom and at the narrowest sidebar width.
- **Language:** `<html lang="en">`.

### Status bar
- `accessibilityInformation.label` spells everything out, e.g. "Claude 15 percent, Kimi 33 percent, Antigravity 0 percent. A Claude model is locked." Never "C 15%".

### Gates
- **G8:** axe-core runs against every card state rendered in jsdom. Contrast is excluded, because jsdom can't compute it.
- **Manual, every UI PR:** keyboard and high-contrast themes.
- **Manual, every release:** a screen-reader pass with Orca on Linux, plus NVDA and VoiceOver once those platforms leave preview.

## 6. Automated tests

**Required suites.** These cover spec §13:

| Suite | Must cover |
|---|---|
| Unit (`core/`) | normalisers on fixtures; Claude source merge (newer source wins per window, scoped limits from the cache, per-row age); the past-reset rule; locks and overage (with several blockers, the latest reset wins); severity; reset formatting across timezones; Kimi badge parsing; status-bar text; log redaction |
| Provider contract | the same suite run against Claude, Kimi and agy (§3, Liskov) |
| Providers | Kimi: ready-line timeout, port retry, child always killed, error envelope, stale fallback. agy: non-zero exit, malformed JSON, `models` output with noise lines. Claude: feed only, cache only, both, neither; re-render on file-watch. |
| Connector | `mergeStatusLineSetting`: no existing `statusLine`; existing entry kept and restored with its extra fields; malformed file aborts with no write; other keys and indentation preserved; Disconnect after a user edit leaves it alone; backup written before any change |
| Bridge | atomic save; previous command gets the same stdin and its stdout passes through; exits 0 with no stderr when the directory isn't writable; under 100 ms; no JSON tools needed |
| Guarantees (G5) | fs spy over a full refresh of all providers; network spy; redaction |
| Coordination | two simulated windows cause one Kimi or agy fetch; a stale lock is broken after 60 s |
| Accessibility (G8) | axe-core on every `CardState` |
| Integration (G7) | activation, the view renders a snapshot, refresh and connect commands, CSP present, no child process spawned during activation |

**Coverage thresholds (G6, v8):** `src/core/**` at least 90% lines and 90% branches; all of `src/` at least 80% lines and 75% branches. Thresholds only go up.

**Rules**
- **Deterministic:** inject `now`, pass `timeZone` explicitly, and use fake timers, never real sleeps.
- **Hermetic:** temp directories, fake binaries, no real home directory, no network.
- **Guarantee and contract suites** run on all three operating systems and can never be skipped.
- **No `.only` or `.skip`** (lint), and no test retries. Fix a flaky test or delete it.
- **Test names state behaviour:** "uses the latest reset among blocking limits", not "test locks 3".

## 7. Linting & formatting

- **ESLint** uses a flat config (`eslint.config.mjs`): `typescript-eslint` `strictTypeChecked` and `stylisticTypeChecked`, `@vitest/eslint-plugin` recommended, and `@eslint-community/eslint-plugin-eslint-comments` (`require-description`). Run with `--max-warnings 0 --report-unused-disable-directives`.
- **Rules that matter most here:**
  - `@typescript-eslint/no-floating-promises` and `no-misused-promises`
  - `@typescript-eslint/switch-exhaustiveness-check`
  - `@typescript-eslint/no-explicit-any` and `no-non-null-assertion`
  - `@typescript-eslint/consistent-type-imports`
  - `no-restricted-exports` (no default exports)
  - `no-console` (use the logger)
  - `no-restricted-imports`, per layer through `files` overrides (AGENTS §3)
  - `no-restricted-syntax` for the banned patterns in §4
  - `vitest/no-focused-tests` and `vitest/no-disabled-tests`
- **Prettier:** `singleQuote: true`, `printWidth: 100`, otherwise defaults. An `.editorconfig` covers the files Prettier doesn't format.
- **Bridge scripts:** `shellcheck` for `claude-statusline.sh` and PSScriptAnalyzer for `claude-statusline.ps1`, both in G2.

## 8. Typechecking

`tsconfig.base.json`:

```jsonc
{
  "compilerOptions": {
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "noImplicitOverride": true,
    "noImplicitReturns": true,
    "noFallthroughCasesInSwitch": true,
    "noPropertyAccessFromIndexSignature": true,
    "isolatedModules": true,
    "verbatimModuleSyntax": true,
    "forceConsistentCasingInFileNames": true,
    "skipLibCheck": true,
    "target": "ES2022",
    "module": "preserve",
    "moduleResolution": "bundler",
    "noEmit": true        // esbuild emits; tsc only checks
  }
}
```

- **`tsconfig.extension.json`:** `lib: ["ES2022"]`, `types: ["node", "vscode"]`. Covers `src/` except `webview/`.
- **`tsconfig.webview.json`:** `lib: ["ES2022", "DOM"]`, no Node types. Covers `src/webview/` and `src/shared/`.
- **`tsconfig.test.json`:** extends the extension config and adds the test files.
- `npm run typecheck` runs all three, and G3 fails on any error.
- **`@types/vscode`** stays pinned to the `engines.vscode` floor (`^1.90.0`). `vsce` rejects newer types.

## 9. Performance budgets

| Budget | Limit | Checked by |
|---|---|---|
| Bundle (`dist/` total) | ≤ 300 KB | G9 |
| Activation | No I/O beyond `detect()` and the bridge hash check; no network; no child process | G7 |
| Bridge script | Well under 100 ms, not counting the user's own command | G4 |
| Kimi ready line | 10 s, then kill | G4 |
| Provider fetch | 20 s hard budget | G4 (contract) |
| Claude re-read | 500 ms debounce, never polls | G4 |
| Kimi child shutdown | SIGTERM, then SIGKILL after 2 s | G4 |

## 10. Review checklist

For a human or an agent reviewing a change:
- **Security:** Does it read a new path, start a new process, make a new request, or write any vendor file? Can anything it logs or stores leak a token or an identity?
- **Spec:** Is the right section cited, and does the behaviour match it, including the state labels in §5.1?
- **Layering:** Do the imports respect AGENTS §3? Does `core/` stay pure?
- **Freshness:** Is every non-live value labelled with its age?
- **States:** Is every `CardState` path the change can produce tested?
- **Accessibility:** For UI changes, does it meet §5?
- **Docs:** Were CHANGELOG, MEMORY and DECISIONS updated where they needed to be?
