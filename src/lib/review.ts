import { createHash, timingSafeEqual } from "node:crypto";
import type { Bug, BugPhoto } from "./types";
import { latestReceipt, receiptBody, type IssueComment, type Packet, type ReviewDecision } from "./review-receipt";

/**
 * Server-side helpers for the private daily review page (/review).
 *
 * Each queued bug is an open pull request from an `archer/queue-<slug>` branch
 * titled "Queue <Name> for YYYY-MM-DD". A signed-in review click appends an
 * owner-authored receipt bound to the shown commit. Labels are legacy UI hints
 * only; the hosted publisher verifies the exact receipt independently.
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
  caveat: string | null;
  decision: Decision;
  bug: Bug | null;
  art: string;
  photos: BugPhoto[];
  packet: Packet | null;
}

interface PullSummary {
  number: number;
  title: string;
  html_url: string;
  body?: string | null;
  head: { ref: string; sha: string; repo?: { full_name: string } };
  base: { ref: string };
  labels: { name: string }[];
}

export function dateFromTitle(title: string): string | null {
  return title.match(/for (\d{4}-\d{2}-\d{2})/)?.[1] ?? null;
}

// These two grandfathered heads were approved through the existing private
// queue, independently of their old labels. All other labels need a receipt.
const preCutover: Partial<Record<number, string>> = {
  13: "23f1b451c086a9becafeb27f2e320c9a306ef093",
  14: "25655cc9ccdda4050f5afd3963e382b3268dafbb",
};
function decisionFrom(pr: number, head: string, labels: string[]): Decision {
  if (labels.includes(LABELS.approved)) return preCutover[pr] === head ? "approved" : "updated";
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
  return pulls.filter(isQueuePull);
}

function isQueuePull(p: PullSummary): boolean {
  return p.head.repo?.full_name === `${OWNER}/${REPO}` && p.base.ref === "main" &&
    /^archer\/queue-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(p.head.ref);
}

export async function reviewComments(pr: number): Promise<IssueComment[]> {
  const all: IssueComment[] = [];
  for (let page = 1; page <= 10; page++) {
    const res = await gh(`/issues/${pr}/comments?per_page=100&page=${page}`);
    if (!res.ok) throw new Error("Could not verify the saved review decision.");
    all.push(...(await res.json()) as IssueComment[]);
    if (!res.headers.get("link")?.includes('rel="next"')) return all;
  }
  throw new Error("Could not read the complete review history.");
}

/** Every open queued bug, oldest date first, with its data read from the PR's own commit. */
export async function loadQueue(): Promise<QueuedBug[]> {
  const pulls = await openQueuePulls();
  const items = await Promise.all(
    pulls.map(async (p): Promise<QueuedBug> => {
      const slug = p.head.ref.slice(QUEUE_PREFIX.length);
      const sha = p.head.sha;
      const [rows, photoMap, comments] = await Promise.all([
        rawJson<Bug[]>(sha, "data/bugs.json"),
        rawJson<Record<string, RawPhoto[]>>(sha, "data/bug_photos.json"),
        reviewComments(p.number),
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
      const date = bug?.discoveredOn ?? null;
      const packet = date && date === dateFromTitle(p.title) && rawPhotos.length === 2 &&
        new Set(photos.map(ph => ph.src)).size === 2 &&
        (rawPhotos as Array<RawPhoto & Partial<BugPhoto>>).every(ph =>
          /^\/bugs\/photos\/[A-Za-z0-9_./-]+$/.test(ph.localPath ?? ph.src ?? "") &&
          !(ph.localPath ?? ph.src ?? "").split("/").includes("..") &&
          Boolean(ph.credit && ph.license && ph.licenseUrl && (ph.descriptionUrl ?? ph.sourceUrl)))
          ? { pr: p.number, head: sha, slug, date } : null;
      return {
        pr: p.number,
        url: p.html_url,
        sha,
        slug,
        title: p.title,
        caveat: p.body?.split("\n").find(line => line.startsWith("Review caveat: "))?.slice(15, 255).trim() || null,
        date,
        decision: (packet && latestReceipt(packet, comments)?.decision) || decisionFrom(p.number, sha, p.labels.map((l) => l.name)),
        packet,
        bug,
        art: `${RAW}/${sha}/public/bugs/v2/512/${slug}.webp`,
        photos,
      };
    }),
  );
  return items.sort((a, b) => (a.date ?? "9999").localeCompare(b.date ?? "9999") || a.pr - b.pr);
}

export async function saveReviewDecision(pr: number, sha: string, decision: ReviewDecision, feedback = "") {
  if (!Number.isSafeInteger(pr) || pr < 1 || !/^[0-9a-f]{40}$/.test(sha)) return false;
  const card = (await loadQueue()).find(q => q.pr === pr && q.sha === sha);
  if (!card?.packet) return false;
  if (decision === "approved") {
    const found = await Promise.all([card.art, ...card.photos.map(ph => ph.src)].map(url =>
      fetch(url, { method: "HEAD", cache: "no-store" })));
    if (found.some(r => !r.ok)) return false;
  }
  const current = await gh(`/pulls/${pr}`);
  if (!current.ok) throw new Error("Could not verify the current review revision.");
  const pull = (await current.json()) as PullSummary & { state: string };
  if (pull.state !== "open" || !isQueuePull(pull) || pull.head.sha !== sha ||
      dateFromTitle(pull.title) !== card.packet.date) return false;
  const body = receiptBody(card.packet, decision) + "\n\n" +
    (feedback || (decision === "approved" ? "Approved this revision on Daily Review." : "Withdrew the decision on Daily Review."));
  const res = await gh(`/issues/${pr}/comments`, { method: "POST", body: JSON.stringify({ body }) });
  if (!res.ok) throw new Error("Decision could not be saved. Please try again.");
  const saved = (await res.json()) as IssueComment;
  const verified = latestReceipt(card.packet, await reviewComments(pr));
  if (verified?.id !== saved.id || verified.decision !== decision)
    throw new Error("Could not confirm this decision. Refresh the card before retrying.");
  return true;
}
