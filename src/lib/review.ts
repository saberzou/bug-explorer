import { createHash, timingSafeEqual } from "node:crypto";
import type { Bug, BugPhoto } from "./types";

/**
 * Server-side helpers for the private daily review page (/review).
 *
 * Each queued bug is an open pull request from an `archer/queue-<slug>` branch
 * titled "Queue <Name> for YYYY-MM-DD". Saber's decision is stored on the PR
 * itself as a label, so GitHub is the log:
 *   approved  -> the release-approved-bugs workflow merges it on its date
 *   needs-fix -> reasons are posted as a PR comment; a new push to the branch
 *                swaps the label for `updated` (rereview-fixed-bugs workflow)
 *
 * Needs two Vercel env vars (never committed):
 *   REVIEW_PASSWORD       the password for /review
 *   GITHUB_REVIEW_TOKEN   fine-grained token for this repo with
 *                         Pull requests: read/write, Issues: read/write,
 *                         Contents: read
 */

export const OWNER = "saberzou";
export const REPO = "bug-explorer";
export const QUEUE_PREFIX = "archer/queue-";
export const LABELS = {
  approved: "approved",
  needsFix: "needs-fix",
  updated: "updated",
} as const;

const API = `https://api.github.com/repos/${OWNER}/${REPO}`;
const RAW = `https://raw.githubusercontent.com/${OWNER}/${REPO}`;

export const COOKIE = "bx_review";

export const REASONS = [
  "Redraw the art",
  "Fix the text",
  "Find better photos",
  "Drop this bug",
] as const;

export function reviewConfigured(): boolean {
  return Boolean(process.env.REVIEW_PASSWORD && process.env.GITHUB_REVIEW_TOKEN);
}

/** The cookie value for a password: a salted hash, so the password itself is never stored in the browser. */
export function passwordDigest(password: string): string {
  return createHash("sha256").update(`bug-explorer-review:${password}`).digest("hex");
}

