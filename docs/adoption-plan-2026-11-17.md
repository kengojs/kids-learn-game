# Adoption Plan

> **Generated**: 2026-11-17
> **Project phase**: Production (inferred: 63 files in `src/`; no `project.stage` set)
> **Engine**: Web — Phaser 4, TypeScript (Vite 8.3.5)
> **Template version**: v1.3.0 (workflow: minimal)

Work through these steps in order. Check off each item as you complete it.
Re-run `/adopt` anytime to check remaining gaps.

Audit scope at `workflow: minimal`: `design/game-brief.md` format, engine reference,
project config. GDDs, ADRs, stories, TR registry, control manifest and sprint status
are not expected at this tier, so their absence is not a gap.

**Not assessed:** the section check of `design/GDD.md`. The structure script only
recognises the English section headings (Overview, Detailed Rules, ...), and this
GDD uses Chinese headings, so it reported all 8 as absent. That is "could not
audit", not "missing". No verdict on its section compliance was reached.

---

## Step 1: Fix Blocking Gaps

None found.

---

## Step 2: Fix High-Priority Gaps

### 2a. No `design/game-brief.md`
At `minimal`, the brief is the project's design record. `/prototype`, `/cut` and
`/create-stories` read it, and none of them finds one. The real design lives in
`design/GDD.md` (about 65 KB, Chinese), so this is a format gap, not missing design.
**Fix**: write a one-page brief from the existing GDD and code:
`/reverse-document` (brief from code), then pull the Pitch, Core loop, Goal & fail
state, Features, Out of scope and Build order from `design/GDD.md`. Template:
`.claude/docs/templates/game-brief.md`.
**Time**: 30 min
- [x] `design/game-brief.md` exists with all six required fields filled (2026-11-17; *(inferred)* lines still to confirm)

---

## Step 3: Bootstrap Infrastructure

Not on the minimal path — the brief's build order is the plan. Next:
`/create-stories` (or `/dev-story` once stories exist).

---

## Step 4: Medium-Priority Gaps

### 4a. `project.yaml` has no `performance.*` budgets
The file has engine, naming and commands, but no performance targets (frame rate,
memory, load time, Android build size), so perf checks have no budget to compare to.
**Fix**: `/project-settings` to set `performance.*` (the game also ships to Android
through Capacitor, so choose a low-end phone target).
**Time**: 5 min
- [ ] `performance.*` set in `project.yaml`

---

## Step 5: Optional Improvements

### 5a. `design/GDD.md` sits outside the standard location and uses Chinese headings
Skills that scan `design/gdd/*.md` will not see it. Optional: leave it as the
source of truth and have the brief point to it (`CLAUDE.md` already requires keeping
it up to date). Do not move or rewrite it unless you want the GDD tools to read it.
**Time**: 5 min to decide
- [ ] Decision made: keep in place / move to `design/gdd/`

### 5b. Informational: Vite version drift
`project.yaml` says `engine.version: 8.3.5`; the engine reference pins 8.3.4.
Check `package.json`, the lockfile decides.
- [ ] Confirmed against `package.json`

---

## What to Expect from Existing Stories

No stories exist yet (`production/epics/` is absent), so nothing needs regenerating.

---

## Re-run

Run `/adopt` again after Step 2 to verify the brief is recognised. The new run will
reflect the current state of the project.
