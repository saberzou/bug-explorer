"use client";

import { createContext, useContext, useOptimistic, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import type { Decision } from "@/lib/review";
import { approve, reject, undo, type ActionResult } from "./actions";

/*
 * The decision part of a review card. It flips the moment Saber taps, while the
 * label change goes to GitHub in the background; if GitHub says no, the card
 * flips back and says why.
 */

const STATUS: Record<Decision, { text: string; cls: string }> = {
  waiting: { text: "Waiting for you", cls: "bg-zinc-800 text-zinc-200" },
  updated: { text: "Review this version", cls: "bg-sky-900/70 text-sky-200" },
  approved: { text: "Approved", cls: "bg-emerald-900/70 text-emerald-200" },
  "needs-fix": { text: "Waiting for a fix", cls: "bg-rose-900/60 text-rose-200" },
};

const btn =
  "inline-flex min-h-11 items-center justify-center rounded-xl px-5 text-base font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-200 disabled:opacity-60";

type Ctx = {
  decision: Decision;
  setDecision: (d: Decision) => void;
  /** True while any decision on this card is still being saved. */
  busy: boolean;
  setBusy: (b: boolean) => void;
  error: string | null;
  setError: (e: string | null) => void;
};
const DecisionContext = createContext<Ctx | null>(null);

function useDecision(): Ctx {
  const ctx = useContext(DecisionContext);
  if (!ctx) throw new Error("Decision parts must sit inside DecisionProvider");
  return ctx;
}

export function DecisionProvider({ initial, children }: { initial: Decision; children: ReactNode }) {
  const [decision, setDecision] = useOptimistic(initial);
  // Optimistic so it shows at once and clears by itself when the save finishes.
  const [busy, setBusy] = useOptimistic(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <DecisionContext.Provider value={{ decision, setDecision, busy, setBusy, error, setError }}>
      {children}
    </DecisionContext.Provider>
  );
}

export function StatusBadge() {
  const { decision } = useDecision();
  const s = STATUS[decision];
  return <span className={`rounded-full px-3 py-1 text-sm font-medium ${s.cls}`}>{s.text}</span>;
}

function Submit({ className, children }: { className: string; children: ReactNode }) {
  const { pending } = useFormStatus();
  const { busy } = useDecision();
  return (
    <button className={`${btn} ${className}`} disabled={pending || busy}>
      {children}
    </button>
  );
}

export function DecisionControls({
  pr,
  sha,
  approvedText,
  reasons,
}: {
  pr: number;
  sha: string;
  approvedText: string;
  reasons: readonly string[];
}) {
  const { decision, setDecision, busy, setBusy, error, setError } = useDecision();
  const open = decision === "waiting" || decision === "updated";
  // The rejection draft lives here, outside the forms, so it survives the card
  // flipping and is still there to retry if GitHub refuses the save.
  const [rejectOpen, setRejectOpen] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [note, setNote] = useState("");

  function act(next: Decision, action: (fd: FormData) => Promise<ActionResult>, onSaved?: () => void) {
    return async (fd: FormData) => {
      if (busy) return;
      setError(null);
      setBusy(true);
      if (next !== "approved") setDecision(next);
      try {
        const res = await action(fd);
        if (res.ok) onSaved?.();
        else setError(res.message);
      } catch {
        setError("Could not confirm the decision. Refresh the card before retrying.");
      }
    };
  }

  function clearDraft() {
    setPicked([]);
    setNote("");
    setRejectOpen(false);
  }

  const hidden = (
    <>
      <input type="hidden" name="pr" value={pr} />
      <input type="hidden" name="sha" value={sha} />
    </>
  );

  return (
    <div className="flex flex-col gap-3">
      {open ? (
        <>
          <form action={act("approved", approve)}>
            {hidden}
            <Submit className="w-full bg-emerald-500 text-zinc-950 hover:bg-emerald-400 sm:w-auto">Approve</Submit>
          </form>
          <details
            open={rejectOpen}
            onToggle={(e) => setRejectOpen(e.currentTarget.open)}
            className="rounded-2xl bg-zinc-800/70 p-4 [&_summary::-webkit-details-marker]:hidden"
          >
            <summary className="cursor-pointer list-none font-semibold text-rose-300">Request changes</summary>
            <form action={act("needs-fix", reject, clearDraft)} className="mt-3 flex flex-col gap-3">
              {hidden}
              <div className="flex flex-wrap gap-2">
                {reasons.map((r) => (
                  <label
                    key={r}
                    className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full border border-zinc-700 bg-zinc-900 px-3"
                  >
                    <input
                      type="checkbox"
                      name="reason"
                      value={r}
                      checked={picked.includes(r)}
                      onChange={(e) =>
                        setPicked((cur) => (e.target.checked ? [...cur, r] : cur.filter((x) => x !== r)))
                      }
                      className="h-4 w-4 accent-rose-400"
                    />
                    {r}
                  </label>
                ))}
              </div>
              <textarea
                name="note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={3}
                placeholder="What should the next illustration change?"
                className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-3 text-base text-zinc-100"
              />
              <Submit className="border border-rose-400 text-rose-200 hover:bg-rose-950 sm:w-fit">
                Send revision request
              </Submit>
            </form>
          </details>
        </>
      ) : (
        <form action={act("waiting", undo)} className="flex flex-wrap items-center gap-3">
          {hidden}
          <span className={decision === "approved" ? "font-semibold text-emerald-300" : "font-semibold text-rose-300"}>
            {decision === "approved" ? approvedText : "Revision requested. You’ll review the next version."}
          </span>
          <Submit className="text-zinc-400 hover:text-zinc-100">Undo</Submit>
        </form>
      )}
      {error && (
        <p role="alert" className="text-sm text-rose-300">
          {error}
        </p>
      )}
    </div>
  );
}
