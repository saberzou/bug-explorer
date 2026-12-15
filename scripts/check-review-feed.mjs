import { loadFeedbackDraft } from "../src/lib/review-feedback.ts";

// Opt in on the rollout commit only; an unavailable private draft must never
// prevent subsequent catalog deploys.
if (process.env.VERCEL_ENV === "production" &&
    process.env.VERCEL_GIT_COMMIT_MESSAGE?.includes("[verify-private-review-feed]")) {
  const result = await loadFeedbackDraft(process.env.REVIEW_DRAFT_READ_TOKEN);
  if (result.status !== "draft") {
    console.error("Private Daily Review feed preflight failed.");
    process.exitCode = 1;
  } else {
    console.log("Private Daily Review feed preflight passed.");
  }
}
