# AI Gauge — Product & System Design Spec

> A VS Code / Cursor extension that pins one view showing, for each AI coding tool the user has: **subscription**, **plan usage against limits**, and **which models are available or locked**.

| | |
|---|---|
| Status | v1.2, ready for owner approval (v1.2: extension named AI Gauge) |
| Date | 2026-12-16 |
| Target | VS Code ≥ 1.90 and VS Code–based editors (Cursor, Antigravity IDE, Windsurf, VSCodium) |
| Distribution | VS Code Marketplace **and** Open VSX |
| Providers in v1 | Claude Code, Kimi Code CLI, Antigravity CLI (`agy`) |

---

## 1. Why

People who pay for several AI coding subscriptions switch between them. Today they find out they're near a limit only when a tool refuses a request. To check, they have to open each CLI and run its own usage command, and those commands report in different formats.

**AI Gauge answers one question at a glance: "How much of each plan have I used, and which models can I use right now?"** That lets the user pick the right tool before they get cut off.

### Success looks like
- One click (or one glance at the status bar) shows all three plans side by side.
- Numbers match what each vendor's own tool shows. Kimi and agy match within one refresh interval; Claude matches as of the last Claude Code reply.
- Anything that isn't live is clearly labelled with when it was fetched.
- Installing it can never put the user's account at risk, break any CLI, or sign the user out of one.

---

## 2. Goals, non-goals, anti-goals

### Goals (v1)
1. **Pinned view:** its own icon in the Activity Bar, with one card per detected provider.
2. **Subscription:** plan name and tier for each provider, plus the account identity.
3. **Usage:** every limit the vendor's sanctioned sources report (5-hour, weekly, monthly, model-scoped), shown as % used with a reset time.
4. **Models:** the list of models with a status of `available`, `locked` (a limit is exhausted, shown with an unlock time), `overage` (a limit is exhausted but paid extra usage is covering it) or `retiring` (the vendor flagged it as being retired).
5. **Status bar** summary with the tightest limit per provider, coloured by severity.
6. **Auto-detects** which tools are installed and hides the rest.
7. **Published** on the VS Code Marketplace and Open VSX.

### Non-goals (v1)
- Local token analytics (per-message token counts, cost estimates, charts over time). The data exists locally, but it's a separate feature; see §14 Future.
- Models *not in the user's plan* ("upgrade to unlock"). No vendor exposes this, and a hand-maintained list would go stale. **Decision: "locked" means "a limit is exhausted", nothing else.**
- Any write action against a vendor account: buying credits, changing plans, switching models, logging in or out.
- Providers beyond the three, such as Codex, Gemini CLI or Copilot. The provider interface must make adding them cheap, but they're out of scope.
- Threshold notifications or toasts.

### Anti-goals (these make v1 a failure even if it "works")
- **Putting the user's account at risk.** The extension must **never read any vendor credential** (login tokens, API keys, Keychain entries) and must only use each vendor's sanctioned interfaces: their CLIs, their documented status-line feed, and files they write for local use. Anthropic's legal and compliance page says third-party developers "may not collect, store, or intermediate Claude.ai credentials or session tokens".
- **Signing the user out of a CLI or breaking it.** Credentials are never refreshed, rotated, rewritten or deleted. The only vendor file ever written is Claude Code's user `settings.json`, and only through the explicit, reversible Connect flow (§6.1).
- **Presenting stale data as live.**
- **Slowing the editor down.** No activation cost before startup finishes, no busy polling, and no orphaned child processes.
- **Looking official.** The extension must not use vendor logos or a name that implies endorsement.

---

## 3. Data sources

Every source below was verified on a real machine on 2026-12-16 (Linux, Claude Code 2.1.348, Kimi Code 2.10.0, agy 1.5.31) unless marked *(docs)* (taken from vendor documentation, not yet observed) or *(verify)* (expected, not yet tested on that OS).

### 3.1 Claude Code

**Rule: no credentials, no network.** The extension never opens `.credentials.json` or the Keychain, and never calls Anthropic. All Claude data comes from two places Claude Code itself provides.

| Need | Source | Notes |
|---|---|---|
| Installed? | `~/.claude/` exists (or `$CLAUDE_CONFIG_DIR`) | |
| Subscription | `~/.claude.json` → `oauthAccount.{planDisplayName, organizationType, organizationRateLimitTier, billingType, hasExtraUsageEnabled, displayName, emailAddress, organizationName}` | Contains no tokens. Observed: `organizationType: "claude_max"`, `organizationRateLimitTier: "default_claude_max_20x"`, `planDisplayName: "Ultra"`. With `CLAUDE_CONFIG_DIR` set, the file lives inside that directory *(verify)*. Read only these two top-level keys: `oauthAccount` and `cachedUsageUtilization`. |
| **Usage, live: status-line feed** | Claude Code's documented **status line** feature. Claude Code runs a user-configured command and passes it JSON on stdin that includes `rate_limits` *(docs)*. The extension installs a small **bridge script** as that command (§6.1), and the script saves the JSON to `~/.ai-gauge/claude-statusline.json`. | Present only for Pro/Max/Ultra subscribers, and only after the first API response in a session. Each window can be absent on its own, and Claude Code drops a window once its `resets_at` passes. The command runs at session start and after every assistant message (plus other triggers), debounced at 300 ms. Docs: https://code.claude.com/docs/en/statusline |
| Usage, extras and fallback | `~/.claude.json` → `cachedUsageUtilization.{fetchedAtMs, utilization}` | Written by Claude Code whenever it fetches usage (16.6 h old when observed). It's the only local source for **model-scoped limits** (e.g. Fable), **extra usage** and **spend**, and it's the fallback when the feed isn't connected yet. |
| Models | No list. Derive from the families plus the `limits[].scope` in the cached usage (§6.3). | |

