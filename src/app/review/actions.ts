"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import {
  COOKIE,
  LABELS,
  REASONS,
  comment,
  digestMatches,
  passwordDigest,
  queuePullLabels,
  setReviewLabel,
} from "@/lib/review";

/** What a decision button gets back, so the page can say when something didn't save. */
export type ActionResult = { ok: true } | { ok: false; message: string };

async function signedIn(): Promise<boolean> {
  const jar = await cookies();
  return digestMatches(jar.get(COOKIE)?.value);
}

export async function signIn(formData: FormData) {
  const pw = String(formData.get("password") ?? "");
  const expected = process.env.REVIEW_PASSWORD;
  if (!expected || pw !== expected) {
    revalidatePath("/review");
    return;
  }
  const jar = await cookies();
  jar.set(COOKIE, passwordDigest(pw), {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/review",
    maxAge: 60 * 60 * 24 * 30,
  });
  revalidatePath("/review");
}

export async function signOut() {
  const jar = await cookies();
  jar.delete({ name: COOKIE, path: "/review" });
  revalidatePath("/review");
}

/**
 * Runs a decision on one queued bug. Checks the sign-in and that the bug is
 * still the version the card showed, then hands over its current labels.
 */
async function decide(
  formData: FormData,
  run: (pr: number, labels: string[]) => Promise<void>,
): Promise<ActionResult> {
  if (!(await signedIn())) return { ok: false, message: "Please sign in again." };
  const pr = Number(formData.get("pr"));
  const sha = String(formData.get("sha") ?? "");
  try {
    const labels = await queuePullLabels(pr, sha);
    if (!labels) {
      revalidatePath("/review");
      return { ok: false, message: "This bug changed since the page loaded, so I refreshed it." };
    }
    await run(pr, labels);
    revalidatePath("/review");
    return { ok: true };
  } catch (e) {
    revalidatePath("/review");
    return { ok: false, message: e instanceof Error ? e.message : "Couldn't reach GitHub." };
  }
}

export async function approve(formData: FormData): Promise<ActionResult> {
  return decide(formData, (pr, labels) => setReviewLabel(pr, labels, LABELS.approved));
}

export async function reject(formData: FormData): Promise<ActionResult> {
  const reasons = formData
    .getAll("reason")
    .map(String)
    .filter((r): r is (typeof REASONS)[number] => (REASONS as readonly string[]).includes(r));
  const note = String(formData.get("note") ?? "").trim().slice(0, 2000);
  const lines = [
    "**Review: needs a fix**",
    "",
    ...(reasons.length ? reasons.map((r) => `- ${r}`) : ["- (no reason ticked)"]),
    ...(note ? ["", `Note: ${note}`] : []),
    "",
    "_Logged from the Bug Explorer review page. Push a new version to this branch and it goes back for review._",
  ];
  return decide(formData, async (pr, labels) => {
    await Promise.all([setReviewLabel(pr, labels, LABELS.needsFix), comment(pr, lines.join("\n"))]);
  });
}

export async function undo(formData: FormData): Promise<ActionResult> {
  return decide(formData, (pr, labels) => setReviewLabel(pr, labels, null));
}
