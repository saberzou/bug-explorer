// Feedback cards do not carry a PR, schedule, or publication receipt.
// Keep the GitHub read restricted to one file in the private Studio repository.
const endpoint =
  "https://api.github.com/repos/saberzou/studio/contents/quality/bug-explorer/review-draft.json?ref=main";
const maxBytes = 350_000;
export type FeedbackDraft = { name: string; date: string; note: string; image: string };
export type FeedbackResult = { status: "draft"; draft: FeedbackDraft } | { status: "unavailable" };

export function parseFeedbackDraft(value: unknown): FeedbackDraft | null {
  if (typeof value !== "object" || value === null) return null;
  const { name, date, note, jpeg } = value as Record<string, unknown>;
  if (typeof name !== "string" || !name.trim() || name.length > 80 ||
    typeof note !== "string" || !note.trim() || note.length > 220 ||
    typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date ||
    typeof jpeg !== "string" || jpeg.length > maxBytes || !/^[A-Za-z0-9+/]+={0,2}$/.test(jpeg)) return null;
  const bytes = Buffer.from(jpeg, "base64");
  if (bytes.length < 4 || bytes.toString("base64") !== jpeg ||
    bytes[0] !== 255 || bytes[1] !== 216 ||
    bytes.at(-2) !== 255 || bytes.at(-1) !== 217) return null;
  // Return display fields only; this format can never be a publication packet.
  return { name: name.trim(), date, note: note.trim(), image: `data:image/jpeg;base64,${jpeg}` };
}

export async function loadFeedbackDraft(
  token: string | undefined,
  get: typeof fetch = fetch,
): Promise<FeedbackResult> {
  const unavailable = { status: "unavailable" } as const;
  if (!token) return unavailable;
  try {
    const response = await get(endpoint, {
      headers: { Accept: "application/vnd.github.raw+json", Authorization: `Bearer ${token}` },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(3500),
    });
    if (!response.ok || !response.body) return unavailable;
    // Bound the stream even if Content-Length is absent.
    const reader = response.body.getReader();
    const decoder = new TextDecoder("utf-8", { fatal: true });
    let raw = "", seen = 0;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      seen += value.length;
      if (seen > maxBytes + 4096) {
        await reader.cancel();
        return unavailable;
      }
      raw += decoder.decode(value, { stream: true });
    }
    raw += decoder.decode();
    const draft = parseFeedbackDraft(JSON.parse(raw));
    return draft ? { status: "draft", draft } : unavailable;
  } catch {
    return unavailable;
  }
}
