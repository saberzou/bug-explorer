# Bug Explorer — agent orientation

Shared instructions for every coding agent on this repo (Codex reads this file;
`CLAUDE.md` imports it). Keep project rules here, in one place.

A pannable grid of rare real-world insects; one new specimen per day. This repo
is the **website + server** (Next.js App Router · TypeScript · Tailwind v4 ·
Framer Motion / GSAP · Vercel). It also serves the catalog, the bug images and
the Lab's `/api/breed` endpoint to the iOS app (`saberzou/BugExplorer-iOS`).

## Who you're working with

Saber is a product designer, not a daily coder.
- Explain changes in plain language before making them; summarize errors in a
  sentence and propose the fix (no raw logs).
- Small, reversible steps; one logical change per commit; work on a branch and
  open a PR. Never push to `main`, force-push, or delete files without asking.
- He judges art and UI by looking: show images, not diffs.
- If something is ambiguous, ask one sharp question.

## Current state (Nov 2026)

- **The OpenClaw agents (Axel, Atticus) are retired.** Their crons, the
  watchdog and the Mac-mini DNS workarounds (`scripts/regen_thumb_bypass.sh`,
  `heal_blocked_thumbnail.sh`, `prep_guard.sh`, `finish_sweep.sh`,
  `watchdog_check.py`) are no longer running. `docs/DAILY_CURATION.md` still
  describes that setup; treat it as reference for the *rules* (no duplicates,
  frontier dates, atomic commits, the gate), not for who runs it.
- **The daily job is paused** (last bug 2026-09-17, 152 bugs). Its replacement
  is planned after the art redraw; don't restart the old crons.
- **Active project: the art redraw.** All 152 bugs are being repainted in a new
  flat-gouache style. Runbook: [`docs/ART_REDRAW.md`](docs/ART_REDRAW.md).
  Style brief: [`art/STYLE.md`](art/STYLE.md).
- Open PR: OpenAI image generation for the Lab (`feat/openai-image-generation`).

## Adding or changing a bug

Follow [`docs/DAILY_CURATION.md`](docs/DAILY_CURATION.md) and pass the gate
before committing:

```bash
pip install pillow                   # image checks need Pillow
python3 scripts/validate_bug.py      # validates today's cohort
```

The gate enforces no duplicate slug/common/Latin name, schema correctness, and
image quality + circular-crop safety. **Don't relax a threshold to force a
pass** — re-generate the art instead. Changing what the gate checks (e.g. for
the new transparent art) is a format change: propose it in a PR with before/after
results on the existing set, and wait for Saber's OK. CI re-runs the gate on
every PR (`.github/workflows/validate.yml`).

## Content contract & schema

- Drop convention + rarity bias: [`README.md`](README.md)
- Schema: [`src/lib/types.ts`](src/lib/types.ts)
- Current art: `public/bugs/<slug>.png`, 1024×1024, cream-plate illustration
  (being replaced — see the redraw runbook). The iOS app also loads these.

## Stable invariants — don't break these

- `slug` is **permanent**: it drives the URL, image path, hex coordinates and
  the iOS app's saved Likes.
- Hex layout (`src/lib/hex.ts`) sorts by `discoveredOn` (slug tie-break) and
  walks the spiral; new bugs go at the **frontier** date so existing bugs never
  move. `src/lib/hex.ts` and `src/lib/geo.ts` are mirrored exactly in the iOS
  app and locked by a parity fixture — changing their math needs a coordinated
  iOS change.
- A specimen lands atomically: data row **and** image together, only after a
  green gate.
- No secrets in the repo. API keys live in your shell environment / Vercel env
  vars only (`.env*` is gitignored).

## Build / dev

```bash
pnpm install
pnpm dev      # http://localhost:3000
pnpm build    # production build (static export of all bug pages)
```


## Workspace hygiene and deployment

- Follow the Mac's shared Codex working conventions. Use a named Git worktree for branch work; start from the existing repository rather than cloning another copy.
- Leave the dedicated catalog job checkout in place. Do not move it or use it for unrelated development.
- Vercel deployments require explicit approval. Check whether a branch push will trigger one before pushing.
