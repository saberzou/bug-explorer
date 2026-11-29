# Art Redraw Runbook

Repaint all 152 bugs in the new flat-gouache style from [`art/STYLE.md`](../art/STYLE.md),
true to each real species, on transparent backgrounds that work in light and
dark themes. Written for a local coding agent (Codex) working with Saber.

**Done means:** every bug has an approved new painting, published as sized WebP
files the website and iOS app can switch to, the quality gate checks the new
format, and new daily bugs are drawn in the same style.

## Roles

- **Agent (Codex, on Saber's Mac):** builds and runs the scripts, writes the
  anatomy notes, generates, checks, prepares review, opens PRs.
- **Saber:** approves the pilot, reviews every painting, merges PRs.
- Nothing here needs any other agent.

## Ground rules

1. **Stop at every 🛑 STOP.** Report in plain language with images, then wait
   for Saber's go-ahead. Don't skip ahead.
2. **Never touch the live art** (`public/bugs/*.png`) until the publish phase.
   Work goes to `art/staging/` (gitignored).
3. **Accuracy beats decoration.** Each painting must match its species: legs,
   wings, antennae, proportions, real markings. No invented spots or eyes.
4. **Don't name or imitate a specific artist** in prompts, and don't feed
   another artist's images to the model. The style is described in `art/STYLE.md`.
5. **Reference photos are for reading only.** The Wikimedia photos in
   `data/bug_photos.json` are mostly CC BY-SA. Use them to write anatomy notes
   and for side-by-side review, but **don't pass them to the image model as
   input images** (that could make the art a derivative subject to share-alike).
6. **Spend guard.** At most 3 attempts per bug per round, and stop for approval
   before going past **600 total generations**. Log every API call (model,
   size, quality) to `art/usage.jsonl` (gitignored) and report the count and
   estimated cost at each STOP.
7. **Secrets.** Read `OPENAI_API_KEY` from the environment only. Never write it
   to a file, log, commit or PR.
8. **Commits.** Work on branch `art/redraw`, with small commits. Commit
   `art/anatomy.json` and `art/status.json` after each batch so progress is
   visible on GitHub. Open a draft PR early and keep it updated.

## Files

```
art/
  STYLE.md          style brief + prompt template (source of truth)      committed
  anatomy.json      { slug: { anatomy, pose, fill, notes, refs[] } }    committed
  status.json       { slug: { state, attempts, model, chosen, feedback[], checks } }  committed
  usage.jsonl       one line per API call                                gitignored
  refs/             downloaded reference photos                          gitignored
  staging/<slug>/   candidates: <n>.png (white) + <n>.cutout.png         gitignored
  review/           generated review page                                gitignored
scripts/art/
  fetch_refs.py     download reference photos for given slugs into art/refs/
  prompt.py         build a prompt from art/STYLE.md + art/anatomy.json
  generate.py       generate candidates (--slugs / --next N / --redo), resumable
  cutout.py         white background -> transparent PNG
  check_art.py      automatic checks (gate v2), writes results into status.json
  review_server.py  local review page with Approve / Redo + note
  publish.py        approved art -> public/bugs/v2/{256,512,1024}/<slug>.webp + manifest
```

Add `art/refs/`, `art/staging/`, `art/review/`, `art/usage.jsonl` to `.gitignore`.
Python 3 + Pillow (+ `requests` if you like); no heavy dependencies without asking.

`status.json` states: `todo → generated → (checks pass) → in_review → approved`,
or `redo` (with Saber's feedback), or `failed` (3 attempts failed checks; needs a
prompt fix).

## Phase 0: Setup and smoke test

1. Confirm `OPENAI_API_KEY` is set and the network works. If Codex's sandbox
   blocks network calls, ask Saber to allow network for this workspace rather
   than working around it.
2. List the image models available to the key (`GET /v1/models`, filter
   `gpt-image`). Prefer the newest `*-flare`; note whether the model accepts
   `background: "transparent"`.
3. Build the scripts above. `generate.py` uses `POST /v1/images/generations`
   with `size=1024x1024`, `quality=high`, `output_format=png`, `n=1`. It retries
   on 429/5xx with backoff, paces requests, and records each call in `usage.jsonl`.
4. Smoke test on one bug (`seven-spot-ladybug`) end to end: prompt → generate →
   cutout → check. Don't stop here; go straight to the pilot.

## Phase 1: Pilot (6 bugs)

Bugs: `monarch-butterfly`, `atlas-moth`, `seven-spot-ladybug`, `european-mantis`,
`peacock-spider`, `helicopter-damselfly`. Their anatomy notes are in
`art/STYLE.md`; copy them into `art/anatomy.json`.

- Generate **2 candidates each** with the brief as written.
- Also try `peacock-spider` and `helicopter-damselfly` on the matching
  `*-sunburst` model if available, to compare quality.
- Build the review page (see Phase 4) and open it for Saber.

🛑 **STOP: pilot review.** Show all candidates next to their reference photos.
Report: which model, generations used, estimated cost, how many passed the
automatic checks, and any accuracy problems you noticed yourself. Ask Saber to:
pick favourites, say what to change in the style, and approve locking the brief.
Then update `art/STYLE.md` (bump to v1.0, note the changes) and re-run the
pilot only if he asks.

## Phase 2: Anatomy notes for all 152 bugs

For every bug in `data/bugs.json`:
1. `fetch_refs.py` downloads its photos (URLs in `data/bug_photos.json`) into
   `art/refs/<slug>/`.
2. Look at the photos and write `anatomy.json[slug]`, in the style of the pilot
   notes:
   - **anatomy:** 60–120 words, concrete and countable (number of legs, wings,
     spots, bands; shapes; colors named plainly; where each marking sits).
   - **pose:** e.g. "wings spread flat", "dorsal, legs tucked", "side profile"
     (only when the species is defined by its profile).
   - **fill:** 55–68 (% of the frame).
   - **refs:** which photo files you used.
   - **notes:** sex/morph shown, and anything uncertain.
   Where photos disagree or show a different sex/morph, say which you followed.
   If a photo clearly isn't the species, flag it in `notes` and don't use it.
3. Existing `ANATOMY` entries in `scripts/build_thumbnail_prompts.py` can be a
   starting point, but check them against the photos; they were written for
   the old style and include old framing instructions.
4. Commit in batches of about 25.

No stop needed unless something blocks you; mention any flagged bugs at the next STOP.

## Phase 3: Generate the set

- Order: by `discoveredOn`, newest first (the bugs people see first).
- Batches of 20: generate 1 candidate per bug, cutout, check. Anything failing
  the checks is regenerated (up to 3 attempts) with the failure added to the
  prompt (e.g. "keep the antennae inside the circle"). After 3 failures, mark
  it `failed` and move on.
- After **the first batch of 20**: 🛑 **STOP: early look.** Show the 20 on the
  review page so Saber can catch systematic problems before the remaining 132
  are drawn.
- Then continue to the end without stopping, committing `status.json` after
  each batch.

## Phase 4: Review

`review_server.py` serves a local page (`http://localhost:8765`):
- One card per bug: the new painting on a **light** and a **dark** background,
  the current old art, the reference photos, the anatomy note, and the
  automatic check results.
- Buttons: **Approve**, **Redo** (with a note box), and **Pick** when there are
  several candidates.
- Filters: needs review / redo / approved / failed. Shows progress (n of 152).
- Saves decisions straight into `art/status.json`.

Loop: Saber reviews → `generate.py --redo` regenerates the redo bugs with his
note added to their prompt → he reviews again. Fix `failed` bugs by improving
their anatomy note or pose.

🛑 **STOP** at the start of each review round, with a summary: counts by state,
generations used so far, estimated cost.

## Phase 5: Gate v2

Update `scripts/validate_bug.py` (and `audit_thumbnails.py`) for transparent art.
Same strictness, new format:
- Subject = pixels with alpha > 0 (instead of "differs from the cream background").
- Whole subject inside the inscribed circle at the same `SAFE_RADIUS_FRAC`
  (0.94), same coverage band.
- New checks: no stray specks away from the main subject, no white halo
  around the edge (edge pixels shouldn't be near-white), no fully opaque
  background left behind, square 1024×1024.
- Keep the old checks working for the old PNGs until they're removed.

Run it on all approved art and on the old set, and put the before/after
summary in the PR.

🛑 **STOP: gate PR** for Saber to approve, since it changes the contract.

## Phase 6: Publish

`publish.py` writes, for every approved bug:
- `public/bugs/v2/1024/<slug>.webp`, `512/`, `256/`: transparent WebP, good
  quality, roughly ≤150 KB at 1024.
- `public/bugs/v2/manifest.json`: `{ version, generatedAt, bugs: { slug: { w, h, bytes, sha } } }`.
  The apps use `version` to bust their caches.

Open a PR with the new files plus a contact sheet image of all 152 bugs. Keep the
old `public/bugs/*.png` in place: the website and iOS app switch to the new
paths in their own PRs, and the old PNGs are deleted only after both have shipped.

🛑 **STOP: publish PR.**

## Phase 7: New bugs in the new style

Update `scripts/build_thumbnail_prompts.py` so new bugs use `art/STYLE.md` +
`art/anatomy.json` (same `prompt.py`), output through cutout + gate v2 +
publish. Update `docs/DAILY_CURATION.md` to describe the new pipeline without
the retired agents. (Who runs the daily job is decided separately.)

## Reporting format at each STOP

Keep it short and visual:
1. What's done (one or two lines).
2. Images: the review page link, or a contact sheet PNG.
3. Numbers: bugs by state, generations used, estimated cost so far.
4. Problems you noticed, and your suggested fixes.
5. The decision you need from Saber.
