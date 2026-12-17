# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project status

There's no code yet. The repo holds the design (`documents/spec.md`) and the project docs listed below. The next step is Phase 1 of spec §14, the skeleton. Until then there are no build, lint or test commands. `documents/WORKFLOWS.md` §2 lists the npm script names Phase 1 must create; use those once they exist, including how to run a single test (§4).

What's being built: a VS Code / Cursor extension that shows plan, usage against limits and model availability for Claude Code, Kimi Code CLI and Antigravity CLI (`agy`). It has a pinned Activity Bar view and a status bar item. The extension is called **AI Gauge** (package `ai-gauge`, command and setting prefix `aiGauge.*`), and the repo is AI-Gauge.

## Project documents

The canonical docs live in `documents/` and are written for any contributor, human or agent. **The spec is the source of truth.** Read the relevant section before implementing anything, and cite it by section number (e.g. §6.3).

| Document | When to read it |
|---|---|
| `documents/spec.md` | Before implementing or changing any behaviour |
| `documents/AGENTS.md` | Always (imported below): non-negotiable rules, architecture and layer boundaries, domain invariants, coding standards |
| `documents/MEMORY.md` | Always (imported below): current phase, glossary, local files map (what may and may not be read), vendor facts, unverified assumptions |
| `documents/WORKFLOWS.md` | To build, run, test, debug or release; also has the safe commands for inspecting vendor files |
| `documents/STANDARDS.md` | Before opening a PR: the gates it must pass (SOLID, OWASP, accessibility, tests, lint, types, security) |
| `documents/DECISIONS.md` | Before making a technical choice; add an entry when you make one |

@documents/AGENTS.md
@documents/MEMORY.md
