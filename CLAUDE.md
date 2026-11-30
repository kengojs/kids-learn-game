# 语灵勇者 — kids' English RPG (Claude Code Game Studios layout)

Indie game development managed through 49 coordinated Claude Code subagents.
Each agent owns a specific domain, enforcing separation of concerns and quality.

## Technology Stack

- **Engine**: Web — Phaser 4.2.1 on Vite 8 (`npm run dev` serves http://localhost:5174)
- **Language**: TypeScript
- **Version Control**: Git with trunk-based development
- **Build System**: Vite — `npm run build` (content tables, typecheck, `dist/`); Capacitor for Android (`npm run cap:sync`)
- **Asset Pipeline**: Excel/Ink sources in `assets/content-src/` → `npm run content` → `public/content/`;
  served art and audio in `public/` (Vite's public folder); character art from `tools/art-gen/`

> **Note**: Engine-specialist agents exist for Godot, Unity, and Unreal with
> dedicated sub-specialists. Use the set matching your engine.

## Project Structure

@.claude/docs/directory-structure.md

### This project's folders

| Path | What |
|---|---|
| `src/` | the game (core rules without Phaser, `scenes/`, `ui/`, `story/`) |
| `public/` | files served as-is: `assets/` (art, packs), `audio/` (voice), `content/` (generated, gitignored) |
| `tests/unit/` | Vitest (`npm test`); reads `public/content/`, so run `npm run content` first |
| `assets/content-src/` | the design tables (`common.xlsx`, `knowledge*.xlsx`, `regions/<id>/region.xlsx` + `story.ink`) |
| `assets/vendor/`, `assets/raw-data/` | downloaded packs and word data (large parts gitignored; see `design/ASSETS.md`) |
| `tools/content/` | content build / seed / import scripts; `tools/art-gen/` PixelLab art and animation pipeline; `tools/gen_audio.py` voice |
| `design/GDD.md`, `design/ASSETS.md`, `design/pixel-sample/` | the game design document, the asset register and art samples |
| `prototypes/milo-farm/` | the retired first prototype, kept for reference |
| `px48.html` | dev preview page for the drawn pixel sprites |

### House rules for this project

- Reply to the user in Chinese.
- Original content only: no Pokémon or other existing game's names, characters, art or look.
- Ask before any download, licence, purchase or account (say the file, source and size).
- **New character, pet, monster and animation art is made with PixelLab** (`tools/art-gen/pixellab_gen.py`),
  following `tools/art-gen/pixellab-workflow.md` (task card, prompt templates, action rules, review list).
  GPT / Codex image generation is no longer used. Show the user the prompt and the expected cost
  (`--balance`) before each generation; the key lives only in the `PIXELLAB_API_KEY` env var.
- Never touch the user's own save or browser tab at http://localhost:5174 — test in a separate origin
  such as http://[::1]:5174/.
- Keep `design/GDD.md` and `design/ASSETS.md` up to date with every feature or asset change.
- **Hand over a running game after every finished task.** When a whole task is done, run `npm run content`
  and `npm test`, then start the game with the Browser pane (`preview_start` name `game-5181`, served at
  http://[::1]:5181/ — never the user's own 5174 save) and leave it running so the user can check it.
  Tell the user what to look at and where; the task is not finished until they have verified it.

## Engine Version Reference

<!-- ENGINE-REFERENCE-IMPORT: the line under this comment is engine-specific,
     and there is none until an engine is set. /setup-engine, the grow's record
     step and /project-settings (engine.name) write
     @docs/engine-reference/<engine>/VERSION.md here for the chosen engine. Skills
     that need the pinned version read that file on demand either way. -->
@docs/engine-reference/web/VERSION.md


## Technical Preferences

`project.yaml` at the repo root is the primary config store — engine, specialists,
naming, platform, performance, modes. Skills resolve it via `resolve_config`
(see `.claude/docs/config-resolution.md`).

`.claude/docs/technical-preferences.md` is the **legacy fallback**, read on demand
when a key is absent from `project.yaml`. It is not imported here: before
`/setup-engine` runs it is almost entirely `[TO BE CONFIGURED]` placeholders, and
after it runs `project.yaml` holds the real values.

## Coordination Rules

@.claude/docs/coordination-rules.md

## Collaboration Protocol

**User-driven collaboration, not autonomous execution.**
Every task follows: **Question -> Options -> Decision -> Draft -> Approval**

- Agents MUST ask "May I write this to [filepath]?" before using Write/Edit tools
  (exempt: `active.md` appends, agent memory, a subagent's new file at the path
  its orchestrating skill named; see `.claude/rules/agent-memory.md`)
- Agents MUST show drafts or summaries before requesting approval
- Multi-file changes require explicit approval for the full changeset
- No commits without user instruction
- A skipped or dismissed question is not an answer: act on nothing, re-ask in
  plain text and wait
- Started outside this file's folder? Warn first: hooks, deny rules and the
  ask-first mode load only when Claude Code starts here

See `docs/COLLABORATIVE-DESIGN-PRINCIPLE.md` for full protocol and examples.

> **First session?** Say "make me a game" (`/prototype`), or run `/start` to begin
> the guided onboarding flow.

## Coding Standards

@.claude/docs/coding-standards.md

## Context Management

Read `.claude/docs/context-management.md` on demand — it is a reference, not
session context. Two of its conventions are load-bearing and cited by name
elsewhere in the repo, so they are restated here rather than lost:

- **`production/session-state/active.md` is the session checkpoint.** The file is
  the memory, not the conversation. Read it first after any compaction, crash, or
  `/clear`.
- **Helpers in `.claude/scripts/` emit observations, never verdicts.** A script
  that scores or judges will eventually contradict a mode or override it cannot
  see. (Cited by `artifact-check.sh` and `adr-dep-graph.sh`.)
