/* eslint-disable @next/next/no-img-element -- art and photos come from the PR's own commit on GitHub */
import type { Metadata } from "next";
import { cookies } from "next/headers";
import {
  COOKIE,
  REASONS,
  digestMatches,
  loadQueue,
  reviewConfigured,
  type QueuedBug,
} from "@/lib/review";
import { approve, reject, signIn, signOut, undo } from "./actions";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Daily review — Bug Explorer",
  robots: { index: false, follow: false },
};

const TZ = "Asia/Shanghai";

function todayInShanghai(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
}

function dayLabel(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

function whenLabel(iso: string | null, today: string): string {
  if (!iso) return "No date";
  const diff = Math.round(
    (Date.parse(`${iso}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 864e5,
  );
  if (diff === 0) return "Goes live today";
  if (diff === 1) return "Goes live tomorrow";
  if (diff > 1) return `Goes live ${dayLabel(iso)}`;
  return `Was due ${dayLabel(iso)}`;
}

const STATUS: Record<QueuedBug["decision"], { text: string; cls: string }> = {
  waiting: { text: "Waiting for you", cls: "bg-zinc-800 text-zinc-200" },
  updated: { text: "Fixed, review again", cls: "bg-sky-900/70 text-sky-200" },
  approved: { text: "Approved", cls: "bg-emerald-900/70 text-emerald-200" },
  "needs-fix": { text: "Waiting for a fix", cls: "bg-rose-900/60 text-rose-200" },
};

const btn =
  "inline-flex min-h-11 items-center justify-center rounded-xl px-5 text-base font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-200";

function Count({ text, max }: { text: string; max: number }) {
  return (
    <span className={`ml-2 text-xs ${text.length > max ? "text-rose-300" : "text-zinc-500"}`}>
      {text.length}/{max}
    </span>
  );
}

function Card({ item, today }: { item: QueuedBug; today: string }) {
  const b = item.bug;
  const bg = b?.colorPalette?.[0] ?? "#2a2824";
  const status = STATUS[item.decision];
  const open = item.decision === "waiting" || item.decision === "updated";
  return (
    <article className="grid overflow-hidden rounded-3xl border border-zinc-800 bg-zinc-900/60 md:grid-cols-[5fr_7fr]">
      <div className="relative grid place-items-center p-6" style={{ background: bg }}>
        <span className="absolute left-4 top-4 rounded-full bg-white/90 px-3 py-1 text-sm font-semibold text-zinc-900">
          {whenLabel(item.date, today)}
        </span>
        <img
          src={item.art}
          alt={b ? `Painting of the ${b.commonName}` : item.slug}
          className="aspect-square w-[min(100%,360px)] object-contain drop-shadow-xl"
        />
      </div>

      <div className="flex flex-col gap-4 p-6 sm:p-8">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`rounded-full px-3 py-1 text-sm font-medium ${status.cls}`}>{status.text}</span>
          <a href={item.url} className="text-sm text-zinc-400 underline-offset-4 hover:underline">
            Pull request #{item.pr}
          </a>
        </div>

        {b ? (
          <>
            <header>
              <h2 className="font-serif text-3xl text-amber-100">{b.commonName}</h2>
              <p className="font-serif text-lg italic text-zinc-400">{b.latinName}</p>
            </header>
            <p className="flex flex-wrap gap-2 text-sm text-zinc-300">
              <span className="rounded-md bg-zinc-800 px-2 py-0.5">{b.rarity}</span>
              <span className="rounded-md bg-zinc-800 px-2 py-0.5">
                {b.sizeMm} mm {b.sizeKind === "wingspan" ? "wingspan" : "long"}
              </span>
              {b.order && (
                <span className="rounded-md bg-zinc-800 px-2 py-0.5">
                  {b.order}
                  {b.family ? ` · ${b.family}` : ""}
                </span>
              )}
            </p>
            <dl className="grid gap-3 text-base">
              <div>
                <dt className="text-sm text-zinc-500">
                  Weird but real <Count text={b.weirdFact} max={140} />
                </dt>
                <dd className="text-zinc-100">{b.weirdFact}</dd>
              </div>
              <div>
                <dt className="text-sm text-zinc-500">
                  Why it&apos;s cool <Count text={b.whyItsCool} max={160} />
                </dt>
                <dd className="text-zinc-100">{b.whyItsCool}</dd>
              </div>
              <div>
                <dt className="text-sm text-zinc-500">Habitat</dt>
                <dd className="text-zinc-300">{b.habitat}</dd>
              </div>
            </dl>
          </>
        ) : (
          <p className="text-zinc-300">
            {item.title}. I couldn&apos;t find this bug&apos;s row in its pull request, so check it on GitHub.
          </p>
        )}

        {item.photos.length > 0 && (
          <div className="grid grid-cols-2 gap-3">
            {item.photos.map((ph, i) => (
              <a key={ph.src} href={ph.src} className="group relative block aspect-[4/3] overflow-hidden rounded-xl bg-zinc-800">
                <img src={ph.src} alt={`Photo ${i + 1}`} className="h-full w-full object-cover" loading="lazy" />
                <span className="absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/70 to-transparent px-2 py-1 text-xs text-white">
                  {ph.credit} · {ph.license}
                </span>
              </a>
            ))}
          </div>
        )}

        {open ? (
          <div className="flex flex-col gap-3">
            <form action={approve}>
              <input type="hidden" name="pr" value={item.pr} />
              <input type="hidden" name="sha" value={item.sha} />
              <button className={`${btn} w-full bg-emerald-500 text-zinc-950 hover:bg-emerald-400 sm:w-auto`}>
                Approve
              </button>
            </form>
            <details className="rounded-2xl bg-zinc-800/70 p-4 [&_summary::-webkit-details-marker]:hidden">
              <summary className="cursor-pointer list-none font-semibold text-rose-300">Reject…</summary>
              <form action={reject} className="mt-3 flex flex-col gap-3">
                <input type="hidden" name="pr" value={item.pr} />
              <input type="hidden" name="sha" value={item.sha} />
                <div className="flex flex-wrap gap-2">
                  {REASONS.map((r) => (
                    <label key={r} className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full border border-zinc-700 bg-zinc-900 px-3">
                      <input type="checkbox" name="reason" value={r} className="h-4 w-4 accent-rose-400" />
                      {r}
                    </label>
                  ))}
                </div>
                <textarea
                  name="note"
                  rows={3}
                  placeholder="What should change? (optional)"
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-3 text-base text-zinc-100"
                />
                <button className={`${btn} border border-rose-400 text-rose-200 hover:bg-rose-950 sm:w-fit`}>
                  Reject and send feedback
                </button>
              </form>
            </details>
          </div>
        ) : (
          <form action={undo} className="flex flex-wrap items-center gap-3">
            <input type="hidden" name="pr" value={item.pr} />
              <input type="hidden" name="sha" value={item.sha} />
            <span className={item.decision === "approved" ? "font-semibold text-emerald-300" : "font-semibold text-rose-300"}>
              {item.decision === "approved"
                ? item.date
                  ? `Goes live on ${dayLabel(item.date)}`
                  : "Approved"
                : "Feedback posted on the pull request"}
            </span>
            <button className={`${btn} text-zinc-400 hover:text-zinc-100`}>Undo</button>
          </form>
        )}
      </div>
    </article>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="min-h-dvh bg-[#0e0d0b] px-4 py-10 text-zinc-100 sm:px-8">
      <div className="mx-auto flex max-w-5xl flex-col gap-6">{children}</div>
    </main>
  );
}

export default async function ReviewPage() {
  if (!reviewConfigured()) {
    return (
      <Shell>
        <h1 className="font-serif text-4xl text-amber-100">Daily review</h1>
        <p className="text-zinc-300">
          The review page isn&apos;t set up yet. It needs REVIEW_PASSWORD and GITHUB_REVIEW_TOKEN in this project&apos;s Vercel settings.
        </p>
      </Shell>
    );
  }

  const jar = await cookies();
  if (!digestMatches(jar.get(COOKIE)?.value)) {
    return (
      <Shell>
        <h1 className="font-serif text-4xl text-amber-100">Daily review</h1>
        <form action={signIn} className="flex max-w-sm flex-col gap-3">
          <label htmlFor="password" className="text-zinc-300">Password</label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            className="min-h-11 rounded-xl border border-zinc-700 bg-zinc-900 px-3 text-base"
          />
          <button className={`${btn} bg-amber-200 text-zinc-950 hover:bg-amber-100`}>Open review</button>
        </form>
      </Shell>
    );
  }

  let queue: QueuedBug[] = [];
  let error: string | null = null;
  try {
    queue = await loadQueue();
  } catch (e) {
    error = e instanceof Error ? e.message : "Couldn't reach GitHub";
  }
  const today = todayInShanghai();
  const waiting = queue.filter((q) => q.decision === "waiting" || q.decision === "updated").length;

  return (
    <Shell>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-4xl text-amber-100">Daily review</h1>
          <p className="mt-1 text-zinc-400">
            {error
              ? error
              : queue.length === 0
                ? "Nothing in the queue right now."
                : waiting
                  ? `${waiting} of ${queue.length} queued bug${queue.length > 1 ? "s" : ""} waiting for you.`
                  : "All caught up."}
          </p>
        </div>
        <form action={signOut}>
          <button className={`${btn} text-zinc-500 hover:text-zinc-200`}>Sign out</button>
        </form>
      </header>
      {queue.map((item) => (
        <Card key={item.pr} item={item} today={today} />
      ))}
      <p className="text-sm text-zinc-500">
        Approved bugs go live at 12:05 AM Shanghai time on their date. Rejecting posts your reasons on the pull request; a new push brings the bug back here marked “Fixed, review again”.
      </p>
    </Shell>
  );
}
