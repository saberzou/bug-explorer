import assert from "node:assert/strict";
import { test } from "node:test";
import { loadFeedbackDraft, parseFeedbackDraft } from "../src/lib/review-feedback.ts";

const fixture = { name: "Locust Borer", date: "2026-12-13", note: "Compare the rear legs.", jpeg: "/9j/2Q==" };

test("feedback cards have no schedule or publication decision", () => {
  const draft = parseFeedbackDraft({ ...fixture, pr: 14, decision: "approved" });
  assert.deepEqual(Object.keys(draft), ["name", "date", "note", "image"]);
  assert.match(draft.image, /^data:image\/jpeg;base64,/);
});

test("invalid dates, foreign URLs, SVG and malformed inputs cannot become preview images", () => {
  for (const invalid of [
    null, { ...fixture, date: "2026-02-30" },
    { ...fixture, jpeg: "https://example.com" },
    { ...fixture, jpeg: Buffer.from("<svg/>").toString("base64") },
    { ...fixture, jpeg: "A".repeat(360_000) },
  ]) assert.equal(parseFeedbackDraft(invalid), null);
});

test("a missing token never fetches; private access failures and malformed JSON fail closed", async () => {
  let requests = 0;
  const noRequest = () => { requests++; throw new Error("Unexpected request"); };
  assert.deepEqual(await loadFeedbackDraft(undefined, noRequest), { status: "unavailable" });
  assert.equal(requests, 0);
  for (const response of [new Response(null, { status: 404 }), new Response("{"), new Response("x".repeat(355_000))]) {
    assert.deepEqual(await loadFeedbackDraft("fixture", async () => response), { status: "unavailable" });
  }
});

test("the server reads only the private manifest and disables fetch caching and redirects", async () => {
  const result = await loadFeedbackDraft("fixture", async (url, init) => {
    assert.equal(url, "https://api.github.com/repos/saberzou/studio/contents/quality/bug-explorer/review-draft.json?ref=main");
    assert.equal(init.cache, "no-store");
    assert.equal(init.redirect, "error");
    return Response.json(fixture);
  });
  assert.equal(result.status, "draft");
});