**Status-line feed (documented shape, relevant fields):**

```jsonc
{
  "rate_limits": {
    "five_hour":   { "used_percentage": 23.5, "resets_at": 1738425600 },   // epoch SECONDS
    "seven_day":   { "used_percentage": 41.2, "resets_at": 1738857600 },
    "spend_limit": { "used_percentage": 62.8, "resets_at": 1740787200,     // gateway users only
                     "used_usd": 314.12, "limit_usd": 500, "period": "monthly" }
  },
  "model": { "display_name": "..." }, "session_id": "...", "cwd": "..."     // other fields: ignored
}
```

**Cached usage (`cachedUsageUtilization.utilization`, observed, relevant fields):**

```jsonc
{
  "five_hour": null,                                  // null = no active 5-hour window
  "seven_day": { "utilization": 15.0, "resets_at": "2026-12-22T08:00:00Z", "locked_reason": null },
  "seven_day_opus": null, "seven_day_sonnet": null,   // legacy per-model fields, may be null
  "limits": [                                         // preferred: newer, richer structure
    { "kind": "weekly_all",    "group": "weekly", "percent": 15, "percent_precise": 14.6,
      "severity": "normal", "resets_at": "...", "scope": null, "is_active": true },
    { "kind": "weekly_scoped", "group": "weekly", "percent": 8,
      "scope": { "model": { "display_name": "Fable" } }, "scope_key": "fable", "is_active": false }
  ],
  "meter": { "show_from": 70, "warning": 75, "critical": 90 },
  "extra_usage": { "is_enabled": false, "spend_limit_reached": false, "monthly_limit": null, "used_credits": null, "currency": null },
  "spend": { "used": { "amount_minor": 0, "currency": "USD", "exponent": 2 }, "enabled": false }
}
```

### 3.2 Kimi Code CLI

| Need | Source | Notes |
|---|---|---|
| Installed? | `kimi` binary: setting, then `PATH`, then `~/.kimi-code/bin/kimi` | |
| Credentials | **Never read.** (They live in `~/.kimi-code/credentials/`, with a 15-minute access token.) | |
| Subscription and usage | Kimi's own headless server: `kimi web --json --port <free-port>` | A documented CLI command. It binds 127.0.0.1 only and issues an in-memory one-time bearer token. Prints one JSON line on stdout: `{origin, ws_url, token, kimi_agent_protocol_version}`. Startup took ~0.8 s. **Kimi refreshes its own login under its own locking.** |
| → usage | `GET {origin}/api/v1/oauth/usage?provider=managed:kimi-code` | Verified. See shape below. |
| → account | `GET {origin}/api/v1/oauth/userinfo?provider=managed:kimi-code` | Verified. `userInfo.userLevelName` = `"Max"`, plus `region` and `status`. |
| Models | `~/.kimi-code/config.toml`: `default_model`, and every `[models."<alias>"]` whose `provider = "managed:kimi-code"` → `model`, `display_name`, `max_context_size`, `capabilities`, `support_efforts` | `display_name` carries vendor notes, e.g. `"K3 (Retiring Dec 18)"` or `"K3.1 Pro Highspeed 2x Usage Cost"`. The file also contains secrets (`api_key`, `oauth.key`): **extract only the `models` table and `default_model`, and discard everything else immediately after parsing.** |

```jsonc
// GET /api/v1/oauth/usage  (observed)
{ "code": 0, "msg": "success", "data": { "kind": "ok", "quota": {
    "usages": {
      "limit5h":   { "usedRatio": 0,      "resetAt": "2026-12-16T09:01:24Z" },
      "limit7d":   { "usedRatio": 0.0,    "resetAt": "..." },   // optional, absent on this plan
      "monthTotal":{ "usedRatio": 0.3337, "resetAt": "2026-12-22T00:00:00Z" },
      "monthCode": { "usedRatio": 0.2789, "resetAt": "2026-12-22T00:00:00Z" }  // Kimi Code share of monthTotal
    },
    "extraUsage": null   // or { balanceCents, totalCents, monthlyChargeLimitEnabled, monthlyChargeLimitCents, monthlyUsedCents, currency }
}}}
// Errors: data.kind === "error" with { message, status?, errorCode? }
```

### 3.3 Antigravity CLI (`agy`)

| Need | Source | Notes |
|---|---|---|
| Installed? | `agy` binary: setting, then `PATH`, then `~/.local/bin/agy` | |
| Usage | `agy usage --json` | Official command, stable JSON. |
| Models | `agy models` (text only, no JSON flag): one model per line as `<id>\t<display name>`. Ignore lines without a tab, such as "Fetching available models...". | Observed: 4 effort variants of Gemini 4 Hydrogen. |
| Subscription | **Not exposed by `agy usage`.** Show "Google account" with the group names. The builder should check whether a CLI command exposes the tier name; if none does, ship without it. Don't read agy's credential or state files to find it. | |

```jsonc
// agy usage --json → .command.data  (observed)
{ "groups": [ {
    "name": "Gemini Models",
    "description": "Models within this group: Gemini 4 Hydrogen",
    "buckets": [
      { "id": "gemini-weekly", "name": "Weekly Limit Remaining",    "window": "weekly", "remaining_fraction": 1, "reset_time": "2026-12-23T07:38:39Z" },
      { "id": "gemini-5h",     "name": "Five Hour Limit Remaining", "window": "5h",     "remaining_fraction": 1, "reset_time": "2026-12-16T12:38:39Z" }
    ] } ] }
```