export function digestMatches(value: string | undefined): boolean {
  const pw = process.env.REVIEW_PASSWORD;
  if (!pw || !value) return false;
  const a = Buffer.from(passwordDigest(pw));
  const b = Buffer.from(value);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function gh(path: string, init: RequestInit = {}) {
  const res = await fetch(`${API}${path}`, {
    ...init,
    cache: "no-store",
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${process.env.GITHUB_REVIEW_TOKEN}`,
      "X-GitHub-Api-Version": "2022-11-28",
      ...(init.body ? { "Content-Type": "application/json" } : {}),
    },
  });
  return res;
}

export type Decision = "waiting" | "approved" | "needs-fix" | "updated";

export interface QueuedBug {
  pr: number;
  url: string;
  sha: string;
  slug: string;
  date: string | null;
  title: string;
  decision: Decision;
  bug: Bug | null;
  art: string;
  photos: BugPhoto[];
}

interface PullSummary {
  number: number;
  title: string;
  html_url: string;
  head: { ref: string; sha: string };
  labels: { name: string }[];
}

export function dateFromTitle(title: string): string | null {
  return title.match(/for (\d{4}-\d{2}-\d{2})/)?.[1] ?? null;
}

function decisionFrom(labels: string[]): Decision {
  if (labels.includes(LABELS.approved)) return "approved";
  if (labels.includes(LABELS.needsFix)) return "needs-fix";
  if (labels.includes(LABELS.updated)) return "updated";
  return "waiting";
}

async function rawJson<T>(sha: string, path: string): Promise<T | null> {
  // Content at a commit SHA never changes, so these can be cached.
  const res = await fetch(`${RAW}/${sha}/${path}`, { cache: "force-cache" });
  if (!res.ok) return null;
  return (await res.json()) as T;
}

interface RawPhoto {
  localPath?: string;
  credit?: string;
  license?: string;
  licenseUrl?: string;
  descriptionUrl?: string;
}

async function openQueuePulls(): Promise<PullSummary[]> {
  const res = await gh(`/pulls?state=open&per_page=100`);
  if (!res.ok) throw new Error(`GitHub answered ${res.status} when listing pull requests`);
  const pulls = (await res.json()) as PullSummary[];
  return pulls.filter((p) => p.head.ref.startsWith(QUEUE_PREFIX));
}

/** Every open queued bug, oldest date first, with its data read from the PR's own commit. */
export async function loadQueue(): Promise<QueuedBug[]> {
  const pulls = await openQueuePulls();
  const items = await Promise.all(
    pulls.map(async (p): Promise<QueuedBug> => {
      const slug = p.head.ref.slice(QUEUE_PREFIX.length);
      const sha = p.head.sha;
      const [rows, photoMap] = await Promise.all([
        rawJson<Bug[]>(sha, "data/bugs.json"),
        rawJson<Record<string, RawPhoto[]>>(sha, "data/bug_photos.json"),
      ]);
      const bug = rows?.find((b) => b.slug === slug) ?? null;
      const rawPhotos = (bug?.photos?.length ? bug.photos : photoMap?.[slug]) ?? [];
      const photos: BugPhoto[] = (rawPhotos as Array<RawPhoto & Partial<BugPhoto>>)
        .map((ph): BugPhoto | null => {
          const local = ph.localPath ?? ph.src;
          if (!local) return null;
          const src = local.startsWith("http") ? local : `${RAW}/${sha}/public${local}`;
          return {
            src,
            credit: ph.credit || "Wikimedia Commons",
            license: ph.license || "see source",
            licenseUrl: ph.licenseUrl,
            sourceUrl: ph.descriptionUrl ?? ph.sourceUrl,
          };
        })
        .filter((x): x is BugPhoto => x !== null)
        .slice(0, 2);
      return {
        pr: p.number,
        url: p.html_url,
        sha,
        slug,
        title: p.title,
        date: bug?.discoveredOn ?? dateFromTitle(p.title),
        decision: decisionFrom(p.labels.map((l) => l.name)),
        bug,
        art: `${RAW}/${sha}/public/bugs/v2/512/${slug}.webp`,
        photos,
      };
    }),
  );
  return items.sort((a, b) => (a.date ?? "9999").localeCompare(b.date ?? "9999") || a.pr - b.pr);
}

/** True only for an open queue PR, so a forged form can't touch other PRs. */
/**
 * The PR's current labels, but only when it is still an open queue PR and its
 * head is still the commit the review card showed, so a decision never lands
 * on a version Saber didn't see. Null otherwise.
 */
export async function queuePullLabels(pr: number, sha: string): Promise<string[] | null> {
  if (!Number.isInteger(pr) || pr <= 0 || !/^[0-9a-f]{40}$/.test(sha)) return null;
  const res = await gh(`/pulls/${pr}`);
  if (!res.ok) return null;
  const p = (await res.json()) as PullSummary & { state: string };
  const ok = p.state === "open" && p.head.ref.startsWith(QUEUE_PREFIX) && p.head.sha === sha;
  return ok ? p.labels.map((l) => l.name) : null;
}

const REVIEW_LABELS: string[] = Object.values(LABELS);

/**
 * Sets the PR's review label in one request: keeps every label that isn't a
 * review label, drops the other review labels, and adds `next` (if any).
 */
export async function setReviewLabel(pr: number, current: string[], next: string | null) {
  const labels = current.filter((l) => !REVIEW_LABELS.includes(l));
  if (next) labels.push(next);
  const res = await gh(`/issues/${pr}/labels`, { method: "PUT", body: JSON.stringify({ labels }) });
  if (!res.ok) throw new Error(`GitHub answered ${res.status} when updating labels`);
}

export async function comment(pr: number, body: string) {
  const res = await gh(`/issues/${pr}/comments`, { method: "POST", body: JSON.stringify({ body }) });
  if (!res.ok) throw new Error(`GitHub answered ${res.status} when posting a comment`);
}
