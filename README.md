# Bug Explorer 🐛

A slowly-growing curio cabinet of rare, real-world insects. Each circle on the
pannable grid is one bug. Tap to inspect. New specimens are queued as pull
requests, approved on the daily review page, and released on their date by
`.github/workflows/release-approved-bugs.yml`.

**Live site:** https://bug-explorer.vercel.app
**Stack:** Next.js 16 (App Router) · TypeScript · Tailwind v4 · Framer Motion · Vercel

---

## Roles

- **Saber** — PM, reviews and approves each queued bug
- Coding agents (Codex, Claude) work on branches and open PRs; see `AGENTS.md`.
  The earlier OpenClaw agents (Axel, Atticus) are retired.

## Content drop convention

This is the contract every new specimen follows. **Do not break it without
Saber's OK.**

### 1. Image

Publish the transparent gouache artwork (style: `art/STYLE.md`) in three sizes
and list the slug in `public/bugs/v2/manifest.json`:

```
public/bugs/v2/1024/<slug>.webp
public/bugs/v2/512/<slug>.webp
public/bugs/v2/256/<slug>.webp
```

The whole insect must sit inside the inscribed circle; `scripts/validate_bug.py`
checks it.

### 2. Data row

Append (or upsert by `slug`) one entry to `data/bugs.json`. Schema:

```ts
{
  slug: string;          // URL slug, e.g. "atlas-moth". STABLE FOREVER.
  commonName: string;    // e.g. "Atlas Moth"
  latinName: string;     // e.g. "Attacus atlas"
  habitat: string;       // short phrase, e.g. "Southeast Asian rainforests"
  sizeMm: number;        // largest dimension in mm
  weirdFact: string;     // one weird-but-true fact, ≤ 140 chars ideal
  whyItsCool: string;    // voice / opinion / why it earns a spot
  discoveredOn: string;  // ISO YYYY-MM-DD when added
  rarity: "common" | "uncommon" | "rare" | "legendary";
}
```

### 3. Rarity distribution

- 60% common — ringed in zinc
- 25% uncommon — ringed in emerald
- 12% rare — ringed in sky blue + soft glow
- 3% legendary — ringed in amber + strong glow

The latest `discoveredOn` bug gets an extra pulsing amber ring on the grid.

## Hex grid stability

Coords are deterministic via `slug → FNV-1a hash → spiral slot` (see
`src/lib/hex.ts`). Once a bug ships, its hex position never changes. Backfilling
older species is safe; they'll find unoccupied slots without disturbing
existing positions.

## Routes

- `/` — pannable grid of all bugs
- `/bug/<slug>` — single bug detail page (deeplinkable, share-friendly,
  static-generated at build time via `generateStaticParams`)
- `/lab` — Breeding Lab (uses `/api/breed`, also called by the iOS app)
- `/review` — password-protected daily review of queued bugs

## Local development

```bash
pnpm install
pnpm dev
```

Open http://localhost:3000.

## Deploy

Pushes to `main` auto-deploy via Vercel.

## Adding a bug manually (for testing)

1. Publish the artwork at `public/bugs/v2/{1024,512,256}/your-slug.webp` and add it to `public/bugs/v2/manifest.json`.
2. Add an entry to `data/bugs.json`.
3. Commit and push — Vercel rebuilds and the new circle appears.