---

## 4. Approaches considered

| # | Approach | Verdict |
|---|---|---|
| **A** | **Self-contained extension using only sanctioned sources.** Kimi and agy through their own CLIs; Claude through its documented status-line feed plus the usage cache Claude Code writes. | **Chosen.** No account risk, no extra install, works the same in every VS Code–based editor. |
| B | Shell out to the CLIs only | Rejected. Only `agy` has a usage command, so Claude and Kimi would have no plan usage at all. |
| C | Background daemon plus a thin extension | Rejected. It would mean installing and managing a service per OS. Its one real benefit, sharing work across editor windows, comes cheaply from the shared cache in §7.4. |
| D | Read Claude's login token and call Anthropic's undocumented `/api/oauth/usage` endpoint, opt-in | **Rejected after review.** It gives richer, always-live data, but Anthropic's legal and compliance page says third-party developers "may not collect, store, or intermediate Claude.ai credentials or session tokens", and Anthropic "may [enforce] without prior notice". It would put users' paid accounts at risk and look like a credential stealer to marketplace scanners. |
| E | Extension refreshes OAuth tokens itself (any vendor) | Rejected. Reads credentials (anti-goal), and refresh-token rotation could sign the user out of the CLI. |

**Decided by the user:** a VS Code extension, pinnable, covering Claude Code, Kimi Code and agy; showing subscription, usage and models; published on the Marketplace; **Claude usage through the status-line method, never the login token**; the extension name, **AI Gauge**.
**Decided by the designer (open to correction):** "locked" = limit exhausted, with `overage` when paid extra usage covers it (§2, §6.3); everything in §5–§12.

---

## 5. User experience

### 5.1 Pinned view (Activity Bar → "AI Gauge")

```
AI GAUGE                                      ⟳   updated 2 min ago
──────────────────────────────────────────────────────────────────
Claude Code                                   Ultra · Max 20x
  5-hour   ░░░░░░░░░░░░   0%   no active window
  Weekly   ██░░░░░░░░░░  15%   resets Tue 22 Dec, 12:00
  Fable    █░░░░░░░░░░░   8%   own weekly limit · as of 16 h ago
  Models   ✓ Opus   ✓ Sonnet   ✓ Haiku   ✓ Fable
  Extra usage: off
  ↻ From Claude Code · last reply 4 min ago
──────────────────────────────────────────────────────────────────
Kimi Code                                     Max
  5-hour   ░░░░░░░░░░░░   0%   resets 13:01
  Monthly  ████░░░░░░░░  33%   resets Tue 22 Dec  (Kimi Code 28%)
  Models   ✓ K3.1 Pro (default)   ✓ K3.1 Pro Highspeed · 2× cost
           ✓ K2.8 Preview   ✓ K2.7 Code Highspeed
           ⚠ K3 · retiring Dec 18   ⚠ K3-256k · retiring Dec 18
──────────────────────────────────────────────────────────────────
Antigravity (agy)                             Google account
  5-hour   ░░░░░░░░░░░░   0%   resets 16:38
  Weekly   ░░░░░░░░░░░░   0%   resets Wed 23 Dec
  Models   ✓ Gemini 4 Hydrogen · low · medium · high · xhigh
```

