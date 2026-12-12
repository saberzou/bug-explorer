// Public decision metadata only. The GitHub author is supplied by GitHub,
// never by the approval form. The exact commit binds every file in the packet.
const marker = "<!-- bug-explorer-review-v1 ";
const ownerId = 2518543;
export type ReviewDecision = "approved" | "needs-fix" | "waiting";
export type Packet = { pr: number; head: string; slug: string; date: string };
type Receipt = Packet & { decision: ReviewDecision };
export type IssueComment = { id: number; body: string; created_at?: string; updated_at?: string; user: { id: number } | null };
const day = /^\d{4}-\d{2}-\d{2}$/;
export function validPacket(p: Packet): boolean {
  return Number.isSafeInteger(p.pr) && p.pr > 0 && /^[a-f0-9]{40}$/.test(p.head) &&
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(p.slug) && day.test(p.date) &&
    Number.isFinite(Date.parse(p.date)) && new Date(p.date).toISOString().slice(0, 10) === p.date;
}
export function receiptBody(packet: Packet, decision: ReviewDecision): string {
  if (!validPacket(packet)) throw new Error("This review packet is incomplete.");
  const { pr, head, slug, date } = packet;
  return marker + JSON.stringify({ pr, head, slug, date, decision }) + " -->";
}
export function latestReceipt(packet: Packet, comments: IssueComment[]) {
  if (!validPacket(packet)) return null;
  const latest = comments.filter(c => c.user?.id === ownerId && c.body?.startsWith(marker))
    .sort((a, b) => b.id - a.id)[0];
  if (!latest || !Number.isSafeInteger(latest.id) || latest.created_at !== latest.updated_at) return null;
  const line = latest.body.split("\n", 1)[0];
  if (!line.endsWith(" -->")) return null;
  try {
    const r = JSON.parse(line.slice(marker.length, -4)) as Receipt;
    if (r.pr !== packet.pr || r.head !== packet.head || r.slug !== packet.slug || r.date !== packet.date ||
        !["approved", "needs-fix", "waiting"].includes(r.decision)) return null;
    return { id: latest.id, decision: r.decision, ...packet };
  } catch { return null; }
}
