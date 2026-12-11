"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import {
  COOKIE,
  LABELS,
  addLabels,
  comment,
  digestMatches,
  isOpenQueuePull,
  REASONS,
  passwordDigest,
  removeLabel,
} from "@/lib/review";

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

async function guard(formData: FormData): Promise<number | null> {
  if (!(await signedIn())) return null;
  const pr = Number(formData.get("pr"));
  const sha = String(formData.get("sha") ?? "");
  if (await isOpenQueuePull(pr, sha)) return pr;
  // The bug changed (or closed) since the page loaded: refresh to show the new version.
  revalidatePath("/review");
  return null;
}

export async function approve(formData: FormData) {
  const pr = await guard(formData);
  if (pr === null) return;
  await removeLabel(pr, LABELS.needsFix);
  await removeLabel(pr, LABELS.updated);
  await addLabels(pr, [LABELS.approved]);
  revalidatePath("/review");
}

export async function reject(formData: FormData) {
  const pr = await guard(formData);
  if (pr === null) return;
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
  await removeLabel(pr, LABELS.approved);
  await removeLabel(pr, LABELS.updated);
  await addLabels(pr, [LABELS.needsFix]);
  await comment(pr, lines.join("\n"));
  revalidatePath("/review");
}

export async function undo(formData: FormData) {
  const pr = await guard(formData);
  if (pr === null) return;
  await removeLabel(pr, LABELS.approved);
  await removeLabel(pr, LABELS.needsFix);
  revalidatePath("/review");
}
