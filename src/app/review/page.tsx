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
import { loadFeedbackDraft } from "@/lib/review-feedback";
import { signIn, signOut } from "./actions";
import { DecisionControls, DecisionProvider, StatusBadge } from "./decision";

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
  if (diff === 0) return "Dated today";
  if (diff === 1) return "Dated tomorrow";
  if (diff > 1) return `Dated ${dayLabel(iso)}`;
  return `Was due ${dayLabel(iso)}`;
}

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
  const approvedText = item.date ? `Queued for ${dayLabel(item.date)}` : "Approved";
  return (
    <DecisionProvider initial={item.decision}>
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
          <StatusBadge />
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
            {item.caveat && (
              <p className="rounded-xl bg-amber-950/55 px-4 py-3 text-sm text-amber-100">
                <strong>Artwork note:</strong> {item.caveat}
              </p>
            )}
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

        {item.packet ? <DecisionControls pr={item.pr} sha={item.sha} approvedText={approvedText} reasons={REASONS} /> :
          <p className="text-sm text-zinc-400">Review is paused until the artwork and both credited photos are ready.</p>}
      </div>
    </article>
    </DecisionProvider>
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

  // Read private draft data only after the existing session check.
  const feedback = loadFeedbackDraft(process.env.REVIEW_DRAFT_READ_TOKEN);
  let queue: QueuedBug[] = [];
  let error: string | null = null;
  try {
    queue = await loadQueue();
  } catch (e) {
    error = e instanceof Error ? e.message : "Couldn't reach GitHub";
  }
  const draft = await feedback;
  const today = todayInShanghai();
  const isWaiting = (q: QueuedBug) => q.decision === "waiting" || q.decision === "updated";
  const waiting = queue.filter(isWaiting).length;
  const ordered = [...queue].sort((a, b) => Number(isWaiting(b)) - Number(isWaiting(a)));
  const showDraft = draft.status === "draft" &&
    !queue.some(item => item.bug?.commonName.toLowerCase() === draft.draft.name.toLowerCase());

  return (
    <Shell>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-4xl text-amber-100">Daily review</h1>
          <p className="mt-1 text-zinc-400">
            {error
              ? error
              : queue.length === 0
                ? "Nothing is waiting for publication approval."
                : waiting
                  ? `${waiting} of ${queue.length} queued bug${queue.length > 1 ? "s" : ""} waiting for you.`
                  : "All caught up."}
          </p>
        </div>
        <form action={signOut}>
          <button className={`${btn} text-zinc-500 hover:text-zinc-200`}>Sign out</button>
        </form>
      </header>
      {ordered.map((item) => (
        <Card key={item.pr} item={item} today={today} />
      ))}
      {showDraft && draft.status === "draft" && (
        <section aria-labelledby="latest-feedback-draft" className="overflow-hidden rounded-3xl border border-zinc-800 bg-zinc-900/60">
          <div className="space-y-2 p-6 sm:p-8">
            <p className="text-sm font-semibold text-amber-200">Draft for feedback · Not scheduled</p>
            <h2 id="latest-feedback-draft" className="font-serif text-3xl text-amber-100">{draft.draft.name}</h2>
            <p className="text-sm text-zinc-400">Generated {dayLabel(draft.draft.date)}</p>
            <p className="text-zinc-200">{draft.draft.note}</p>
          </div>
          <img src={draft.draft.image} alt={`Comparison board for ${draft.draft.name} showing the illustration and its credited reference photos`} className="block w-full" />
        </section>
      )}
      <p className="text-sm text-zinc-500">
        The daily job checks the queue around 7:00 a.m. China time. Approve applies only to this artwork and its reference photos. If they change, review the new version.
      </p>
    </Shell>
  );
}