- **Bars:** fill = % used. Colour is normal below 75%, warning from 75%, critical from 90% (Claude's own `meter` thresholds; configurable). Inactive limits (`is_active: false`) render dimmed.
- **Per-row age:** a Claude row whose data is older than the card's freshest data shows its own "as of …" (e.g. the Fable row above, from the cache, while 5-hour and weekly come from the feed).
- **Reset times** are relative when under 24 h ("in 2h 14m") and otherwise absolute in local time. The exact timestamp is in the tooltip.
- **Past resets:** if a limit's reset time has already passed, it shows **0% · reset at HH:MM**, whatever the stored percentage, because the window has started over.
- **Locked model:** `🔒 Opus · unlocks in 1h 20m`. **On extra usage:** `$ Opus · using extra credits`.
- **Account identity** (email/name) appears on hover over the card header, not inline, so it's safe for screen-sharing.
- **Card states:**

| State | Card shows |
|---|---|
| `ok` | As above |
| `stale` | Data plus a banner. Claude: "Last updated 3 h ago. Updates when you use Claude Code." Kimi/agy: "Couldn't refresh. Showing data from 12 min ago." |
| `not-connected` (Claude only) | Claude Code's cached numbers with their age (if any), plus a **Connect Claude Code** button and one line: "Lets Claude Code share your usage with this view. No login needed." |
| `waiting` (Claude only) | Connected but no feed yet: "Connected. Send any message in Claude Code to load live usage." Cached numbers are shown meanwhile. |
| `signed-out` | Kimi/agy: "Not signed in. Run `kimi login` in a terminal." with a button that opens a terminal running that command. Claude: shown when `oauthAccount` is missing ("Sign in to Claude Code"). |
| `error` | One-line reason plus a **Retry** button. Details go to the Output channel. |
| `not-installed` | Hidden by default. Setting `aiGauge.showUninstalled` shows it with a link to the tool's install page. |

### 5.2 Status bar
`$(pulse) C 15% · K 33% · A 0%`. Each number is the provider's **highest** used % among its account-wide limits (limits that apply to all models). If any of that provider's models is `locked`, a lock follows the number (`C 15%🔒`), so a model-scoped limit at 100% is never hidden. The whole item takes the colour of the worst severity. The tooltip is a small markdown table with each limit, its reset time and its age. Clicking focuses the pinned view. It can be hidden with a setting.

### 5.3 Commands
| Command | Title |
|---|---|
| `aiGauge.refresh` | AI Gauge: Refresh Now |
| `aiGauge.focus` | AI Gauge: Show |
| `aiGauge.claude.connect` | AI Gauge: Connect Claude Code |
| `aiGauge.claude.disconnect` | AI Gauge: Disconnect Claude Code |
| `aiGauge.showLogs` | AI Gauge: Show Logs |
| `aiGauge.openSettings` | AI Gauge: Settings |

---

## 6. Provider rules

All providers map to one model (§7.2). Percentages are 0–100, rounded to an integer for display, with the precise value kept for sorting.

### 6.1 Claude Code

#### 6.1.1 The bridge script
A tiny script that Claude Code runs as its status-line command. Its job is to save what it receives and get out of the way.

- **Location:** `~/.ai-gauge/bin/claude-statusline.sh` on Linux and macOS, `claude-statusline.ps1` on Windows *(verify how Claude Code invokes status-line commands on Windows)*. It's a **stable path outside the extension folder**, because the extension folder changes with every update. On activation, the extension rewrites the script if its bundled version differs (compare by content hash).
- **Permissions:** directory `0700`, files `0600`, script `0700`. Claude Code executes these files, so no one else may be able to write them.
- **Behaviour, in order:**
  1. Read all of stdin to a temp file in `~/.ai-gauge/`.
  2. Copy it to `claude-statusline.json` atomically (write a temp file, then rename). The whole JSON is kept; the script never parses JSON, so it needs no `jq` or Node.
  3. If a previous status-line command was saved at Connect time (`~/.ai-gauge/claude-prev-statusline.json`), run it with the same stdin and pass its stdout through unchanged, so the user's own status line keeps working. Otherwise print nothing, so Claude Code looks exactly as before.
  4. Delete the temp file. **Always exit 0, and never write to stderr**, even if saving fails. The bridge must never break the user's status line.
- **Speed:** it must finish in well under 100 ms on its own (excluding the user's previous command). Claude Code cancels an in-flight script when a new trigger arrives.
- Concurrent Claude Code sessions may overwrite each other's feed. That's fine because the limits are account-wide; last writer wins.

#### 6.1.2 Connect and Disconnect
Writing to Claude Code's settings is the **only** write to a vendor file, and it happens only on an explicit click.

**Connect** (button on the card, or command):
1. A modal shows exactly what will change: the `statusLine` entry that will be added to `~/.claude/settings.json` (or `$CLAUDE_CONFIG_DIR/settings.json`). If a status line already exists, the modal says it will keep working and shows its command.
2. On confirm:
   - Back up `settings.json` to `~/.ai-gauge/backup/settings.<timestamp>.json`.
   - Parse it as JSON. If parsing fails, **abort** without writing, and show the manual snippet to paste instead.
   - If a `statusLine` exists, save it whole to `claude-prev-statusline.json`.
   - Set `statusLine = { type: "command", command: "<bridge path>" }`, carrying over the previous entry's other fields (e.g. `padding`, `refreshInterval`). Leave every other key untouched, keep the existing indentation, and write atomically.
3. The card moves to `waiting` until the first feed arrives.

**Disconnect** (⋯ menu on the card, or command):
- If `statusLine.command` still points at the bridge, restore the saved previous entry, or remove the key if there was none. Then delete the feed and the saved previous entry.
- If the user has changed `statusLine` since, **don't touch it**. Tell them it's no longer connected through AI Gauge.

**Uninstall:** VS Code gives extensions no reliable uninstall hook that can edit files. So the bridge must keep working, or fail silently, after the extension is gone. The README tells users to Disconnect before uninstalling, and explains how to remove the line by hand.

**Detection on activation:** "connected" = `statusLine.command` equals the bridge path. If the user set a project-level `statusLine` (in `.claude/settings.json` inside a repo), it overrides the user one in that project, and the feed won't update there. The README documents this; the extension doesn't try to detect it.

#### 6.1.3 Building the Claude snapshot
1. **Installed:** `~/.claude/` exists, otherwise `not-installed`. Signed in: `oauthAccount` present in `~/.claude.json`, otherwise `signed-out`.
2. **Read both sources** (both are local files and cheap; `fs.watch` both and re-render on change):
   - The feed: `claude-statusline.json`, with `fetchedAt` = file mtime.
   - The cache: `cachedUsageUtilization`, with `fetchedAt = fetchedAtMs`.
3. **Account-wide limits (5-hour, weekly):** take each window from whichever source is **newer**. Feed `used_percentage` maps directly, and `resets_at` is in epoch seconds. Apply the past-reset rule (§5.1).
4. **Cache-only limits:** from `limits[]`, take every limit that has a `scope.model` (e.g. Fable), plus any account-wide limit the feed doesn't carry. Label by **`group`** first, because it's more stable than `kind`: `five_hour`/`5h` → "5-hour", `weekly` → "Weekly", `monthly` → "Monthly". A limit with a `scope.model` gets `scope.model.display_name` instead. Unknown groups are title-cased. Only `weekly_all` and `weekly_scoped` kinds have been observed, so parsing must not depend on any other `kind` string. If `limits[]` is missing, fall back to the `five_hour`, `seven_day`, `seven_day_opus` and `seven_day_sonnet` fields. `five_hour: null` renders as 0% "no active window".
5. **Gateway spend:** if the feed has `rate_limits.spend_limit`, add a "Spend" limit with `$used / $limit (period)` as its sub-label.
6. **Plan:** name = `planDisplayName`, falling back to `organizationType` (`claude_max` → "Max", `claude_pro` → "Pro", `claude_team` → "Team", `claude_enterprise` → "Enterprise"). Detail = the multiplier parsed from the rate-limit tier (`…_20x` → "Max 20x").
7. **Extras (cache):** extra usage on/off, with used/limit when enabled. Spend is shown only when `spend.enabled`.
8. **State:**
   - Not connected: `not-connected`.
   - Connected with no feed file: `waiting`.
   - Feed older than 60 min: `stale`.
   - Otherwise `ok`.

   The card footer always shows "From Claude Code · last reply X ago".

### 6.2 Kimi Code
1. Resolve the binary. If it's missing, the state is `not-installed`.
2. Pick a free loopback port (bind `127.0.0.1:0`, read the port, close), then spawn `kimi web --json --port <p>` (argument array, no shell). Read the first stdout line within 10 s; if it doesn't arrive, kill the process and report `error`. If the port is taken, retry once with a new port.
3. Call `usage` and `userinfo` in parallel with the bearer token from the ready line (timeout 10 s each). That token is Kimi's own one-time local token, not a login credential; it's never stored or logged.
4. **Always** terminate the child in a `finally` block: SIGTERM, then SIGKILL after 2 s (Windows: `taskkill /pid <pid> /T /F`). Track live children so `deactivate()` kills any stragglers.
5. Map errors: `data.kind === "error"` with status 401/403 or an auth-type `errorCode` → `signed-out`; anything else → `error` with its `message`. On error, keep showing the last good snapshot as `stale`.
6. **Limits:** `limit5h` → "5-hour", `limit7d` → "Weekly", `monthTotal` → "Monthly", with a sub-label from `monthCode` ("Kimi Code 28%"). Value is `usedRatio × 100`.
7. **Plan:** `userLevelName` ("Max"). Extras: the extra-usage wallet when it's non-null (`balanceCents / 100` with the currency).
8. **Models:** from `config.toml` as in §3.2. Mark `default_model` as the default. Parse badges from `display_name`: `/retiring\s+([A-Za-z]{3}\s+\d{1,2})/i` → status `retiring` with that note; `/(\d+(?:\.\d+)?)x usage cost/i` → a cost multiplier badge. Show `display_name` with the matched suffix trimmed.
9. Kimi limits apply to the whole account.

### 6.3 Models and "locked" (all providers)
- **Claude families:** always list `Opus`, `Sonnet` and `Haiku`, plus every model named in the cache's `limits[].scope.model.display_name` (e.g. `Fable`). This is data-driven, so a new scoped model shows up without a release.
- **agy:** list each line from `agy models`. Map a model to its usage group by matching the group's `"Models within this group: …"` list against the display name (prefix match). Models with no matching group fall into the first group.
- **Lock rule:** a model is `locked` when any limit that applies to it is ≥ 100%, or (Claude only) `locked_reason` is non-null. Limits that apply: Claude account-wide limits plus limits scoped to that family; all Kimi limits; for agy, the buckets of that model's group. `active` is ignored here: an inactive limit at 100% still locks its models. (`is_active` only affects dimming in the view.) Past-reset limits count as 0%.
- **Overage rule:** if every blocking limit is covered by paid extra usage, the status is `overage`, not `locked`.
  - Claude counts as covered when `extra_usage.is_enabled` is true and `spend_limit_reached` is false.
  - Kimi counts as covered when `extraUsage` is non-null with `balanceCents > 0`, and the monthly charge limit isn't reached (when it's enabled).
  - A non-null `locked_reason` always means `locked`. agy has no overage.
- `unlocksAt` = the **latest** reset time among the blocking limits, because the model is usable only once all of them reset.
- Precedence: `locked` > `overage` > `retiring` > `available`. A retiring model that's also locked or on overage shows both badges. In the status bar, `overage` counts as warning severity, not critical.

---

## 7. Architecture

### 7.1 Components

```
┌────────────────────────────── Extension host (Node) ───────────────────────────────┐
│                                                                                    │
│  ┌──────────────┐  tick / focus / file change / command  ┌──────────────────────┐  │
│  │  Scheduler   │ ─────────────────────────────────────► │  RefreshCoordinator  │  │
│  └──────────────┘                                        │  · cross-window lock │  │
│                                                          │  · per-provider      │  │
│                                                          │    timeout           │  │
│                                                          └──┬────────┬───────┬──┘  │
│                                                             │        │       │     │
│   ┌──────────────────┐   ┌──────────────┐          ┌────────▼───┐ ┌──▼──────┐ ┌▼────────┐
│   │ ClaudeConnector  │──►│ Bridge script│          │ClaudeProv. │ │KimiProv.│ │AgyProv. │
│   │ connect/disconn. │   │ ~/.ai-gauge/ │          └──┬─────────┘ └──┬──────┘ └┬────────┘
│   └───────┬──────────┘   │ bin          │   reads:    │       spawn  │    spawn │
│   edits (on click only)  └──────▲───────┘   feed json │    kimi web  │  agy usage│
│   ~/.claude/settings.json       │ runs it    ~/.claude.json  config  │  agy models
│                          Claude Code ────────────────►│        .toml │          │
│                          (status line)  writes feed   │              │          │
│                                                  ┌────▼──────────────▼──────────▼──┐
│                                                  │  SnapshotStore (globalStorage)  │
│                                                  └────┬────────────────────────────┘
│                         ┌─────────────────────────────┼───────────────┐            │
│                  ┌──────▼──────┐              ┌───────▼──────┐  ┌─────▼─────┐      │
│                  │ StatusBar   │              │ ViewProvider │  │ Logger    │      │
│                  └─────────────┘              └───────┬──────┘  └───────────┘      │
└───────────────────────────────────────────────────────┼────────────────────────────┘
                                          postMessage   │ (normalised snapshot only)
                                               ┌────────▼───────┐
                                               │ Webview (UI)   │
                                               └────────────────┘
```

**The extension makes no network requests of its own.** Its only I/O is local files, its own child processes (`kimi`, `agy`), and loopback HTTP to Kimi's own process.

### 7.2 Domain model (TypeScript)

```ts
type ProviderId = 'claude' | 'kimi' | 'agy';
type CardState  = 'ok' | 'stale' | 'not-connected' | 'waiting' | 'signed-out' | 'not-installed' | 'error';
type Severity   = 'normal' | 'warning' | 'critical';

interface Limit {
  id: string;                 // stable, e.g. "claude.five_hour", "claude.scoped.fable", "kimi.monthTotal", "agy.gemini-5h"
  label: string;              // "Weekly", "Fable", "5-hour"
  usedPct: number;            // 0–100, precise
  resetsAt?: string;          // ISO-8601
  subLabel?: string;          // "Kimi Code 28%", "own weekly limit"
  active: boolean;            // false → render dimmed, excluded from status-bar max
  appliesTo: 'all' | { models: string[] }; // for lock computation
  source: 'live' | 'cache';   // Claude: feed vs cachedUsageUtilization
  asOf?: string;              // ISO-8601, set when older than the card's freshest data
}

interface Model {
  id: string;
  name: string;
  status: 'available' | 'locked' | 'overage' | 'retiring';
  unlocksAt?: string;
  isDefault?: boolean;
  badges?: string[];          // "2× cost", "retiring Dec 18", "1M context"
}

interface ProviderSnapshot {
  provider: ProviderId;
  state: CardState;
  fetchedAt?: string;         // freshest data on the card
  plan?: { name: string; detail?: string };
  account?: { label: string };// hover only
  limits: Limit[];
  models: Model[];
  extras: { label: string; value: string }[];
  message?: string;           // human-readable reason for non-ok states
}

interface UsageProvider {
  readonly id: ProviderId;
  detect(): Promise<boolean>;                          // cheap: file/binary existence
  fetch(signal: AbortSignal): Promise<ProviderSnapshot>; // never throws; errors → state
}
```

Pure functions (`normalizeClaude`, `mergeClaudeSources`, `normalizeKimi`, `normalizeAgy`, `computeLocks`, `severityOf`, `formatReset`, `mergeStatusLineSetting`) sit apart from I/O so they can be unit-tested against fixtures.

### 7.3 Refresh lifecycle
- **Activation:** `onStartupFinished` plus `onView:aiGauge.view`. Activation itself does no I/O beyond `detect()` and the bridge-script version check.
- **Claude is event-driven:** watch the feed file and `~/.claude.json`, and re-read on change (debounced 500 ms). There's no polling, because Claude data only changes when Claude Code writes it.
- **Kimi and agy poll:** every `aiGauge.refreshIntervalMinutes` (default 3, minimum 1).
- **Focus-aware:** while the editor window is unfocused, poll ticks are skipped. On regaining focus, refresh if the snapshot is older than the interval.
- **Manual refresh** bypasses the interval but not the cross-window lock.
- **`agy models` is cached for 60 min** because the list rarely changes. `agy usage` runs on every refresh.
- Providers run **in parallel**, each with a hard 20 s budget. One failing never blocks the others.

### 7.4 Multi-window single-flight
Each editor window runs its own extension host. Without coordination, five windows would mean five `kimi web` spawns and five `agy` runs every interval.
- `SnapshotStore` keeps `snapshot.json` in `context.globalStorageUri`, which is shared by all windows of a profile. It's written atomically (write temp, then rename).
- Before polling, a window takes `refresh.lock` (create with `wx`; a lock older than 60 s counts as stale and is broken). If the lock is taken, or the snapshot is fresher than the interval, the window just reads the snapshot.
- Windows watch `snapshot.json` and re-render when it changes.
- Claude needs no lock: reading two local files is cheap, so each window reads them directly.
- The snapshot holds **only** normalised data.

### 7.5 Webview
- Plain TypeScript, DOM and CSS. No framework, to keep the bundle small and load fast. Styling uses VS Code theme variables (`--vscode-*`) so it follows light, dark and high-contrast themes. Icons are codicons.
- Strict CSP: `default-src 'none'`, scripts by nonce, styles from the extension's own URI. No remote resources.
- Messages:
  - Host → view: `{type:'snapshot', data}`.
  - View → host: `{type:'refresh'} | {type:'claudeConnect'} | {type:'claudeDisconnect'} | {type:'openTerminal', cmd:'kimi login'|'agy login'|'claude'} | {type:'openLogs'}`.
  - The host validates every incoming message. `openTerminal` accepts only those fixed commands, and Connect/Disconnect always go through the host's own confirm modal.
- Accessibility: every bar shows its percentage as text and has an `aria-label` ("Weekly limit, 15 percent used, resets Tuesday"). The view is keyboard-navigable.

---

## 8. Security & privacy

| Rule | Enforcement |
|---|---|
| **Never read vendor credentials** | No code path opens `~/.claude/.credentials.json`, the macOS Keychain, `~/.kimi-code/credentials/`, or any agy credential file. Enforced by a unit test with an `fs` spy over a full refresh of all providers, plus a lint rule banning those path literals. |
| **No outbound network** | The extension makes no HTTP requests except to `127.0.0.1` (Kimi's own process). Enforced by a unit test that fails on any non-loopback request. |
| **One vendor-file write, user-initiated** | Only `ClaudeConnector` writes, and only to Claude's user `settings.json`, after a confirm modal. It backs up first, writes atomically, preserves all other keys, and can be undone with Disconnect. Every other vendor path is opened read-only. |
| Least reading | From `config.toml`: only `default_model` and `[models.*]`, with secrets discarded after parsing. From `~/.claude.json`: only `oauthAccount` and `cachedUsageUtilization`. |
| Bridge integrity | `~/.ai-gauge` is `0700`; the script is `0700`, data files `0600`. The script is regenerated from the bundled copy whenever its hash differs. It never runs input as code; the previous command it runs is the one the user had configured. |
| Log redaction | The logger scrubs anything matching a bearer/JWT/`sk-` pattern and email addresses before output. |
| No telemetry | None. Stated in the README. |
| Child processes | Arguments passed as arrays (no shell). Fixed commands only. Children are tracked and killed on deactivate. |

**Disclosure (README "What it reads / what it changes"):**
- **What it reads:** usage files Claude Code writes for itself, and the output of `kimi` and `agy` commands.
- **What it changes:** one line in Claude Code's settings, only when you click Connect, undone by Disconnect.
- **What it never does:** read login keys or tokens for any tool, or send anything over the internet.

---

## 9. Robustness against upstream change
- Every external payload is parsed with **zod** schemas that are tolerant: unknown fields are ignored, and every non-essential field is optional.
- A schema failure becomes `state:'error'` with "Kimi changed its data format. Check for an extension update." It's never a crash and never a partial render of the wrong numbers.
- A **`npm run probe`** script reads the live local sources on the developer's machine (Claude feed and cache, `kimi web`, `agy`) and validates them against the schemas. Run it before every release; it's the canary for vendor changes.
- **Fixtures:**
  - Phase 1 captures full raw outputs with `npm run probe -- --save-fixtures`. It runs on the owner's Linux machine (Claude Code Max 20x, Kimi Max, agy signed in) and redacts identity fields (email, ids, names, avatar).
  - The Claude feed fixture is captured by connecting the bridge on that machine.
  - States not observed yet get hand-written fixtures derived from the observed or documented shapes, and the probe flags them when they first appear for real. Those states are: an active 5-hour window, a non-null `locked_reason`, a feed missing a window, gateway `spend_limit`, Kimi `limit7d` and its error envelope, and agy signed out or with several groups.

---

## 10. Cross-platform & environments

| Concern | Linux | macOS | Windows |
|---|---|---|---|
| Claude files | `~/.claude/settings.json`, `~/.claude.json` ✅ | Same paths *(verify)* | `%USERPROFILE%\.claude\settings.json`, `%USERPROFILE%\.claude.json` *(verify)* |
| Bridge script | `sh` script ✅ (to be verified on this machine in phase 3) | `sh` script *(verify)* | `.ps1` via `powershell -NoProfile -ExecutionPolicy Bypass -File …`, or `sh` if Claude Code runs status lines through Git Bash *(verify)* |
| Binary lookup | PATH, `~/.local/bin`, `~/.kimi-code/bin` | Same, plus `/opt/homebrew/bin`. GUI-launched editors often lack the shell PATH, so the fallback paths matter. | PATH with `.exe`/`.cmd` extensions, `%USERPROFILE%\.kimi-code\bin` *(verify)* |
| Kill child | SIGTERM → SIGKILL | Same | `taskkill /T /F` |

- **Remote development (SSH/WSL/containers):** set `extensionKind: ["workspace", "ui"]`, so the extension runs where the workspace and the CLIs live, normally the remote. The bridge, feed and Claude files are then on the remote too, which is consistent. Documented in the README.
- **Settings:** override paths with `aiGauge.claude.configDir`, `aiGauge.kimi.path` and `aiGauge.agy.path`.

---

## 11. Configuration

| Setting | Default | Notes |
|---|---|---|
| `aiGauge.refreshIntervalMinutes` | 3 | Kimi and agy polling; min 1 |
| `aiGauge.providers.claude.enabled` / `.kimi.enabled` / `.agy.enabled` | true | Still auto-hidden when not installed |
| `aiGauge.showUninstalled` | false | |
| `aiGauge.statusBar.enabled` | true | |
| `aiGauge.thresholds.warning` / `.critical` | 75 / 90 | |
| `aiGauge.claude.configDir` | `$CLAUDE_CONFIG_DIR` or `~/.claude` | |
| `aiGauge.kimi.path`, `aiGauge.agy.path` | auto | |
| `aiGauge.logLevel` | `info` | `off`, `error`, `info`, `debug` |

Claude connection is **not** a setting. It's the state of Claude's own `settings.json` (§6.1.2), so a workspace can't turn it on.

---

## 12. Packaging & publishing

### 12.1 Build
- TypeScript (strict), bundled with **esbuild** into `dist/extension.js` and `dist/webview.js`. The bridge scripts ship as plain files in `resources/`. No native dependencies → one platform-neutral `.vsix`.
- Target bundle size: under 300 KB. Runtime dependencies are limited to `zod` and a small TOML parser (e.g. `smol-toml`).
- `engines.vscode: ^1.90.0`. Check this against the VS Code version Cursor is based on at release time.

### 12.2 Marketplaces
| Registry | Why | Tooling | Account |
|---|---|---|---|
| **VS Code Marketplace** | VS Code users | `@vscode/vsce` | Publisher ID (Azure DevOps org plus a PAT with *Marketplace → Manage*) |
| **Open VSX** | **Cursor**, Antigravity IDE, Windsurf and VSCodium install from here, not from Microsoft's marketplace | `ovsx` | Eclipse account, signed publisher agreement, namespace = publisher ID |

### 12.3 CI/CD (GitHub Actions)
- **PR:** lint → typecheck → unit tests (Linux, macOS, Windows matrix) → `vsce package` (artifact).
- **Tag `v*`:** the same, then `vsce publish` and `ovsx publish` using `VSCE_PAT` and `OVSX_PAT` secrets. Pre-releases (`v*-beta*`) use `--pre-release`.
- Version follows semver. CHANGELOG.md is updated each release.

### 12.4 Listing compliance
- **Name:** a generic brand, with vendors mentioned only descriptively, e.g. *"AI Gauge: usage for Claude Code, Kimi Code & Antigravity"*. **No vendor logos** in the icon, README or UI.
- README includes the disclaimer *"Not affiliated with or endorsed by Anthropic, Moonshot AI, or Google."*
- Required assets: 128×128 PNG icon (original), README with screenshots, the "What it reads / what it changes" section (§8), Privacy section, the Disconnect-before-uninstall note, LICENSE, CHANGELOG, `repository` link.
- **Open source the repository**, so users can verify the "no credentials, no network" promise.
- Manifest: `categories` (e.g. "AI", "Other"), `keywords`, `galleryBanner`, `pricing: "Free"`, `qna` → GitHub issues.

---

## 13. Testing

| Layer | What | Tool |
|---|---|---|
| Unit | Normalisers on fixtures; Claude source merge (newer wins per window, scoped limits from cache, per-row age); past-reset rule; lock and overage computation (multiple blocking limits → latest reset); severity; reset formatting across timezones; Kimi badge parsing; status-bar text; log redaction | vitest |
| Claude connector | `mergeStatusLineSetting`: no existing statusLine; existing statusLine kept and restored with its extra fields; malformed `settings.json` aborts with no write; other keys and indentation preserved; Disconnect after the user changed `statusLine` leaves it alone; backup written before any change | vitest with a temp dir |
| Bridge script | Feeding stdin writes the feed atomically; previous command receives the same stdin and its stdout passes through unchanged; exits 0 with no stderr when the feed directory is unwritable; runs in under 100 ms; no JSON parsing tools required | vitest running the real script (`sh`; `pwsh` on the Windows runner) |
| Provider | Kimi: ready-line timeout, port retry, child always killed (with a fake `kimi` script), error envelope, stale fallback. agy: non-zero exit, malformed JSON, `models` text with noise lines. Claude: feed only, cache only, both, neither; file-watch re-render | vitest with fake binaries |
| Guarantees | `fs` spy over a full refresh: no credential path is ever opened. Network spy: no non-loopback request is made. | vitest |
| Coordination | Two simulated windows → one Kimi/agy fetch; stale lock broken after 60 s | vitest with a temp dir |
| Integration | Activation, view renders a snapshot, refresh and connect commands, CSP present | `@vscode/test-electron` |
| Manual release checklist | `npm run probe` green; Connect → send a Claude message → numbers appear → Disconnect restores settings; installed `.vsix` in VS Code **and** Cursor on Linux; screen-reader pass on the view. macOS and Windows: CI tests must pass. Until someone verifies them on a real machine, the README marks them **preview** and asks for reports via issues. | — |

---

## 14. Delivery phases

1. **Skeleton:** manifest, view container, webview with a static snapshot, status bar, settings, logger, CI, probe script with fixture capture.
2. **agy provider:** simplest end-to-end path; proves the domain model and UI.
3. **Claude provider:** cache reading first (works with no setup), then the bridge script, Connect/Disconnect, the feed watcher and source merging.
4. **Kimi provider:** `kimi web` lifecycle, config.toml models, badges.
5. **Hardening:** multi-window single-flight, zod schemas, guarantee tests, cross-platform paths and bridge, accessibility.
6. **Publish:** assets, README, pre-release to both registries, then stable.

### Future (not v1)
- Local activity: today's and this week's tokens by model from `~/.claude/projects/*.jsonl` (`message.usage`, de-duplicated by `requestId`) and Kimi `wire.jsonl` (`usage.record` events).
- Threshold notifications ("Claude weekly at 90%").
- More providers: Codex, Gemini CLI, Copilot.
- A history sparkline per limit (from our own snapshots).

---

## 15. Left to the builder
- File and folder layout, test fixture organisation, CSS details within §5.1's structure.
- Exact copy and microcopy, provided the meaning in §5 is kept.
- Choice of TOML parser and JSON-preserving writer for `settings.json`.
- Whether a CLI command exposes agy's tier name (§3.3). Ship without it if not.

## 16. Open items needing the owner
- **Publisher ID** (must be unique in both registries). The extension name is decided: **AI Gauge** (package `ai-gauge`). Check that it's free on both registries when the publisher is created.
- **GitHub repository** location and **license** (MIT recommended).

## 17. Known limitations (stated in the README)
- **Claude numbers update only while Claude Code is in use.** Usage on claude.ai, the desktop app or another computer counts toward the same limits, but it shows up only after the next Claude Code reply on this machine.
- **The Claude feed has 5-hour and weekly limits only.** Model-scoped limits (e.g. Fable) and extra usage come from Claude Code's own cache, which can be hours old, and are labelled with their age.
- **A project-level `statusLine`** in a repo's `.claude/settings.json` overrides the bridge in that project.
- **macOS and Windows** are preview until verified on real machines.
